/* eslint-disable react/prop-types */
import {act, fireEvent, screen, waitFor} from '@testing-library/react';
import {renderWithBreezyfin} from '../../testUtils/renderWithBreezyfin';
import MediaVirtualGrid from '../MediaVirtualGrid';

const mockScrollTo = jest.fn();
let mockVirtualGridProps = null;

jest.mock('@enact/sandstone/Spinner', () => function TestSpinner() {
	return <span>Loading</span>;
});

jest.mock('@enact/sandstone/VirtualList', () => ({
	VirtualGridList: function TestVirtualGridList(props) {
		const React = require('react');
		const {cbScrollTo} = props;
		mockVirtualGridProps = props;
		React.useEffect(() => {
			cbScrollTo?.(mockScrollTo);
			return () => cbScrollTo?.(null);
		}, [cbScrollTo]);
		return (
			<div data-testid="virtual-grid">
				{Array.from({length: props.dataSize}, (_, index) => (
					<div key={index}>
						{props.itemRenderer({...props.childProps, index})}
					</div>
				))}
			</div>
		);
	}
}));

const ItemRenderer = ({index, items, onVirtualItemFocusEvent}) => (
	<button
		type="button"
		data-index={index}
		onFocus={onVirtualItemFocusEvent}
	>
		{items[index].Name}
	</button>
);

describe('MediaVirtualGrid integration', () => {
	beforeEach(() => {
		mockScrollTo.mockClear();
		mockVirtualGridProps = null;
	});

	it('shows append feedback only for a sustained request on the active query', () => {
		jest.useFakeTimers();
		try {
			const page = (queryKey, loadingMore = true, isActive = true) => (
				<MediaVirtualGrid
					id="results" items={[]} itemRenderer={ItemRenderer}
					queryKey={queryKey} loadingMore={loadingMore} isActive={isActive}
				/>
			);
			const {rerender} = renderWithBreezyfin(page('fast'));
			rerender(page('fast', false));
			act(() => jest.advanceTimersByTime(200));
			expect(screen.queryByText('Loading')).toBeNull();
			rerender(page('old'));
			act(() => jest.advanceTimersByTime(150));
			rerender(page('new'));
			act(() => jest.advanceTimersByTime(100));
			expect(screen.queryByText('Loading')).toBeNull();
			act(() => jest.advanceTimersByTime(80));
			expect(screen.getByText('Loading')).toBeTruthy();
			rerender(page('new', true, false));
			expect(screen.queryByText('Loading')).toBeNull();
		} finally {
			jest.useRealTimers();
		}
	});

	it('restores a stable item through the VirtualGridList scroll API', async () => {
		renderWithBreezyfin(
			<MediaVirtualGrid
				id="results"
				items={[{Id: 'a', Name: 'Alpha'}, {Id: 'b', Name: 'Beta'}]}
				itemRenderer={ItemRenderer}
				queryKey="query-one"
				restoreItemId="b"
			/>
		);

		await waitFor(() => expect(mockScrollTo).toHaveBeenCalledWith({
			index: 1,
			focus: true,
			animate: false
		}));
	});

	it('defers Search overscan until focus or scrolling but not during restoration', () => {
		const page = (queryKey, restoreItemId) => (
			<MediaVirtualGrid
				id="results" items={[{Id: 'a', Name: 'Alpha'}]} itemRenderer={ItemRenderer}
				queryKey={queryKey} restoreItemId={restoreItemId} deferOverhang overhang={1}
			/>
		);
		const {rerender} = renderWithBreezyfin(page('first'));
		expect(mockVirtualGridProps.overhang).toBe(0);
		fireEvent.focus(screen.getByText('Alpha'));
		expect(mockVirtualGridProps.overhang).toBe(1);
		rerender(page('second'));
		expect(mockVirtualGridProps.overhang).toBe(0);
		act(() => mockVirtualGridProps.onScrollStart({}));
		expect(mockVirtualGridProps.overhang).toBe(1);
		rerender(page('third', 'a'));
		expect(mockVirtualGridProps.overhang).toBe(1);
	});

	it('tracks focus and requests pagination with one extra Search row', () => {
		const focusedItemIdRef = {current: null};
		const onLoadMore = jest.fn();
		renderWithBreezyfin(
			<MediaVirtualGrid
				id="results"
				items={[{Id: 'a', Name: 'Alpha'}, {Id: 'b', Name: 'Beta'}]}
				itemRenderer={ItemRenderer}
				focusedItemIdRef={focusedItemIdRef}
				overhang={1}
				hasMore
				loadMoreThreshold={0}
				onLoadMore={onLoadMore}
			/>
		);

		expect(mockVirtualGridProps.overhang).toBe(1);
		fireEvent.focus(screen.getByText('Beta'));
		expect(focusedItemIdRef.current).toBe('b');
		expect(onLoadMore).toHaveBeenCalledTimes(1);

		act(() => mockVirtualGridProps.onScrollStop({moreInfo: {lastVisibleIndex: 1}}));
		expect(onLoadMore).toHaveBeenCalledTimes(2);
	});

	it('checks the current page when a scroller retains its first listeners', () => {
		const load = jest.fn();
		const next = jest.fn();
		const page = (count, props) => (
			<MediaVirtualGrid
				id="results"
				items={Array.from({length: count}, (_, i) => ({Id: String(i), Name: String(i)}))}
				itemRenderer={ItemRenderer}
				hasMore
				onLoadMore={load}
				{...props}
			/>
		);
		const {rerender} = renderWithBreezyfin(page(30));
		const {onScrollStop, childProps} = mockVirtualGridProps;
		const stop = (lastVisibleIndex) => act(() => onScrollStop({moreInfo: {lastVisibleIndex}}));
		stop(18);
		expect(load).toHaveBeenCalledTimes(1);
		rerender(page(30, {loadingMore: true}));
		stop(21);
		rerender(page(60));
		stop(21);
		expect(load).toHaveBeenCalledTimes(1);
		stop(48);
		expect(load).toHaveBeenCalledTimes(2);
		rerender(page(68, {hasMore: false}));
		stop(67);
		childProps.onVirtualItemFocusEvent({currentTarget: {dataset: {index: '67'}}});
		rerender(page(30, {isActive: false}));
		stop(29);
		expect(load).toHaveBeenCalledTimes(2);
		rerender(page(20, {queryKey: 'replacement', onLoadMore: next}));
		stop(67);
		expect(next).not.toHaveBeenCalled();
		stop(19);
		expect(next).toHaveBeenCalledTimes(1);
	});

	it('keeps the virtual scroller mounted when its results are temporarily cleared', () => {
		const {rerender} = renderWithBreezyfin(
			<MediaVirtualGrid
				id="results"
				items={[{Id: 'a', Name: 'Alpha'}]}
				itemRenderer={ItemRenderer}
			/>
		);
		const initialGrid = screen.getByTestId('virtual-grid');

		rerender(
			<MediaVirtualGrid
				id="results"
				items={[]}
				itemRenderer={ItemRenderer}
				data-spotlight-container-disabled
			/>
		);

		expect(screen.getByTestId('virtual-grid')).toBe(initialGrid);
		expect(mockVirtualGridProps.dataSize).toBe(0);
	});
});
