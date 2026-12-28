import {useCallback, useEffect, useRef, useState} from 'react';
import jellyfinService from '../../../services/jellyfinService';
import {MEDIA_GRID_PAGE_SIZE} from '../../../constants/pagination';
import {resolveSearchPageProgress} from '../../../utils/searchPagination';

const SEARCH_DELAY_MS = 350;

const createRequest = () => ({
	controller: typeof AbortController === 'function' ? new AbortController() : null
});

const emptyPage = (searchTerm, selectedFilterIds) => ({
	searchTerm, selectedFilterIds, results: [], hasSearched: false, hasMore: false, nextStartIndex: 0
});

export const useSearchPages = ({cachedState, initialFilters, buildFilterTypes, resetGridScroll}) => {
	const [page, setPage] = useState(() => {
		const results = Array.isArray(cachedState?.results) ? cachedState.results : [];
		return {
			...emptyPage(cachedState?.searchTerm || '', initialFilters),
			results,
			hasSearched: cachedState?.hasSearched === true,
			searchFailed: cachedState?.searchFailed === true,
			hasMore: cachedState?.hasMore === true,
			nextStartIndex: Math.max(results.length, Number(cachedState?.nextStartIndex) || 0)
		};
	});
	const [loading, setLoading] = useState(false);
	const [loadingMore, setLoadingMore] = useState(false);
	const pending = useRef(null);

	const cancel = useCallback(() => {
		const previous = pending.current;
		pending.current = null;
		clearTimeout(previous?.timer);
		previous?.controller?.abort();
	}, []);
	useEffect(() => cancel, [cancel]);

	const fetchPage = useCallback(async (request, query, append) => {
		const {searchTerm, selectedFilterIds, nextStartIndex, results} = query;
		const types = buildFilterTypes(selectedFilterIds);
		try {
			const response = await jellyfinService.searchPage(
				searchTerm.trim(), types, MEDIA_GRID_PAGE_SIZE, nextStartIndex, request.controller?.signal
			);
			if (pending.current !== request) return;
			if (response?.error) throw response.error;
			const progress = resolveSearchPageProgress({
				page: response, existingItems: results, pageSize: MEDIA_GRID_PAGE_SIZE, fallbackStartIndex: nextStartIndex
			});
			if (!append) resetGridScroll();
			setPage({
				searchTerm, selectedFilterIds, hasSearched: true, hasMore: progress.hasMore,
				nextStartIndex: progress.nextStartIndex,
				results: append ? [...results, ...progress.uniqueItems] : progress.uniqueItems
			});
		} catch (error) {
			if (pending.current !== request) return;
			console.error('Search failed:', error);
			// A later focus or scroll can retry the same uncommitted offset.
			if (!append) setPage({...query, searchFailed: true});
		} finally {
			if (pending.current === request) {
				pending.current = null;
				setLoading(false);
				setLoadingMore(false);
			}
		}
	}, [buildFilterTypes, resetGridScroll]);

	const scheduleSearch = useCallback((term, filters) => {
		cancel();
		setLoadingMore(false);
		const query = emptyPage(term, filters);
		if (term.trim().length < 2) {
			setPage(query);
			setLoading(false);
			resetGridScroll();
			return;
		}
		setLoading(true);
		const request = createRequest();
		pending.current = request;
		request.timer = setTimeout(() => fetchPage(request, query, false), SEARCH_DELAY_MS);
	}, [cancel, fetchPage, resetGridScroll]);

	const loadNextPage = useCallback(() => {
		if (pending.current || !page.hasMore || page.searchTerm.trim().length < 2) return;
		const request = createRequest();
		pending.current = request;
		setLoadingMore(true);
		return fetchPage(request, page, true);
	}, [fetchPage, page]);

	return {page, loading, loadingMore, scheduleSearch, loadNextPage};
};
