import {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Header, Panel} from '../components/BreezyPanels';
import Button from '../components/BreezyButton';
import MediaBrowseControls from '../components/MediaBrowseControls';
import MediaBrowseOverlay from '../components/MediaBrowseOverlay';
import SelectionOptionButton from '../components/SelectionOptionButton';
import BodyText from '@enact/sandstone/BodyText';
import Popup from '../components/BreezyPopup';
import jellyfinService from '../services/jellyfinService';
import Toolbar from '../components/Toolbar';
import PosterMediaCard from '../components/PosterMediaCard';
import MediaVirtualGrid from '../components/MediaVirtualGrid';
import BreezyLoadingOverlay from '../components/BreezyLoadingOverlay';
import MediaPanelBackdrop from '../components/MediaPanelBackdrop';
import {getPosterCardImageUrls} from '../utils/mediaItemUtils';
import {getMediaCardPresentation} from '../utils/mediaCardPresentation';
import {useCommittedCallback} from '../hooks/useCommittedCallback';
import {useDisclosureMap} from '../hooks/useDisclosureMap';
import {useDisclosureHandlers} from '../hooks/useDisclosureHandlers';
import {useMapById} from '../hooks/useMapById';
import {usePanelToolbarActions} from '../hooks/usePanelToolbarActions';
import {usePanelCacheOnUnmount} from '../hooks/usePanelCacheOnUnmount';
import {usePopupInitialFocus} from '../hooks/usePopupInitialFocus';
import {useSearchPages} from './search-panel/hooks/useSearchPages';

import css from './SearchPanel.module.less';
import browseCss from '../components/MediaBrowseControls.module.less';
import popupStyles from '../styles/popupStyles.module.less';
import {popupShellCss} from '../styles/popupStyles';

const SearchGrid = memo(MediaVirtualGrid);
const FILTER_OPTIONS = [
	{ id: 'movies', label: 'Movies', types: ['Movie'] },
	{ id: 'series', label: 'Series', types: ['Series'] },
	{ id: 'episodes', label: 'Episodes', types: ['Episode'] },
	{ id: 'people', label: 'People', types: ['Person'] }
];
const SEARCH_DISCLOSURE_KEYS = {
	FILTER_POPUP: 'filterPopup'
};
const SEARCH_DISCLOSURE_KEY_LIST = [
	SEARCH_DISCLOSURE_KEYS.FILTER_POPUP
];
const INITIAL_SEARCH_DISCLOSURES = {
	[SEARCH_DISCLOSURE_KEYS.FILTER_POPUP]: false
};
const ALL_FILTER_IDS = FILTER_OPTIONS.map((filter) => filter.id);
const SEARCH_FOCUS_PREFETCH_THRESHOLD = 12;
const SEARCH_GRID_ID = 'search-results-grid';
const sanitizeSelectedFilterIds = (candidateIds) => {
	if (!Array.isArray(candidateIds) || candidateIds.length === 0) return ALL_FILTER_IDS;
	const allowed = new Set(ALL_FILTER_IDS);
	const normalized = candidateIds.filter((id) => allowed.has(id));
	return normalized.length > 0 ? normalized : ALL_FILTER_IDS;
};
const SearchPanel = ({
	onItemSelect,
	onNavigate,
	onSwitchUser,
	onLogout,
	onExit,
	registerBackHandler,
	isActive = false,
	cachedState = null,
	onCacheState = null,
	resetToken = 0,
	...rest
}) => {
	const [searchTerm, setSearchTerm] = useState(() => (
		typeof cachedState?.searchTerm === 'string' ? cachedState.searchTerm : ''
	));
	const {disclosures, openDisclosure, closeDisclosure} = useDisclosureMap(INITIAL_SEARCH_DISCLOSURES);
	const disclosureHandlers = useDisclosureHandlers(
		SEARCH_DISCLOSURE_KEY_LIST,
		openDisclosure,
		closeDisclosure
	);
	const filterPopupOpen = disclosures[SEARCH_DISCLOSURE_KEYS.FILTER_POPUP] === true;
	const openFilterPopup = disclosureHandlers[SEARCH_DISCLOSURE_KEYS.FILTER_POPUP].open;
	const closeFilterPopup = disclosureHandlers[SEARCH_DISCLOSURE_KEYS.FILTER_POPUP].close;
	const [selectedFilterIds, setSelectedFilterIds] = useState(() => (
		sanitizeSelectedFilterIds(cachedState?.selectedFilterIds)
	));
	const gridScrollToRef = useRef(null);
	const lastFocusedItemIdRef = useRef(cachedState?.focusedItemId || null);
	const filterPopupContentRef = useRef(null);
	const lastResetTokenRef = useRef(resetToken);
	const filtersById = useMapById(FILTER_OPTIONS, 'id');
	const appliedFilterCount = useMemo(
		() => (selectedFilterIds.length < FILTER_OPTIONS.length ? selectedFilterIds.length : 0),
		[selectedFilterIds]
	);
	usePopupInitialFocus(filterPopupOpen, filterPopupContentRef);
	const captureGridScrollTo = useCallback((scrollTo) => {
		gridScrollToRef.current = scrollTo;
	}, []);
	const resetGridScroll = useCallback(() => {
		gridScrollToRef.current?.({align: 'top', animate: false});
	}, []);

	const buildFilterTypes = useCallback((filterIds) => {
		if (!Array.isArray(filterIds) || filterIds.length === 0) return null;
		const selectedTypeSet = new Set();
		filterIds.forEach((id) => {
			const option = filtersById.get(id);
			option?.types?.forEach((type) => selectedTypeSet.add(type));
		});
		return Array.from(selectedTypeSet);
	}, [filtersById]);

	const {page, loading, loadingMore, scheduleSearch, loadNextPage} = useSearchPages({
		cachedState, initialFilters: selectedFilterIds, buildFilterTypes, resetGridScroll
	});
	const {results, hasMore, hasSearched} = page;
	useEffect(() => {
		if (lastResetTokenRef.current === resetToken) return;
		lastResetTokenRef.current = resetToken;
		closeDisclosure(SEARCH_DISCLOSURE_KEYS.FILTER_POPUP);
		setSearchTerm('');
		lastFocusedItemIdRef.current = null;
		setSelectedFilterIds(ALL_FILTER_IDS);
		scheduleSearch('', ALL_FILTER_IDS);
	}, [closeDisclosure, resetToken, scheduleSearch]);

	const getCacheSnapshot = useCallback(() => ({
		...page, focusedItemId: lastFocusedItemIdRef.current
	}), [page]);
	usePanelCacheOnUnmount(onCacheState, getCacheSnapshot);

	const handleSearchChange = useCallback((e) => {
		const value = e.value;
		lastFocusedItemIdRef.current = null;
		setSearchTerm(value);
		scheduleSearch(value, selectedFilterIds);
	}, [scheduleSearch, selectedFilterIds]);

	const handleFilterSelection = useCallback((nextSelectedFilterIds) => {
		lastFocusedItemIdRef.current = null;
		setSelectedFilterIds(nextSelectedFilterIds);
		scheduleSearch(searchTerm, nextSelectedFilterIds);
	}, [scheduleSearch, searchTerm]);

	const handleItemClick = useCallback(async (item) => {
		if (item.Type === 'Person') {
			return;
		}
		if (item.Type === 'Season') {
			if (!item.SeriesId) {
				console.warn('[Search] Cannot open season without its parent series id.');
				return;
			}
			try {
				const series = await jellyfinService.getItem(item.SeriesId);
				if (!series) return;
				onItemSelect({...series, __initialSeasonId: item.Id});
			} catch (error) {
				console.error('Failed to open season search result:', error);
			}
			return;
		}
		onItemSelect(item);
	}, [onItemSelect]);

	const handlePanelBack = useCallback(() => {
		if (filterPopupOpen) {
			closeFilterPopup();
			return true;
		}
		return false;
	}, [closeFilterPopup, filterPopupOpen]);

	const toolbarActions = usePanelToolbarActions({
		onNavigate,
		onSwitchUser,
		onLogout,
		onExit,
		registerBackHandler,
		isActive,
		onPanelBack: handlePanelBack
	});

	const handleFilterToggleClick = useCallback((event) => {
		const filterId = event.currentTarget.dataset.filterId;
		if (!filterId) return;
		const isCurrentlySelected = selectedFilterIds.includes(filterId);
		let nextSelected;

		if (isCurrentlySelected) {
			if (selectedFilterIds.length === 1) return;
			nextSelected = selectedFilterIds.filter((id) => id !== filterId);
		} else {
			nextSelected = [...selectedFilterIds, filterId];
		}

		handleFilterSelection(nextSelected);
	}, [handleFilterSelection, selectedFilterIds]);

	const handleSelectAllFilters = useCallback(() => {
		handleFilterSelection(ALL_FILTER_IDS);
	}, [handleFilterSelection]);

	const handleResultCardClick = useCommittedCallback((event) => {
		if (loading) return;
		const itemIndex = Number(event.currentTarget.dataset.index);
		const selectedItem = Number.isInteger(itemIndex) ? results[itemIndex] : null;
		if (!selectedItem) return;
		lastFocusedItemIdRef.current = selectedItem.Id || null;
		onCacheState?.(getCacheSnapshot());
		handleItemClick(selectedItem);
	});

	const renderSearchResult = useCallback(({index, items, ...itemProps}) => {
		const item = items[index];
		if (!item) return null;
		const {onVirtualItemFocusEvent, ...cardProps} = itemProps;
		const presentation = getMediaCardPresentation(item, {includePersonRole: true});
		const imageCandidates = getPosterCardImageUrls(item, {
			maxWidth: 400,
			personMaxWidth: 200,
			includeBackdrop: true,
			includeSeriesFallback: true
		});
		return (
			<PosterMediaCard
				{...cardProps}
				data-index={index}
				itemId={item.Id}
				className={css.resultCard}
				imageCandidates={imageCandidates}
				title={presentation.title}
				subtitle={presentation.subtitle}
				contextBadge={presentation.contextBadge}
				ariaLabel={presentation.ariaLabel}
				placeholderText={item.Name?.charAt(0) || '?'}
				showWatched={item.UserData?.Played === true}
				progressPercent={item.UserData?.PlayedPercentage}
				onClick={handleResultCardClick}
				onFocus={onVirtualItemFocusEvent}
			/>
		);
	}, [handleResultCardClick]);

	return (
		<Panel {...rest}>
			<Header title="Search" />
			<Toolbar
				activeSection="search"
				isActive={isActive}
				{...toolbarActions}
			/>
			<div className={`${css.searchContainer} ${browseCss.panelLayout}`}>
				<MediaPanelBackdrop item={results[0] || null} />
				<MediaBrowseOverlay>
					<MediaBrowseControls
						searchVisible
						searchExpanded
						searchValue={searchTerm}
						searchPlaceholder="Search movies, shows, people..."
						searchSpotlightId="search-input"
						filterSpotlightId="search-filter-trigger"
						onSearchChange={handleSearchChange}
						activeFilterCount={appliedFilterCount}
						onFilterClick={openFilterPopup}
						filterLabel="Search filters"
					/>
				</MediaBrowseOverlay>
				<div className={css.resultsViewport}>
					<SearchGrid
						id={SEARCH_GRID_ID}
						spotlightId={SEARCH_GRID_ID}
						className={css.resultsVirtualGrid}
						items={results}
						overhang={1}
						itemRenderer={renderSearchResult}
						cbScrollTo={captureGridScrollTo}
						isActive={isActive}
						queryKey={`${page.searchTerm}:${page.selectedFilterIds.join(',')}`}
						restoreItemId={lastFocusedItemIdRef.current}
						hasMore={hasMore}
						loadingMore={loadingMore}
						loadMoreThreshold={SEARCH_FOCUS_PREFETCH_THRESHOLD}
						onLoadMore={loadNextPage}
						focusedItemIdRef={lastFocusedItemIdRef}
						data-spotlight-container-disabled={loading || results.length === 0}
						verticalScrollbar="auto"
					/>
					{loading ? (
						<div className={css.resultsStateOverlay}>
							<BreezyLoadingOverlay />
						</div>
					) : page.searchFailed ? (
						<div className={css.resultsStateOverlay}>
							<BodyText>Search failed. Change the search term or filters to retry.</BodyText>
						</div>
					) : hasSearched && results.length === 0 ? (
						<div className={css.resultsStateOverlay}>
							<BodyText>No results found for {searchTerm}</BodyText>
						</div>
					) : !hasSearched ? (
						<div className={css.resultsStateOverlay}>
							<BodyText>Enter a search term to find movies, shows, and more</BodyText>
						</div>
					) : null}
				</div>

				<Popup open={filterPopupOpen} onClose={closeFilterPopup} css={popupShellCss}>
					<div
						ref={filterPopupContentRef}
						className={`${popupStyles.popupSurface} ${browseCss.filterPopupContent}`}
						data-popup-focus-scope="true"
					>
						<BodyText className={browseCss.filterPopupTitle}>Search Filters</BodyText>
						<div className={browseCss.filterPopupActions}>
							<Button size="small" onClick={handleSelectAllFilters} className={browseCss.filterPopupActionButton}>
								Select All
							</Button>
							<Button size="small" onClick={closeFilterPopup} className={browseCss.filterPopupActionButton}>
								Done
							</Button>
						</div>
						<div className={browseCss.filterPopupOptions}>
							{FILTER_OPTIONS.map((filter) => {
								const selected = selectedFilterIds.includes(filter.id);
								return (
									<SelectionOptionButton
										key={filter.id}
										data-filter-id={filter.id}
										selected={selected}
										selectionMode="multiple"
										onClick={handleFilterToggleClick}
										size="small"
										className={browseCss.filterPopupOptionButton}
									>
										{filter.label}
									</SelectionOptionButton>
								);
							})}
						</div>
					</div>
				</Popup>
			</div>
		</Panel>
	);
};

export default SearchPanel;
