<?php

namespace BlueSpice\Discovery\Renderer;

use BlueSpice\Discovery\BreadcrumbDataProvider;
use MediaWiki\Context\IContextSource;
use MediaWiki\Context\RequestContext;
use MediaWiki\HookContainer\HookContainer;
use MediaWiki\Language\MessageLocalizer;
use MediaWiki\Language\RawMessage;
use MediaWiki\SpecialPage\SpecialPageFactory;
use MediaWiki\Title\NamespaceInfo;
use MediaWiki\Title\Title;
use MediaWiki\User\User;
use Wikimedia\CSS\Sanitizer\StyleAttributeSanitizer;

class DefaultBreadCrumbRenderer extends TemplateRendererBase {

	/**
	 * @var User
	 */
	private $user;

	/**
	 * @var Title
	 */
	private $title;

	/**
	 * @var MessageLocalizer
	 */
	private $messageLocalizer;

	/**
	 * @var SpecialPageFactory
	 */
	private $specialPageFactory;

	/**
	 * @var Title
	 */
	private $relevantTitle = null;

	/**
	 * @var BreadcrumbDataProvider
	 */
	private $breadcrumbProvider = null;

	/** @var NamespaceInfo */
	private $namespaceInfo = null;

	/** @var IBreadcrumbRootProvider */
	private $rootProvider = null;

	/** @var StyleAttributeSanitizer */
	private $styleSanitizer = null;

	/** @var HookContainer */
	private $hookContainer;

	/** @var IContextSource */
	private $context;

	/**
	 * @param Title $title
	 * @param User $user
	 * @param MessageLocalizer $messageLocalizer
	 * @param SpecialPageFactory $specialPageFactory
	 * @param NamespaceInfo $namespaceInfo
	 * @param BreadcrumbDataProviderFactory $breadcrumbProviderFactory
	 * @param StyleAttributeSanitizer $styleSanitizer
	 * @param HookContainer $hookContainer
	 * @param IContextSource $context Passed to BlueSpiceDiscoveryBreadcrumbData handlers
	 */
	public function __construct( $title, $user, $messageLocalizer, $specialPageFactory,
		$namespaceInfo, $breadcrumbProviderFactory, StyleAttributeSanitizer $styleSanitizer,
		HookContainer $hookContainer, IContextSource $context ) {
		parent::__construct();

		$this->title = $title;
		$this->user = $user;
		$this->messageLocalizer = $messageLocalizer;
		$this->specialPageFactory = $specialPageFactory;
		$this->namespaceInfo = $namespaceInfo;

		$this->breadcrumbProvider = $breadcrumbProviderFactory->getProviderForTitle( $title, $user );
		$this->rootProvider = $breadcrumbProviderFactory->getRootProviderForTitle( $title );
		$this->styleSanitizer = $styleSanitizer;
		$this->hookContainer = $hookContainer;
		$this->context = $context;
	}

	/**
	 * @return array
	 */
	public function getParams(): array {
		$this->relevantTitle = $this->breadcrumbProvider->getRelevantTitle( $this->title );
		$rootNodes = $this->rootProvider->getNodes( $this->relevantTitle );
		$nodes = $this->breadcrumbProvider->getNodes( $this->relevantTitle );
		$labels = $this->breadcrumbProvider->getLabels( $this->title );

		$this->hookContainer->run(
			'BlueSpiceDiscoveryBreadcrumbData',
			[ $this->title, $this->relevantTitle, &$rootNodes, &$nodes, &$labels, $this->context ]
		);
		$this->buildRootNode( $rootNodes );
		$this->buildNodes( $nodes );
		$this->options['labels'] = $labels;

		return $this->options;
	}

	/**
	 * @return void
	 * @param array $rootNodes Filtered root data, sanitized before rendering
	 */
	private function buildRootNode( array $rootNodes ) {
		foreach ( $rootNodes as &$node ) {
			if ( !isset( $node['style'] ) ) {
				continue;
			}
			$node['style'] = $this->styleSanitizer->sanitizeString( $node['style'] );
		}
		unset( $node );
		$this->options['rootNode'] = $rootNodes;
	}

	/**
	 * @param array $nodesData
	 * @return void
	 */
	private function buildNodes( $nodesData ) {
		$nodes = [];

		foreach ( $nodesData as $node ) {
			if ( isset( $node['clientModule'] ) ) {
				$nodes[] = [
					'client' => true,
					'client-module' => $node['clientModule'],
					'client-context' => json_encode( $node['clientContext'], JSON_THROW_ON_ERROR ),
					'client-status' => $node['nodeText']
				];
				continue;
			}
			// nodeText comes without namespace prefix from the data provider
			$nodeHTML = [
				'id' => md5( 'breadcrumb-nav-subpages-' . $node['id'] ),
				'button-text' => new RawMessage( trim( $node['nodeText'] ) ),
				'button-classes' => $node['classes'],
				'split-button-title' => $this->messageLocalizer
					->msg( 'bs-discovery-breadcrumb-nav-node-split-button-title' )->text(),
				'split-button-aria-label' => $this->messageLocalizer
					->msg( 'bs-discovery-breadcrumb-nav-node-split-button-aria-label' )->text(),
				'nodes-class' => [],
				'split-button-classes' => [ 'breadcrumb-nav-subpages', $node['splitBtnClass'] ],
				'path' => $node['path']
			];

			$isSelfLink = $this->breadcrumbProvider->isSelfLink( $node );

			if ( $isSelfLink ) {
				$nodeHTML = array_merge(
					$nodeHTML,
					[
						'tag' => 'span',
					]
				);
			} else {
				$nodeHTML = array_merge(
					$nodeHTML,
					[
						'tag' => 'a',
						'button-title' => $this->messageLocalizer
							->msg( 'bs-discovery-breadcrumb-nav-node-title', $node['title'] )->text(),
						'button-href' => $node['url'],
						'button-aria-label' => $this->messageLocalizer
							->msg( 'bs-discovery-breadcrumb-nav-node-aria-label', $node['title'] )->text(),
					]
				);
			}

			// append subpage menu
			$requestContext = RequestContext::getMain();
			$action = $requestContext->getRequest()->getVal( 'action', 'view' );
			if ( !isset( $node['current'] ) || $node['current'] !== true || $action === 'view' ) {
				$nodeHTML = array_merge(
					$nodeHTML,
					[
						'hasItems' => $node['subpages'],
					]
				);
			}

			array_push( $nodes, $nodeHTML );
		}

		$this->options['nodes'] = $nodes;
	}

	/**
	 * @return string
	 */
	public function getTemplatePath(): string {
		return $GLOBALS['wgStyleDirectory'] .
		'/BlueSpiceDiscovery/resources/templates/renderer/default-breadcrumb';
	}
}
