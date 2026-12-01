<?php

namespace BlueSpice\Discovery\Hook;

use MediaWiki\Context\DerivativeContext;
use MediaWiki\Context\RequestContext;
use MediaWiki\Languages\LanguageNameUtils;
use MediaWiki\Specials\SpecialPageLanguage;
use MediaWiki\Storage\Hook\PageSaveCompleteHook;
use MediaWiki\User\UserFactory;

class SetPageLanguage implements PageSaveCompleteHook {

	/**
	 * @param LanguageNameUtils $languageNameUtils
	 * @param UserFactory $userFactory
	 */
	public function __construct(
		private readonly LanguageNameUtils $languageNameUtils,
		private readonly UserFactory $userFactory
	) {
	}

	/**
	 * @inheritDoc
	 */
	public function onPageSaveComplete( $wikiPage, $user, $summary, $flags, $revisionRecord, $editResult ) {
		if ( !( $flags & EDIT_NEW ) ) {
			return;
		}
		if (
			$wikiPage->getTitle()->getContentModel() !== CONTENT_MODEL_WIKITEXT ||
			!$wikiPage->getTitle()->isSubpage()
		) {
			return;
		}
		$maybeCode = $code = trim( strtolower( $wikiPage->getTitle()->getSubpageText() ) );
		if ( !$this->languageNameUtils->isKnownLanguageTag( $code ) ) {
			return;
		}
		// Request user may be anonymous (e.g. jobs, tests)
		$context = new DerivativeContext( RequestContext::getMain() );
		$context->setUser( $this->userFactory->newFromUserIdentity( $user ) );
		SpecialPageLanguage::changePageLanguage( $context, $wikiPage->getTitle(), $maybeCode );
	}
}
