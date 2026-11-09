'use strict';

const { test } = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const vm = require( 'node:vm' );
const source = fs.readFileSync( path.join( __dirname, '../../resources/js/BlueSpiceUI.js' ), 'utf8' );
const start = source.indexOf( "\tif ( !mw.config.get( 'wgIsMainPage' ) ) {" );
const end = source.indexOf( '\n\tblueSpiceDiscovery.ui.toggleSidebar', start );
assert.ok( start >= 0 && end > start );
const restoration = source.slice( start, end );

function setup( t, options = {} ) {
	t.mock.timers.enable( { apis: [ 'setTimeout' ] } );
	const document = { activeElement: null };
	const pane = { scrollHeight: options.height || 200, contains: ( element ) => element === pane };
	const handlers = new Map();
	const restores = [];
	const observers = [];
	let top = 0;
	let saved = options.saved === undefined ? 300 : options.saved;
	let hovered = !!options.hovered;
	const emit = ( event ) => {
		for ( const [ name, callback ] of [ ...handlers ] ) {
			if ( name.split( '.' )[ 0 ] === event ) {
				callback();
			}
		}
	};
	const sidebar = {
		0: pane,
		is: () => hovered,
		on: ( events, callback ) => {
			events.split( ' ' ).forEach( ( event ) => handlers.set( event, callback ) );
		},
		off: ( namespace ) => {
			for ( const name of handlers.keys() ) {
				if ( name.endsWith( namespace ) ) {
					handlers.delete( name );
				}
			}
		},
		scrollTop: ( value ) => {
			if ( value === undefined ) {
				return top;
			}
			top = value;
			restores.push( value );
			emit( 'scroll' );
		}
	};
	if ( options.focused ) {
		document.activeElement = pane;
	}
	vm.runInNewContext( restoration, {
		d: document,
		$: () => sidebar,
		mw: { config: { get: () => !!options.main } },
		discovery_cookie: { get: () => saved, set: ( name, value ) => {
			saved = value;
		} },
		setTimeout,
		clearTimeout,
		MutationObserver: class {
			constructor( callback ) {
				this.callback = callback;
				observers.push( this );
			}

			observe() {
				this.active = true;
			}

			disconnect() {
				this.active = false;
			}
		}
	} );
	return {
		pane, restores, handlers,
		get top() {
			return top;
		},
		get saved() {
			return saved;
		},
		mutate( height ) {
			pane.scrollHeight = height;
			observers.filter( ( observer ) => observer.active )
				.forEach( ( observer ) => observer.callback() );
		},
		interact( event ) {
			hovered = event === 'mouseenter';
			emit( event );
		},
		scroll( value ) {
			top = value;
			emit( 'scroll' );
		}
	};
}

test( 'asynchronous restoration is one-shot and later scrolling is still saved', ( t ) => {
	const fixture = setup( t );
	t.mock.timers.tick( 100 );
	fixture.mutate( 1600 );
	assert.deepEqual( fixture.restores, [ 300 ] );
	fixture.scroll( 700 );
	t.mock.timers.tick( 200 );
	assert.equal( fixture.saved, 700 );
	t.mock.timers.tick( 5000 );
	assert.equal( fixture.top, 700 );
	assert.deepEqual( fixture.restores, [ 300 ] );
} );

test( 'pending restoration is canceled by pointer, touch, keyboard, focus or scrolling', async ( t ) => {
	for ( const event of [ 'mouseenter', 'pointerdown', 'wheel', 'touchstart', 'keydown', 'focusin', 'scroll' ] ) {
		await t.test( event, ( subtest ) => {
			const fixture = setup( subtest );
			fixture.interact( event );
			fixture.scroll( 100 );
			fixture.mutate( 1600 );
			subtest.mock.timers.tick( 5000 );
			assert.equal( fixture.top, 100 );
			assert.equal( fixture.saved, 100 );
			assert.deepEqual( fixture.restores, [] );
			assert.deepEqual( [ ...fixture.handlers.keys() ], [ 'scroll' ] );
		} );
	}
} );

test( 'already hovered or focused sidebar is not restored even when content is ready', async ( t ) => {
	for ( const option of [ 'hovered', 'focused' ] ) {
		await t.test( option, ( subtest ) => {
			const fixture = setup( subtest, { height: 1600, [ option ]: true } );
			fixture.mutate( 2000 );
			subtest.mock.timers.tick( 5000 );
			assert.deepEqual( fixture.restores, [] );
		} );
	}
} );

test( 'initial restore and final layout-only attempt remain available without interaction', async ( t ) => {
	await t.test( 'already loaded', ( subtest ) => {
		const fixture = setup( subtest, { height: 1600 } );
		subtest.mock.timers.tick( 5000 );
		assert.deepEqual( fixture.restores, [ 300 ] );
	} );
	await t.test( 'height changes without a child mutation', ( subtest ) => {
		const fixture = setup( subtest );
		fixture.pane.scrollHeight = 1600;
		subtest.mock.timers.tick( 5000 );
		assert.deepEqual( fixture.restores, [ 300 ] );
		fixture.mutate( 2000 );
		assert.deepEqual( fixture.restores, [ 300 ] );
	} );
	await t.test( 'still too short at expiry', ( subtest ) => {
		const fixture = setup( subtest );
		subtest.mock.timers.tick( 5000 );
		fixture.mutate( 1600 );
		assert.deepEqual( fixture.restores, [] );
	} );
} );
