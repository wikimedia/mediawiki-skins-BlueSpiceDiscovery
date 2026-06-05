( function ( mw, $, d ) {

	$( () => {
		const hash = window.location.hash;
		const offset = $( '#main' ).offset().top + $( '#title-line' ).height();
		if ( hash !== '' ) {
			const jumpmark = getJumpmarkEl( hash );
			if ( !jumpmark ) {
				return;
			}

			const position = getPosition( jumpmark, offset );
			$( 'body, html' ).animate( {
				scrollTop: position
			},
			100
			);
		}

		$( d ).on( 'click',
			'nav.skip-links a',
			function ( event ) {
				handleSkipLinkActivation( event, this );
			}
		);

		$( d ).on( 'keyup',
			'nav.skip-links a',
			function ( event ) {
				if ( event.keyCode === 13 ) {
					handleSkipLinkActivation( event, this );
				}
			}
		);

		$( d ).on( 'click',
			'#mw-content-text a:not( [id] ):not( [class] ),#mw-content-text map area',
			function ( event ) {
				userInputScroll( event, this, offset );
			}
		);

		$( d ).on( 'keyup',
			'#mw-content-text a:not( [id] ):not( [class] ),#mw-content-text map area',
			function ( event ) {
				if ( event.keyCode === 13 ) {
					userInputScroll( event, this, offset );
				}
			}
		);

	} );

	function handleSkipLinkActivation( event, element ) {
		event.preventDefault();

		if ( element.hash === '' ) {
			return;
		}

		const targetId = element.hash.replace( '#', '' );
		const targetEl = getJumpmarkEl( element.hash );
		if ( !targetEl ) {
			return;
		}

		if ( $( 'body' ).hasClass( 'fs-mode-enabled' ) ) {
			if ( targetId === 'sb-pri-cnt' || targetId === 'sb-sec-cnt' ) {
				openSidebarInFullscreen( targetId );
			}
		}

		if ( targetId === 'sb-pri-cnt' || targetId === 'sb-sec-cnt' ) {
			const $sidebarCnt = $( '#' + targetId );
			if ( !$sidebarCnt.hasClass( 'show' ) ) {
				const $toggleBtn = $( '.sb-toggle[aria-controls=' + targetId + ']' );
				if ( $toggleBtn.length ) {
					$toggleBtn.first().trigger( 'click' );
				}
			}
		}

		if ( targetId === 'nb-pri' ) {
			$( 'body' ).attr( 'data-skip-link-header-active', 'true' );
		}

		$( targetEl ).trigger( 'focus' );
	}

	function openSidebarInFullscreen( sidebarId ) {
		const $sidebarCnt = $( '#' + sidebarId );
		if ( !$sidebarCnt.hasClass( 'show' ) ) {
			$sidebarCnt.removeClass( 'collapse' );
			$sidebarCnt.addClass( 'show' );
			const $toggleBtns = $( '.sb-toggle[aria-controls=' + sidebarId + ']' );
			$toggleBtns.attr( 'aria-expanded', 'true' );
		}
	}

	function userInputScroll( event, element, offset ) {
		const localUrl = element.pathname + element.search;
		const fullUrl = window.location.origin + localUrl;

		if ( element.href.indexOf( localUrl ) !== 0 && element.href.indexOf( fullUrl ) !== 0 ) {
			return;
		}

		if ( element.hash !== '' ) {
			const jumpmark = getJumpmarkEl( element.hash );
			if ( !jumpmark ) {
				return;
			}

			const position = getPosition( jumpmark, offset );
			if ( position === 0 ) {
				return;
			}

			$( 'body,html' ).animate( {
				scrollTop: position
			} );
		}
	}

	function getJumpmarkEl( hash ) {
		// Strip the leading # to get the id
		let id = hash.replace( '#', '' );
		const urldecodedId = decodeURIComponent( id );
		let element = d.getElementById( urldecodedId );

		if ( !element ) {
			// MediaWiki may use additional anchors
			id = mw.util.rawurlencode( urldecodedId ).replace( /%/g, '.' );
			element = d.getElementById( id );
		}
		return element;
	}

	function getPosition( jumpmark, offset ) {
		const $jumpmark = $( jumpmark );
		const $heading = $jumpmark.closest( 'h1,h2,h3,h4,h5,h6' );
		let position = $jumpmark.offset().top;

		if ( $heading.length === 1 ) {
			position -= $heading.height();
		}

		return position - offset;
	}

}( mediaWiki, jQuery, document ) );
