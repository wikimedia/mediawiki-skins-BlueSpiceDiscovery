( function ( d, $, mw ) {

	$( ( e ) => { // eslint-disable-line no-unused-vars
		$( '[data-breadcrumb-module]' ).each( function () {
			const $host = $( this );
			const module = $host.attr( 'data-breadcrumb-module' );
			mw.loader.using( module ).then( () => {
				const context = JSON.parse( $host.attr( 'data-breadcrumb-context' ) );
				mw.loader.require( module )( $host, context );
			} ).catch( ( error ) => {
				mw.log.error( error );
				$host.text( mw.msg( 'bs-discovery-breadcrumb-client-error' ) );
			} );
		} );
		const EDIT_LABEL_CLASS = 'breadcrumb-label-action-edit';
		const SELF_LINK_ATTR = 'data-breadcrumb-self-link-converted';

		const isEditMode = () => {
			const veAction = new URLSearchParams( window.location.search ).get( 'veaction' );
			// Other VE targets (e.g. collab-edit) render their own label
			if ( veAction ) {
				return veAction === 'edit' || veAction === 'editsource';
			}
			return d.body.classList.contains( 've-activated' );
		};

		const getLeafNodeElement = () => {
			if ( $( '#breadcrumbs [data-breadcrumb-module]' ).length ) {
				return null;
			}
			const $leafItem = $( '#breadcrumbs .breadcrumb-item' ).not( '.root-node' ).last();
			if ( !$leafItem.length ) {
				return null;
			}
			return $leafItem.children( 'a, span' ).first();
		};

		const makeLeafClickable = () => {
			const $leafNode = getLeafNodeElement();
			if ( !$leafNode || !$leafNode.length || $leafNode.prop( 'tagName' ) !== 'SPAN' ) {
				return;
			}

			const title = mw.config.get( 'wgRelevantPageName' ) || mw.config.get( 'wgPageName' );
			const href = mw.util.getUrl( title );
			const $link = $( '<a>' )
				.attr( 'class', $leafNode.attr( 'class' ) || '' )
				.attr( SELF_LINK_ATTR, '1' )
				.attr( 'href', href )
				.html( $leafNode.html() );

			$leafNode.replaceWith( $link );
		};

		const makeLeafNonClickable = () => {
			const $leafNode = getLeafNodeElement();
			if ( !$leafNode || !$leafNode.length ||
				$leafNode.prop( 'tagName' ) !== 'A' ||
				$leafNode.attr( SELF_LINK_ATTR ) !== '1' ) {
				return;
			}

			const $span = $( '<span>' )
				.attr( 'class', $leafNode.attr( 'class' ) || '' )
				.html( $leafNode.html() );

			$leafNode.replaceWith( $span );
		};

		const ensureEditChip = () => {
			const $labels = $( '.breadcrumb-labels' );
			if ( !$labels.length || $labels.find( '.' + EDIT_LABEL_CLASS ).length ) {
				return;
			}

			// The following classes are used here:
			// * badge
			// * bg-secondary
			// * breadcrumb-label
			// * breadcrumb-label-action-edit
			$labels.append(
				$( '<li>' )
					.addClass( 'badge bg-secondary breadcrumb-label ' + EDIT_LABEL_CLASS )
					.text( mw.msg( 'bs-discovery-breadcrumb-label-action-edit' ) )
			);
		};

		const removeEditChip = () => {
			$( '.breadcrumb-labels .' + EDIT_LABEL_CLASS ).remove();
		};

		const syncBreadcrumbEditState = () => {
			if ( isEditMode() ) {
				ensureEditChip();
				makeLeafClickable();
				return;
			}

			removeEditChip();
			makeLeafNonClickable();
		};

		const SORT_COOKIE = 'breadcrumb-subpages-sort';

		const updateSortButton = ( $button, desc ) => {
			$button
				.attr( {
					title: mw.msg( desc ?
						'bs-discovery-breadcrumb-nav-subpages-sort-asc-title' :
						'bs-discovery-breadcrumb-nav-subpages-sort-desc-title'
					),
					'aria-label': mw.msg( desc ?
						'bs-discovery-breadcrumb-nav-subpages-sort-asc-aria-label' :
						'bs-discovery-breadcrumb-nav-subpages-sort-desc-aria-label'
					)
				} )
				.toggleClass( 'bi-sort-alpha-down-alt', desc )
				.toggleClass( 'bi-sort-alpha-down', !desc );
		};

		const addSubpageToolbar = ( $list ) => {
			const $filter = $( '<input>' )
				.addClass( 'form-control form-control-sm' )
				.attr( {
					type: 'search',
					placeholder: mw.msg( 'bs-discovery-breadcrumb-nav-subpages-filter-placeholder' ),
					'aria-label': mw.msg( 'bs-discovery-breadcrumb-nav-subpages-filter-aria-label' )
				} );
			const $sort = $( '<button>' )
				.addClass( 'btn btn-sm btn-outline-secondary bi' )
				.attr( 'type', 'button' );

			$filter.on( 'input', () => {
				const query = $filter.val().trim().toLowerCase();
				$list.children().each( ( i, item ) => {
					item.hidden = !item.textContent.toLowerCase().includes( query );
				} );
			} );
			let desc = discovery_cookie.get( SORT_COOKIE ) === 'desc';
			$sort.on( 'click', () => {
				desc = !desc;
				discovery_cookie.set( SORT_COOKIE, desc ? 'desc' : 'asc' );
				updateSortButton( $sort, desc );
				$list.append( $list.children().get().reverse() );
				$list.parent().scrollTop( 0 );
			} );

			updateSortButton( $sort, desc );
			if ( desc ) {
				$list.append( $list.children().get().reverse() );
			}
			$list.before( $( '<div>' ).addClass( 'breadcrumb-menu-toolbar' ).append( $filter, $sort ) );
		};

		const dropdownToggles = document.getElementsByClassName( 'breadcrumb-nav-subpages' );

		Array.from( dropdownToggles ).forEach( ( toggle ) => {
			toggle.addEventListener( 'show.bs.dropdown', function () {
				const $breadcrumbItem = $( this ).parent( '.breadcrumb-item' );
				if ( $breadcrumbItem.data( 'loaded' ) === true ) {
					return;
				}
				const path = $( this ).data( 'bs-path' );
				if ( !path ) {
					return;
				}

				const $dropdownMenu = $breadcrumbItem.find( '.dropdown-menu > ul' ).first();

				mw.loader.using( 'mediawiki.api' ).done( () => {
					const api = new mw.Api();
					api.abort();
					api.get( {
						format: 'json',
						action: 'bs-wikisubpage-treestore',
						node: path,
						limit: '-1'
					} )
						.done( ( response ) => {
							for ( let i = 0; i < response.children.length; i++ ) {
								$dropdownMenu.append( '<li>' + response.children[ i ].page_link + '</li>' );
							}
							$breadcrumbItem.data( 'loaded', true );
							const $dropdownItems = $dropdownMenu.find( 'a' );
							for ( let x = 0; x < $dropdownItems.length; x++ ) {
								$( $dropdownItems[ x ] ).addClass( 'dropdown-item' );
							}
							if ( response.children.length > 1 ) {
								addSubpageToolbar( $dropdownMenu );
							}
						} );
				} );
			} );
		} );

		syncBreadcrumbEditState();

		if ( mw.hook ) {
			mw.hook( 've.activationComplete' ).add( syncBreadcrumbEditState );
			mw.hook( 've.deactivationComplete' ).add( syncBreadcrumbEditState );
		}

		window.addEventListener( 'popstate', syncBreadcrumbEditState );

		new MutationObserver( syncBreadcrumbEditState )
			.observe( d.body, { attributes: true, attributeFilter: [ 'class' ] } );
	} );

}( document, jQuery, mediaWiki ) );
