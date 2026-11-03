<?php

namespace BlueSpice\Discovery\Tests\Renderer;

use BlueSpice\Discovery\BreadcrumbDataProvider\BaseBreadcrumbDataProvider;
use BlueSpice\Discovery\BreadcrumbDataProviderFactory;
use BlueSpice\Discovery\BreadcrumbRootProvider\BaseBreadcrumbRootProvider;
use BlueSpice\Discovery\IBreadcrumbRootProvider;
use BlueSpice\Discovery\Renderer\DefaultBreadCrumbRenderer;
use MediaWiki\Context\RequestContext;
use MediaWiki\Title\Title;
use MediaWiki\User\User;
use MediaWikiIntegrationTestCase;
use Wikimedia\CSS\Sanitizer\StyleAttributeSanitizer;

/**
 * @covers \BlueSpice\Discovery\Renderer\DefaultBreadCrumbRenderer
 * @covers \BlueSpice\Discovery\BreadcrumbRootProvider\BaseBreadcrumbRootProvider
 */
class ClientBreadcrumbTest extends MediaWikiIntegrationTestCase {
	/**
	 * Client context and loading labels are escaped, and no legacy title-path node is generated.
	 */
	public function testClientHostEscapesAttributesAndStatus(): void {
		$title = Title::makeTitle( 0, 'Example' );
		$provider = $this->createMock( BaseBreadcrumbDataProvider::class );
		$provider->method( 'getRelevantTitle' )->willReturn( $title );
		$provider->method( 'getLabels' )->willReturn( [ [ 'text' => 'Specialized label' ] ] );
		$provider->method( 'getNodes' )->willReturn( [ [ 'nodeText' => 'Legacy ancestry' ] ] );
		$this->setTemporaryHook( 'BlueSpiceDiscoveryBreadcrumbData',
			function ( $requested, $relevant, &$roots, &$nodes, &$labels ) use ( $title ) {
				$this->assertSame( $title, $requested );
				$this->assertSame( $title, $relevant );
				$this->assertSame( [ [ 'nodeText' => 'Legacy ancestry' ] ], $nodes );
				$this->assertSame( [ [ 'text' => 'Specialized label' ] ], $labels );
				$roots[] = [ 'href' => '/farm', 'text' => 'Farm', 'style' => 'color: red; position: absolute' ];
				$nodes = [ [
			'nodeText' => '<Loading>',
			'clientModule' => 'ext.example',
			'clientContext' => [ 'value' => '"><script>bad</script>' ]
				] ];
			}
		);
		$root = $this->createMock( IBreadcrumbRootProvider::class );
		$root->method( 'getNodes' )->willReturn( [] );
		$factory = $this->createMock( BreadcrumbDataProviderFactory::class );
		$factory->method( 'getProviderForTitle' )->willReturn( $provider );
		$factory->method( 'getRootProviderForTitle' )->willReturn( $root );
		$renderer = new DefaultBreadCrumbRenderer( $title, $this->createMock( User::class ),
			RequestContext::getMain(),
			$this->getServiceContainer()->getSpecialPageFactory(),
			$this->getServiceContainer()->getNamespaceInfo(), $factory,
			StyleAttributeSanitizer::newDefault(), $this->getServiceContainer()->getHookContainer(),
			RequestContext::getMain() );
		$html = $renderer->getHtml();
		$this->assertStringContainsString( 'data-breadcrumb-module="ext.example"', $html );
		$this->assertStringContainsString( '&lt;Loading&gt;', $html );
		$this->assertStringContainsString( '&quot;', $html );
		$this->assertStringNotContainsString( '<script>', $html );
		$this->assertStringNotContainsString( 'data-bs-path', $html );
		$this->assertStringContainsString( 'Specialized label', $html );
		$this->assertStringContainsString( '/farm', $html );
		$this->assertStringNotContainsString( 'position: absolute', $html );
	}

	/**
	 * Retains the legacy subject label and talk-list destination for providers keeping talk titles.
	 */
	public function testLegacyTalkRootRemainsUnchanged(): void {
		$provider = new BaseBreadcrumbRootProvider( $this->getServiceContainer()->getSpecialPageFactory() );
		$title = Title::makeTitle( NS_TALK, 'Example' );
		$nodes = $provider->getNodes( $title );
		$this->assertSame(
			$provider->getNodes( Title::makeTitle( NS_MAIN, 'Example' ) )[0]['text'],
			$nodes[0]['text']
		);
		$this->assertStringContainsString( 'namespace=1', $nodes[0]['href'] );
	}
}
