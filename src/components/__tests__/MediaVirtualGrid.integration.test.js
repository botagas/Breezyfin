/* eslint-disable react/prop-types */
import {act, createEvent, fireEvent, screen, waitFor} from '@testing-library/react';
import Spotlight from '@enact/spotlight';
import {renderWithBreezyfin} from '../../testUtils/renderWithBreezyfin';
import MediaVirtualGrid, {MEDIA_VIRTUAL_GRID_VARIANTS} from '../MediaVirtualGrid';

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
			<div data-testid="virtual-grid" onKeyDown={props.onKeyDown || (event => event.stopPropagation())}>
				{Array.from({length: props.dataSize}, (_, index) => (
					<div key={index}>
						{props.itemRenderer({...props.childProps, index})}
					</div>
				))}
			</div>
		);
	}
}));

const ItemRenderer = ({index, items, onVirtualItemFocusEvent, onItemClick}) => (
	<button
		type="button"
		className="spottable"
		data-index={index}
		data-item-id={items[index].Id}
		onClick={onItemClick}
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

	describe('opt-in vertical destinations', () => {
		const items = Array.from({length: 24}, (_, i) => ({Id: String(i), Name: `Card ${i}`}));
		const card = index => screen.getByText(`Card ${index}`);
		const press = (index, keyCode, options) => {
			const passedThrough = fireEvent.keyDown(card(index), {keyCode, ...options});
			fireEvent.keyUp(card(index), {keyCode});
			return passedThrough;
		};
		const down = (index, options) => press(index, 40, options);
		const page = props => (
			<MediaVirtualGrid id="grid" itemRenderer={ItemRenderer} items={items} trackVerticalDestination {...props} />
		);
		const start = (stride = 3, props) => {
			const view = renderWithBreezyfin(page(props));
			Spotlight.setPointerMode(false);
			act(() => card(0).focus());
			expect(down(0)).toBe(true);
			act(() => card(stride).focus());
			expect(down(stride)).toBe(true);
			return view;
		};

		it('advances one destination despite late intermediate focus, without changing committed focus early', () => {
			const focusedItemIdRef = {current: null};
			start(4, {focusedItemIdRef});
			expect(down(4)).toBe(false);
			expect(mockScrollTo).toHaveBeenLastCalledWith({index: 12, focus: true, animate: false});
			expect(focusedItemIdRef.current).toBe('4');
			fireEvent.focus(card(8));
			expect(down(8)).toBe(false);
			expect(mockScrollTo).toHaveBeenLastCalledWith({index: 16, focus: true, animate: false});
			fireEvent.focus(card(16));
			expect(fireEvent.keyDown(card(16), {keyCode: 13})).toBe(true);
			expect(down(16)).toBe(false);
			expect(mockScrollTo).toHaveBeenLastCalledWith({index: 20, focus: true, animate: false});
			expect(mockScrollTo).toHaveBeenCalledTimes(3);
		});

		it('does not open a stale card or deliver a delayed OK release to a different card', () => {
			const onItemClick = jest.fn();
			start(3, {itemRendererProps: {onItemClick}});
			expect(fireEvent.keyDown(card(3), {keyCode: 13})).toBe(false);
			fireEvent.click(card(3));
			expect(onItemClick).not.toHaveBeenCalled();
			fireEvent.focus(card(6));
			expect(fireEvent.keyDown(card(6), {keyCode: 13, repeat: true})).toBe(false);
			expect(fireEvent.keyUp(card(6), {keyCode: 13})).toBe(false);
			fireEvent.click(card(6));
			expect(onItemClick).toHaveBeenCalledTimes(1);
		});

		it('keeps the last loaded destination protected and accepts the appended page', () => {
			const {rerender} = start(3, {items: items.slice(0, 7)});
			expect(down(3)).toBe(false);
			expect(fireEvent.keyDown(card(3), {keyCode: 13})).toBe(false);
			expect(mockScrollTo).not.toHaveBeenCalled();
			rerender(page({items}));
			expect(down(3)).toBe(false);
			expect(mockScrollTo).toHaveBeenCalledWith({index: 9, focus: true, animate: false});
		});

		it('allows immediate OK after the native grid leaves a bottom-row Down unhandled', () => {
			const onItemClick = jest.fn();
			const onKeyDown = jest.fn();
			renderWithBreezyfin(page({
				items: items.slice(0, 3),
				onKeyDown,
				itemRendererProps: {onItemClick}
			}));
			Spotlight.setPointerMode(false);
			act(() => card(1).focus());
			down(1);
			press(1, 13);
			expect(onKeyDown.mock.calls.map(([event]) => event.keyCode)).toEqual([40, 13]);
			fireEvent.click(card(1));
			expect(onItemClick).toHaveBeenCalledTimes(1);
			expect(mockScrollTo).not.toHaveBeenCalled();
		});

		it('does not keep a diagonal stride after leaving an incomplete final row', () => {
			renderWithBreezyfin(page({items: items.slice(0, 10)}));
			Spotlight.setPointerMode(false);
			act(() => card(8).focus());
			down(8);
			fireEvent.focus(card(9));
			expect(press(9, 38)).toBe(true);
			fireEvent.focus(card(6));
			expect(press(6, 38)).toBe(true);
			expect(press(6, 38)).toBe(false);
			expect(mockScrollTo).toHaveBeenLastCalledWith({index: 0, focus: true, animate: false});
		});

		it('hands an interrupted native move to a pointer card without changing the viewport', () => {
			start();
			const grid = screen.getByTestId('virtual-grid');
			grid.style.overflowY = 'auto';
			Object.defineProperties(grid, {clientHeight: {value: 400}, scrollHeight: {value: 1200}});
			grid.scrollTop = 218;
			fireEvent.pointerMove(card(2));
			fireEvent.mouseMove(card(2));
			expect(mockScrollTo.mock.calls).toEqual([
				[{index: 2, focus: true, animate: false}],
				[{position: {y: 218}, animate: false}]
			]);
			expect(fireEvent.click(card(2))).toBe(true);
		});

		it('ends instant movement after a gap or change of direction', () => {
			const timedDown = (index, timeStamp) => {
				const event = createEvent.keyDown(card(index), {keyCode: 40});
				Object.defineProperty(event, 'timeStamp', {value: timeStamp});
				const result = fireEvent(card(index), event);
				fireEvent.keyUp(card(index), {keyCode: 40});
				return result;
			};
			start();
			expect(timedDown(3, 500)).toBe(false);
			fireEvent.focus(card(9));
			expect(timedDown(9, 650)).toBe(false);
			fireEvent.focus(card(12));
			expect(timedDown(12, 1130)).toBe(true);
			expect(timedDown(12, 1200)).toBe(false);
			fireEvent.focus(card(18));
			expect(fireEvent.keyDown(card(18), {keyCode: 38})).toBe(true);
			expect(mockScrollTo).toHaveBeenCalledTimes(3);
		});

		it('can move immediately after native focus without waiting to miss a deadline', () => {
			start();
			mockVirtualGridProps.childProps.onVirtualItemMount(9, '9');
			fireEvent.focus(card(6));
			expect(down(6)).toBe(false);
			expect(mockScrollTo).toHaveBeenCalledWith({index: 9, focus: true, animate: false});
		});

		it('keeps the previous row in a one-row landscape window without moving the first press', () => {
			start(3, {variant: MEDIA_VIRTUAL_GRID_VARIANTS.LANDSCAPE, overhang: 1});
			expect(mockScrollTo).not.toHaveBeenCalled();
			expect(down(3)).toBe(false);
			const centered = {focus: true, animate: false, stickTo: 'center', disallowNegativeOffset: true};
			expect(mockScrollTo).toHaveBeenLastCalledWith({...centered, index: 9});
			fireEvent.focus(card(9));
			expect(press(9, 38)).toBe(true);
			fireEvent.focus(card(6));
			expect(press(6, 38)).toBe(false);
			expect(mockScrollTo).toHaveBeenLastCalledWith({...centered, index: 3});
			fireEvent.focus(card(3));
			expect(press(3, 38)).toBe(false);
			expect(mockScrollTo).toHaveBeenLastCalledWith({index: 0, focus: true, animate: false});
			fireEvent.focus(card(0));
			expect(press(0, 38)).toBe(true);
		});

		it('keeps the active column after a page append, including the first row', () => {
			const props = {variant: MEDIA_VIRTUAL_GRID_VARIANTS.LANDSCAPE, overhang: 1};
			const {rerender} = renderWithBreezyfin(page({...props, items: items.slice(0, 9)}));
			Spotlight.setPointerMode(false);
			act(() => card(2).focus());
			down(2);
			fireEvent.focus(card(5));
			down(5);
			rerender(page(props));
			expect(down(5)).toBe(false);
			expect(mockScrollTo).toHaveBeenLastCalledWith({
				index: 11, focus: true, animate: false, stickTo: 'center', disallowNegativeOffset: true
			});
			fireEvent.focus(card(11));
			expect(press(11, 38)).toBe(true);
			fireEvent.focus(card(8));
			press(8, 38);
			fireEvent.focus(card(5));
			press(5, 38);
			expect(mockScrollTo).toHaveBeenLastCalledWith({index: 2, focus: true, animate: false});
		});

		it.each([0, 2])('keeps native jump alignment with overhang %i', overhang => {
			start(3, {variant: MEDIA_VIRTUAL_GRID_VARIANTS.LANDSCAPE, overhang});
			down(3);
			expect(mockScrollTo).toHaveBeenLastCalledWith({index: 9, focus: true, animate: false});
		});

		it('drops an outstanding alignment request when the window changes', () => {
			jest.useFakeTimers();
			try {
				const props = {variant: MEDIA_VIRTUAL_GRID_VARIANTS.LANDSCAPE, overhang: 1};
				const {rerender} = start(3, props);
				mockVirtualGridProps.childProps.onVirtualItemMount(3, '3');
				down(3);
				rerender(page({...props, overhang: 2}));
				act(() => jest.advanceTimersByTime(35));
				expect(mockScrollTo).not.toHaveBeenCalled();
				expect(down(3)).toBe(true);
			} finally {
				jest.useRealTimers();
			}
		});

		it('gives a recycled destination one frame and replaces the pending request instead of queueing', () => {
			jest.useFakeTimers();
			try {
				start();
				const register = mockVirtualGridProps.childProps.onVirtualItemMount;
				register(3, '3');
				const recycle = register(9, '9');
				recycle();
				down(3);
				down(3);
				expect(mockScrollTo).not.toHaveBeenCalled();
				register(12, '12');
				act(() => jest.advanceTimersByTime(20));
				expect(mockScrollTo).toHaveBeenCalledTimes(1);
				expect(mockScrollTo).toHaveBeenCalledWith({index: 12, focus: true, animate: false});
			} finally {
				jest.useRealTimers();
			}
		});

		it('drops a recycled destination when the document hides without a window blur', () => {
			jest.useFakeTimers();
			const hidden = jest.spyOn(document, 'hidden', 'get').mockReturnValue(false);
			try {
				start();
				mockVirtualGridProps.childProps.onVirtualItemMount(3, '3');
				down(3);
				hidden.mockReturnValue(true);
				fireEvent(document, new Event('visibilitychange'));
				hidden.mockReturnValue(false);
				fireEvent(document, new Event('visibilitychange'));
				act(() => jest.advanceTimersByTime(35));
				expect(mockScrollTo).not.toHaveBeenCalled();
				expect(press(3, 13)).toBe(true);
				expect(down(3)).toBe(true);
			} finally {
				hidden.mockRestore();
				jest.useRealTimers();
			}
		});

		it.each(['reverse', 'pointer', 'replacement', 'unmount'])('cancels the outstanding frame on %s', reason => {
			jest.useFakeTimers();
			try {
				const {rerender, unmount} = start();
				mockVirtualGridProps.childProps.onVirtualItemMount(9, 'old');
				down(3);
				if (reason === 'reverse') press(3, 38);
				if (reason === 'pointer') fireEvent.pointerMove(card(2));
				if (reason === 'replacement') rerender(page({queryKey: 'other'}));
				if (reason === 'unmount') unmount();
				act(() => jest.advanceTimersByTime(30));
				expect(mockScrollTo).not.toHaveBeenCalled();
			} finally {
				jest.useRealTimers();
			}
		});

		it.each([false, true])('leaves repeated keydowns without release to Sandstone (repeat: %s)', repeat => {
			start();
			fireEvent.focus(card(6));
			fireEvent.keyDown(card(6), {keyCode: 38});
			fireEvent.focus(card(3));
			expect(fireEvent.keyDown(card(3), {keyCode: 38, repeat})).toBe(true);
			fireEvent.keyUp(card(3), {keyCode: 38});
			expect(mockScrollTo).not.toHaveBeenCalled();
		});

		it('tracks upward moves in the same column but lets the first row exit normally', () => {
			const up = index => press(index, 38);
			start();
			fireEvent.focus(card(6));
			expect(up(6)).toBe(true);
			expect(up(6)).toBe(false);
			expect(mockScrollTo).toHaveBeenCalledWith({index: 0, focus: true, animate: false});
			fireEvent.focus(card(0));
			expect(up(0)).toBe(true);
			expect(fireEvent.keyDown(card(0), {keyCode: 13})).toBe(true);
		});

		it('expires a missed focus without replaying keys or moving after teardown', () => {
			jest.useFakeTimers();
			try {
				const {unmount} = start();
				act(() => jest.advanceTimersByTime(1000));
				expect(fireEvent.keyDown(card(3), {keyCode: 13})).toBe(false);
				act(() => jest.advanceTimersByTime(700));
				expect(fireEvent.keyDown(card(3), {keyCode: 13})).toBe(true);
				expect(down(3)).toBe(true);
				unmount();
				act(() => jest.runOnlyPendingTimers());
				expect(mockScrollTo).not.toHaveBeenCalled();
			} finally {
				jest.useRealTimers();
			}
		});

		it('does not infer a row from mismatched recycled cards or intercept in a default grid', () => {
			const {rerender} = start();
			card(3).dataset.itemId = 'previous';
			expect(down(3)).toBe(true);
			card(3).dataset.itemId = '3';
			rerender(<MediaVirtualGrid id="grid" itemRenderer={ItemRenderer} items={items} />);
			down(3);
			fireEvent.focus(card(6));
			expect(down(6)).toBe(true);
			expect(down(6)).toBe(true);
			expect(mockScrollTo).not.toHaveBeenCalled();
		});

		it.each([
			['opposite', () => fireEvent.keyDown(card(3), {keyCode: 38})],
			['horizontal', () => fireEvent.keyDown(card(3), {keyCode: 39})],
			['held', () => down(3, {repeat: true})],
			['pointer', () => fireEvent.mouseDown(card(3))],
			['wheel', () => fireEvent.wheel(card(3))],
			['background', () => fireEvent.blur(window)],
			['resize', () => fireEvent.resize(window)],
			['exit', () => fireEvent.blur(card(3), {relatedTarget: document.body})]
		])('returns control on %s input', (_, interrupt) => {
			start();
			expect(interrupt()).toBe(true);
			expect(down(3)).toBe(true);
			expect(mockScrollTo).not.toHaveBeenCalled();
		});

		it.each([
			['disabled', {trackVerticalDestination: false}],
			['inactive', {isActive: false}],
			['query', {queryKey: 'replacement'}],
			['source', {items: items.map(item => ({...item, Id: 'new-' + item.Id}))}]
		])('discards a pending move on %s changes', (_, props) => {
			const {rerender} = start();
			rerender(page(props));
			expect(down(3)).toBe(true);
			expect(mockScrollTo).not.toHaveBeenCalled();
		});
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
