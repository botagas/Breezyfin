import {act, renderHook} from '@testing-library/react';
import jellyfinService from '../../../../services/jellyfinService';
import {useSearchPages} from '../useSearchPages';

jest.mock('../../../../services/jellyfinService', () => ({searchPage: jest.fn()}));

const options = {
	cachedState: {results: [{Id: 'old'}], searchTerm: 'old', hasSearched: true, hasMore: true, nextStartIndex: 30},
	initialFilters: ['Movie'], buildFilterTypes: ids => ids, resetGridScroll: jest.fn()
};

beforeEach(() => {
	jest.useFakeTimers();
	jellyfinService.searchPage.mockReset();
});
afterEach(() => {
	jest.restoreAllMocks();
	jest.useRealTimers();
});

it('distinguishes a failed search from a valid empty response', async () => {
	jest.spyOn(console, 'error').mockImplementation(() => {});
	jellyfinService.searchPage.mockResolvedValueOnce({items: [], error: Error('offline')})
		.mockResolvedValueOnce({items: []});
	const {result} = renderHook(() => useSearchPages(options));
	const search = () => act(async () => {
		result.current.scheduleSearch('new', ['Movie']);
		jest.advanceTimersByTime(350);
	});
	await search();
	expect(result.current.page).toMatchObject({searchFailed: true, hasSearched: false, results: []});
	await search();
	expect(result.current.page.hasSearched).toBe(true);
	expect(result.current.page.searchFailed).toBeFalsy();
});

it('retries a failed append at the same offset without losing committed items', async () => {
	jest.spyOn(console, 'error').mockImplementation(() => {});
	jellyfinService.searchPage.mockResolvedValueOnce({items: [], error: Error('offline')})
		.mockResolvedValueOnce({items: [{Id: 'next'}]});
	const {result} = renderHook(() => useSearchPages(options));
	await act(() => result.current.loadNextPage());
	expect(result.current.page).toMatchObject(options.cachedState);
	expect(result.current.loadingMore).toBe(false);
	await act(() => result.current.loadNextPage());
	expect(jellyfinService.searchPage.mock.calls.map(call => call[3])).toEqual([30, 30]);
	expect(result.current.page.results).toEqual([{Id: 'old'}, {Id: 'next'}]);
});

it('keeps only the committed snapshot during debounce and cancels superseded pagination', async () => {
	let finish;
	jellyfinService.searchPage.mockImplementationOnce(() => new Promise(resolve => {finish = resolve;}))
		.mockResolvedValueOnce({items: [{Id: 'new'}], totalRecordCount: 1});
	const {result} = renderHook(() => useSearchPages(options));
	act(() => { result.current.loadNextPage(); });
	const [term, filters, , offset, signal] = jellyfinService.searchPage.mock.calls[0];
	expect([term, filters, offset]).toEqual(['old', ['Movie'], 30]);
	act(() => result.current.scheduleSearch('new', ['Series']));
	expect(signal.aborted).toBe(true);
	await act(async () => {
		finish({items: [{Id: 'late'}]});
		await result.current.loadNextPage();
	});
	expect(result.current.page).toMatchObject(options.cachedState);
	expect(result.current.loading).toBe(true);
	expect(jellyfinService.searchPage).toHaveBeenCalledTimes(1);
	await act(async () => { jest.advanceTimersByTime(350); });
	expect(jellyfinService.searchPage).toHaveBeenLastCalledWith('new', ['Series'], expect.any(Number), 0, expect.anything());
	expect(result.current.page).toMatchObject({results: [{Id: 'new'}], searchTerm: 'new', selectedFilterIds: ['Series']});
	expect(result.current.loading).toBe(false);
});

it('cancels the first page on clear and unmount and discards scheduled work', () => {
	jellyfinService.searchPage.mockImplementation(() => new Promise(() => {}));
	const {result, unmount} = renderHook(() => useSearchPages(options));
	const type = term => act(() => result.current.scheduleSearch(term, ['Movie']));
	type('discard');
	type('first');
	act(() => { jest.advanceTimersByTime(350); });
	type('');
	expect(jellyfinService.searchPage.mock.calls[0][4].aborted).toBe(true);
	expect(result.current.page.results).toEqual([]);
	type('second');
	act(() => { jest.advanceTimersByTime(350); });
	unmount();
	expect(jellyfinService.searchPage.mock.calls[1][4].aborted).toBe(true);
	expect(jellyfinService.searchPage).toHaveBeenCalledTimes(2);
});
