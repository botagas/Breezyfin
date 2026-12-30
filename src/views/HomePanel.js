import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Panel} from '../components/BreezyPanels';
import BodyText from '@enact/sandstone/BodyText';
import Scroller from '../components/AppScroller';
import Spotlight from '@enact/spotlight';
import MediaRow from '../components/MediaRow';
import HeroBanner from '../components/HeroBanner';
import Toolbar from '../components/Toolbar';
import BreezyLoadingOverlay from '../components/BreezyLoadingOverlay';
import MediaPanelBackdrop from '../components/MediaPanelBackdrop';
import ProviderItemPopup from '../components/ProviderItemPopup';
import {getHomeSectionDescriptor} from '../constants/homeSections';
import {KeyCodes} from '../utils/keyCodes';
import {getLandscapeCardImageUrls, mergeMediaItemImageCandidates} from '../utils/mediaItemUtils';
import {usePanelToolbarActions} from '../hooks/usePanelToolbarActions';
import {usePanelScrollState} from '../hooks/usePanelScrollState';
import {usePluginMediaItemPopup} from '../hooks/usePluginMediaItemPopup';
import {focusToolbarSpotlightTargets} from '../utils/toolbarFocus';
import {findVerticalScrollableAncestor, getVerticalVisibilityDelta} from '../utils/verticalFocusScroll';
import {getServerHomeRowsStatus, SERVER_HOME_ROW_STATUS} from '../utils/serverHomeRows';
import {rememberHomeFocus} from '../utils/homeContentCache';
import {useHomeContent} from './home-panel/hooks/useHomeContent';
import {useHomeToolbarMotion} from './home-panel/hooks/useHomeToolbarMotion';

import css from './HomePanel.module.less';

const HOME_DESIGN_CURRENT = 'current';
const HOME_DESIGN_CINEMATIC = 'cinematic';
const HOME_DESIGN_VARIANT = process.env.REACT_APP_HOME_DESIGN_VARIANT === HOME_DESIGN_CURRENT
	? HOME_DESIGN_CURRENT
	: HOME_DESIGN_CINEMATIC;

const HomePanel = ({
	onItemSelect,
	onNavigate,
	onSwitchUser,
	onLogout,
	onExit,
	registerBackHandler,
	isActive = false,
	screensaverActive = false,
	cachedState = null,
	onCacheState = null,
	resetToken = 0,
	...rest
}) => {
	const scrollAnchorRef = useRef(null);
	const [builtInLimit, setBuiltInLimit] = useState(() => cachedState?.scrollTop > 0 ? Infinity : 2);
	const beforeOptionalRows = useCallback(() => {
		const focused = document.activeElement;
		if (focused?.closest('[data-spotlight-id^="home-row-"]') && !Spotlight.getPointerMode()) {
			setBuiltInLimit(Infinity);
			scrollAnchorRef.current = {focused, top: focused.getBoundingClientRect().top};
		}
	}, []);
	const {
		initialFocus, loading, heroItems, showMediaBar, visibleRows,
		serverHomeActive, serverHomeRows, handleRowVisible, handleRetryServerHomeRow
	} = useHomeContent({isActive, resetToken, beforeOptionalRows});
	const {
		activateItem: activateDiscoveryItem,
		externalItem,
		externalItemOpen,
		closeExternalItem,
		clearExternalItem
	} = usePluginMediaItemPopup({onItemSelect, isActive});
	const captureMotion = useHomeToolbarMotion(isActive && !loading && !screensaverActive && !externalItemOpen, resetToken);
	const homeScrollToRef = useRef(null);
	const homeVerticalScrollerRef = useRef(null);
	const homeHeaderBottomRef = useRef(0);
	const lastFocusedRowRef = useRef(-1);
	const rowVisibilityFrameRef = useRef(0);
	const handleNavigation = useCallback((section, data) => {
		if (onNavigate) {
			onNavigate(section, data);
		}
	}, [onNavigate]);
	const handlePanelBack = useCallback(() => {
		if (!externalItemOpen) return false;
		closeExternalItem();
		return true;
	}, [closeExternalItem, externalItemOpen]);
	const toolbarActions = usePanelToolbarActions({
		onNavigate: handleNavigation,
		onSwitchUser,
		onLogout,
		onExit,
		registerBackHandler,
		isActive,
		onPanelBack: handlePanelBack
	});
	// After Back, the Panel focuses the card (or hero Play button) that was opened.
	// The focus is used once, so a later Back from another panel keeps the Panel's default.
	const [autoFocusSelector] = useState(() => (
		initialFocus ? `[data-spotlight-id="${window.CSS.escape(initialFocus)}"]` : undefined
	));
	useEffect(() => {
		rememberHomeFocus(null);
	}, []);
	const {
		captureScrollTo: captureHomeScrollRestore,
		handleScroll: handleHomeScrollMemory,
		handleScrollStop: handleHomeScrollMemoryStop
	} = usePanelScrollState({
		cachedState,
		isActive,
		onCacheState
	});

	useLayoutEffect(() => {
		const anchor = scrollAnchorRef.current;
		scrollAnchorRef.current = null;
		if (!anchor || document.activeElement !== anchor.focused) return;
		const scroller = findVerticalScrollableAncestor(anchor.focused.closest('[data-spotlight-id^="home-row-"]'));
		if (scroller) scroller.scrollTop += anchor.focused.getBoundingClientRect().top - anchor.top;
	}, [visibleRows]);

	// Pointer clicks can open a card that is only partly visible. Saving the position at which the
	// card would be vertically centered below the toolbar (without scrolling) shows it fully after Back,
	// so restoring its focus does not scroll the page again.
	const rememberCenteredScrollTop = useCallback((card, row) => {
		// Searching from the row skips the row's horizontal card scroller.
		const scroller = findVerticalScrollableAncestor(row);
		if (!scroller) return;
		const scrollerRect = scroller.getBoundingClientRect();
		const toolbarBottom = document.querySelector('[data-bf-navbar="true"]')?.getBoundingClientRect().bottom || 0;
		const visibleCenter = (Math.max(scrollerRect.top, toolbarBottom) + scrollerRect.bottom) / 2;
		const cardRect = card.getBoundingClientRect();
		const cardCenter = (cardRect.top + cardRect.bottom) / 2;
		const maxTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
		const centeredTop = Math.min(maxTop, Math.max(0, scroller.scrollTop + cardCenter - visibleCenter));
		handleHomeScrollMemory({scrollTop: centeredTop});
	}, [handleHomeScrollMemory]);

	const handleItemClick = useCallback((item) => {
		// Rows are remembered instead of cards: the Panel can't look inside row containers, but the
		// row restores its own last focused card.
		const activeElement = document.activeElement;
		const row = activeElement?.closest?.('[data-spotlight-id^="home-row-"]');
		rememberHomeFocus(row ? row.dataset.spotlightId : activeElement?.dataset?.spotlightId);
		if (row && Spotlight.getPointerMode()) rememberCenteredScrollTop(activeElement, row);
		if (item?.IsDiscoveryItem) {
			activateDiscoveryItem(item);
			return;
		}
		onItemSelect(item);
	}, [activateDiscoveryItem, onItemSelect, rememberCenteredScrollTop]);

	const handleViewMoreSection = useCallback((sectionKey) => {
		const descriptor = serverHomeRows.find((row) => row.key === sectionKey)?.descriptor ||
			getHomeSectionDescriptor(sectionKey);
		if (!descriptor) return;
		handleNavigation('homeSection', descriptor);
	}, [handleNavigation, serverHomeRows]);

	const getCardImageCandidates = useCallback((item) => {
		return mergeMediaItemImageCandidates(
			item,
			getLandscapeCardImageUrls(item, {width: 640, quality: 76})
		);
	}, []);

	const getMediaRowImageCandidates = useCallback((id, mediaItem) => {
		return getCardImageCandidates(mediaItem);
	}, [getCardImageCandidates]);

	const handleRowFocus = useCallback((rowIndex, rowNode) => {
		// Pointer focus follows cards moving under the Magic Remote cursor while wheel scrolling;
		// correcting the scroll position there fights the wheel.
		if (Spotlight.getPointerMode()) return;
		if (!rowNode || lastFocusedRowRef.current === rowIndex) return;
		lastFocusedRowRef.current = rowIndex;
		window.cancelAnimationFrame(rowVisibilityFrameRef.current);
		rowVisibilityFrameRef.current = window.requestAnimationFrame(() => {
			const scroller = homeVerticalScrollerRef.current || findVerticalScrollableAncestor(rowNode);
			if (!scroller) return;
			homeVerticalScrollerRef.current = scroller;
			if (!homeHeaderBottomRef.current) {
				const toolbar = document.querySelector('[data-bf-navbar="true"]');
				homeHeaderBottomRef.current = toolbar?.getBoundingClientRect().bottom || 0;
			}
			const delta = getVerticalVisibilityDelta({
				targetRect: rowNode.getBoundingClientRect(),
				scrollerRect: scroller.getBoundingClientRect(),
				topBoundary: homeHeaderBottomRef.current,
				topPadding: 12,
				bottomPadding: 16
			});
			if (delta) scroller.scrollTop = Math.max(0, scroller.scrollTop + delta);
			rowVisibilityFrameRef.current = 0;
		});
	}, []);

	useEffect(() => {
		if (!isActive) return undefined;
		const resetCachedGeometry = () => {
			homeVerticalScrollerRef.current = null;
			homeHeaderBottomRef.current = 0;
			lastFocusedRowRef.current = -1;
		};
		window.addEventListener('resize', resetCachedGeometry);
		return () => {
			window.removeEventListener('resize', resetCachedGeometry);
			window.cancelAnimationFrame(rowVisibilityFrameRef.current);
			resetCachedGeometry();
		};
	}, [isActive]);

	const captureHomeScrollTo = useCallback((fn) => {
		homeScrollToRef.current = fn;
		captureHomeScrollRestore(fn);
	}, [captureHomeScrollRestore]);

	const focusTopToolbarAction = useCallback(() => (
		focusToolbarSpotlightTargets(['toolbar-home', 'toolbar-user'])
	), []);

	const focusHeroPrimaryAction = useCallback(() => {
		Spotlight.focus('home-hero-play');
	}, []);

	const handleHomeCardKeyDown = useCallback((e) => {
		const code = e.keyCode || e.which;
		if (code !== KeyCodes.UP) return;
		const rowIndex = Number(e.currentTarget.dataset.rowIndex);
		if (!Number.isInteger(rowIndex) || rowIndex !== 0) return;
		e.preventDefault();
		e.stopPropagation();
		if (typeof homeScrollToRef.current === 'function') {
			homeScrollToRef.current({align: 'top', animate: true});
		}
		focusTopToolbarAction();
	}, [focusTopToolbarAction]);

	const panelBackdropItem = heroItems[0] || visibleRows.find(({row}) => row.items?.length > 0)?.row.items[0] || null;
	const hasHeroActionRef = useRef(false);
	useEffect(() => {
		hasHeroActionRef.current = showMediaBar && heroItems.length > 0;
	}, [heroItems.length, showMediaBar]);
	const handleToolbarNavigateDown = useCallback(() => {
		if (!hasHeroActionRef.current) return false;
		focusHeroPrimaryAction();
		return true;
	}, [focusHeroPrimaryAction]);
	const handleHomePanelKeyDownCapture = useCallback((event) => {
		const code = event.keyCode || event.which;
		if (code !== KeyCodes.DOWN) return;
		const activeElement = document.activeElement;
		const spotlightId = activeElement?.dataset?.spotlightId || '';
		const firstActionableRow = visibleRows.find(({row}) => (
			(!row.status || row.status === SERVER_HOME_ROW_STATUS.READY) && row.items.length > 0
		));
		if (!spotlightId.startsWith('home-hero-') || !firstActionableRow) return;
		event.preventDefault();
		event.stopPropagation();
		event.stopImmediatePropagation?.();
		Spotlight.focus(`home-row-more-${firstActionableRow.key}`);
	}, [visibleRows]);
	const rowCount = visibleRows.length;
	const restoreIndex = initialFocus ? visibleRows.findIndex(({key}) => (
		initialFocus === `home-row-${key}` || initialFocus === `home-row-more-${key}`
	)) : 0;
	// Mount through the restore target. Unknown targets still need the complete layout.
	const rowLimit = serverHomeActive || restoreIndex === -1
		? rowCount
		: Math.max(builtInLimit, restoreIndex + 1);
	useEffect(() => {
		if (!isActive || loading || rowLimit >= rowCount) return undefined;
		let frame = window.requestAnimationFrame(() => {
			frame = window.requestAnimationFrame(() => setBuiltInLimit(limit => Math.max(limit, rowLimit + 1)));
		});
		return () => window.cancelAnimationFrame(frame);
	}, [isActive, loading, rowCount, rowLimit]);
	const renderedRows = visibleRows.slice(0, rowLimit);
	const hasContent = visibleRows.length > 0;
	const hasHero = showMediaBar && heroItems.length > 0;
	const showEmptyState = !hasContent && !hasHero;
	const serverHomeStatus = getServerHomeRowsStatus(serverHomeRows);
	const serverHomeIsEmpty = serverHomeActive && !serverHomeStatus.pending && !serverHomeStatus.hasDisplayableItems;
	const useCinematicHome = HOME_DESIGN_VARIANT === HOME_DESIGN_CINEMATIC;
	const topToolbar = (
		<Toolbar
			activeSection="home"
			isActive={isActive}
			onNavigateDown={handleToolbarNavigateDown}
			{...toolbarActions}
		/>
	);

	if (loading) {
		return (
			<Panel {...rest}>
				{topToolbar}
				<div className={css.loading}>
					<BreezyLoadingOverlay />
				</div>
			</Panel>
		);
	}

	return (
		<Panel
			{...rest}
			autoFocus={autoFocusSelector ?? rest.autoFocus}
			onKeyDownCapture={handleHomePanelKeyDownCapture}
			onScrollCapture={captureMotion}
		>
			{topToolbar}
			{showEmptyState && (
				<div className={css.emptyStateCenter}>
					<div className={css.emptyState}>
						<BodyText>
							{serverHomeIsEmpty
								? 'The server returned no Home rows. Configure the server Home provider or disable server-configured Home rows in Settings.'
								: 'No content found. Check browser console (F12) for API errors.'}
						</BodyText>
					</div>
				</div>
			)}
			{useCinematicHome ? <MediaPanelBackdrop item={panelBackdropItem} /> : null}
			<Scroller
				className={`${css.scroller} ${useCinematicHome ? css.scrollerCinematic : ''}`}
				cbScrollTo={captureHomeScrollTo}
				onScroll={handleHomeScrollMemory}
				onScrollStop={handleHomeScrollMemoryStop}
				verticalScrollbar={useCinematicHome ? 'hidden' : 'auto'}
			>
				<div className={`${css.content} ${useCinematicHome ? css.contentCinematic : ''}`}>
					{!useCinematicHome ? <MediaPanelBackdrop item={panelBackdropItem} /> : null}
					{hasHero && (
						<HeroBanner
							items={heroItems}
							onPlayClick={handleItemClick}
							isActive={isActive && !screensaverActive}
							variant={HOME_DESIGN_VARIANT}
						/>
					)}

					{renderedRows.map(({key, row}, rowIndex) => (
						<MediaRow
							key={key}
							title={row.title}
							items={row.items}
							loading={row.loading}
							status={row.status}
							errorMessage={row.errorMessage}
							onRetry={row.status === SERVER_HOME_ROW_STATUS.ERROR
								? handleRetryServerHomeRow
								: undefined}
							onItemClick={handleItemClick}
							getImageCandidates={getMediaRowImageCandidates}
							onRowVisible={serverHomeActive ? handleRowVisible : undefined}
							onRowFocus={handleRowFocus}
							showEpisodeProgress={row.showEpisodeProgress}
							reserveSubtitleLine={row.reserveSubtitleLine === true}
							rowIndex={rowIndex}
							onCardKeyDown={handleHomeCardKeyDown}
							onMoreClick={handleViewMoreSection}
							moreSpotlightId={`home-row-more-${key}`}
							sectionKey={key}
							variant={HOME_DESIGN_VARIANT}
						/>
					))}
				</div>
			</Scroller>
			<ProviderItemPopup
				open={externalItemOpen}
				title={externalItem?.Name || 'Discovery'}
				detail={externalItem?.Overview || 'No overview is available.'}
				item={externalItem}
				onClose={closeExternalItem}
				onHide={clearExternalItem}
			/>
		</Panel>
	);
};

export default HomePanel;
