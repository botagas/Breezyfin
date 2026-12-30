import {act, renderHook} from '@testing-library/react';
import jellyfinService from '../../../../services/jellyfinService';
import {useLibraryPagination} from '../useLibraryPagination';

jest.mock('../../../../services/jellyfinService', () => ({getLibraryItems: jest.fn()}));

it('keeps the replacement page locked when an earlier library request finishes', async () => {
	const options = {getItemTypesForLibrary: () => ['Movie'], activeFilterIds: ['all'], pageSize: 1};
	const pending = [];
	const getItems = jellyfinService.getLibraryItems;
	getItems.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
	const {result, rerender} = renderHook(activeLibraryId => useLibraryPagination({...options, activeLibraryId}), {
		initialProps: 'first'
	});
	await act(async () => pending[0]([{Id: 'old'}]));
	let oldPage;
	act(() => { oldPage = result.current.loadNextPage(); });
	rerender('second');
	await act(async () => pending[2]([{Id: 'new'}]));
	let newPage;
	act(() => { newPage = result.current.loadNextPage(); });
	await act(async () => {
		pending[1]([{Id: 'ignored'}]);
		await oldPage;
	});
	act(() => { result.current.loadNextPage(); });
	expect(getItems).toHaveBeenCalledTimes(4);
	expect(result.current.loadingMore).toBe(true);
	await act(async () => {
		pending[3]([]);
		await newPage;
	});
	expect(result.current.items).toEqual([{Id: 'new'}]);
	expect(result.current.hasMore).toBe(false);
	await act(async () => result.current.loadNextPage());
	expect(getItems).toHaveBeenCalledTimes(4);
});
