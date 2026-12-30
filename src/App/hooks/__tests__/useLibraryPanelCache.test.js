import {act, renderHook} from '@testing-library/react';
import {useLibraryPanelCache} from '../useLibraryPanelCache';

it('retains the latest library snapshot without rendering the owner', () => {
	const render = jest.fn();
	const {result, rerender} = renderHook(() => {
		render();
		return useLibraryPanelCache();
	});
	const cache = result.current;
	const initial = render.mock.calls.length;
	act(() => {
		cache.save('movies', {items: [1]});
		cache.save('series', {items: [3]});
		cache.save('movies', {items: [1, 2], focusedItemId: 2});
	});
	expect(render).toHaveBeenCalledTimes(initial);
	rerender();
	expect(result.current.read().movies).toEqual({items: [1, 2], focusedItemId: 2});
	cache.clear('movies');
	expect(cache.read()).toEqual({series: {items: [3]}});
	cache.clear();
	expect(cache.read()).toEqual({});
});
