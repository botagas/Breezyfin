import {useCallback, useLayoutEffect, useRef} from 'react';
import Spotlight from '@enact/spotlight';
import {KeyCodes} from '../utils/keyCodes';
import {findVerticalScrollableAncestor} from '../utils/verticalFocusScroll';

const DESTINATION_TIMEOUT_MS = 1600;
const BURST_INTERVAL_MS = 360;

const consume = event => {
	event.preventDefault();
	event.stopPropagation();
};

const isSelect = code => code === KeyCodes.ENTER || code === KeyCodes.SPACE;
const getDirection = keyCode => keyCode === KeyCodes.DOWN ? 1 : keyCode === KeyCodes.UP ? -1 : 0;

// Learn the stride from Sandstone. Keep rapid, separate presses from
// restarting smooth scrolling while the next virtual row mounts.
export const useGridDestination = ({enabled, items, getItemId, queryKey, scrollToRef, centerJumps = false}) => {
	const stride = useRef(0);
	const pending = useRef(null);
	const lastMove = useRef(null);
	const mounted = useRef(null);
	const registerItem = useCallback((index, id) => {
		if (!mounted.current) mounted.current = new Map();
		const cards = mounted.current;
		cards.set(index, id);
		return () => cards.delete(index);
	}, []);
	const blockedKey = useRef(null);
	const cancel = useCallback(() => {
		lastMove.current = null;
		if (!pending.current) return;
		window.clearTimeout(pending.current.timer);
		if (pending.current.frame != null) window.cancelAnimationFrame(pending.current.frame);
		pending.current = null;
	}, []);
	const reset = useCallback(() => {
		cancel();
		stride.current = 0;
		blockedKey.current = null;
	}, [cancel]);

	useLayoutEffect(() => {
		if (!enabled) return undefined;
		const handleVisibilityChange = () => {
			if (document.hidden) reset();
		};
		window.addEventListener('resize', reset);
		window.addEventListener('blur', reset);
		document.addEventListener('visibilitychange', handleVisibilityChange);
		return () => {
			window.removeEventListener('resize', reset);
			window.removeEventListener('blur', reset);
			document.removeEventListener('visibilitychange', handleVisibilityChange);
			reset();
		};
	}, [centerJumps, enabled, queryKey, reset]);

	const idAt = useCallback(index => items[index] && getItemId(items[index]), [getItemId, items]);
	useLayoutEffect(() => {
		const move = pending.current || lastMove.current;
		if (move && (idAt(move.from) !== move.originId || idAt(move.index) !== move.id)) reset();
	}, [idAt, reset]);

	if (!enabled) return {registerItem: undefined, handlers: null};

	const indexOf = target => {
		const index = Number(target?.dataset?.index);
		const id = idAt(index);
		return id != null && String(id) === target.dataset.itemId ? index : -1;
	};
	const onPointerInput = event => {
		const outstanding = pending.current;
		cancel();
		if (!outstanding || !scrollToRef.current) return;
		const card = event.target.closest('[data-index]');
		const index = indexOf(card);
		if (index < 0) return;
		const scroller = findVerticalScrollableAncestor(card);
		if (!scroller || !event.currentTarget.contains(scroller)) return;
		// Sandstone also remembers the unmounted index. Replace it with the
		// pointer's card, then undo index alignment before the next paint.
		const y = scroller.scrollTop;
		scrollToRef.current({index, focus: true, animate: false});
		scrollToRef.current({position: {y}, animate: false});
	};
	const onFocusCapture = ({target}) => {
		const move = pending.current;
		if (!move) return cancel();
		const index = indexOf(target);
		if (index < 0 || Spotlight.getPointerMode()) return cancel();
		const distance = (index - move.from) * move.direction;
		if (!stride.current) {
			// Down can land diagonally on the last card of an incomplete row.
			const ambiguous = move.direction > 0 && index === items.length - 1;
			if (distance > 0 && !ambiguous) stride.current = distance;
			return cancel();
		}
		if (distance < 0 || distance % stride.current !== 0) return cancel();
		if ((index - move.index) * move.direction < 0) return;
		cancel();
		if (index === move.index) lastMove.current = move;
	};
	const onKeyDownCapture = event => {
		const {keyCode, target} = event;
		const move = pending.current;
		if (isSelect(keyCode)) {
			if (move || (event.repeat && blockedKey.current === keyCode)) {
				blockedKey.current = keyCode;
				consume(event);
			} else blockedKey.current = null;
			return;
		}
		const direction = getDirection(keyCode);
		if (!direction || event.repeat || event.defaultPrevented || event.altKey || event.ctrlKey ||
			event.metaKey || event.shiftKey || Spotlight.getPointerMode() || Spotlight.isPaused()) return cancel();
		const from = indexOf(target);
		if (from < 0 || !scrollToRef.current) return cancel();
		const last = lastMove.current;
		const prior = move || last;
		if (prior?.direction === direction && !prior.released) return cancel();
		const advance = move?.direction === direction && stride.current > 0;
		const jump = advance || (last?.index === from && last.direction === direction &&
			event.timeStamp - last.at < BURST_INTERVAL_MS);
		const base = advance ? move.index : from;
		const index = base + direction * stride.current;
		if (idAt(stride.current ? index : from + direction) == null) {
			// A second press at the pending page edge must not release OK on the old card.
			return advance ? consume(event) : cancel();
		}
		cancel();
		pending.current = {
			from, originId: idAt(from), index, id: idAt(index), direction,
			at: event.timeStamp, released: false,
			timer: window.setTimeout(cancel, DESTINATION_TIMEOUT_MS)
		};
		if (jump) {
			consume(event);
			const request = pending.current;
			const focus = () => {
				if (pending.current !== request) return;
				// Keep the previous row in Enact's compact window while the next row recycles.
				const centered = centerJumps && index >= stride.current;
				scrollToRef.current?.({
					index, focus: true, animate: false,
					...(centered && {stickTo: 'center', disallowNegativeOffset: true})
				});
			};
			// A second instant scroll before recycling can leave the viewport empty.
			if (mounted.current && mounted.current.get(index) !== request.id) {
				request.frame = window.requestAnimationFrame(focus);
			} else focus();
		}
	};

	const handlers = {
		onKeyDownCapture,
		onKeyDown: event => {
			// Sandstone stops accepted moves. A bubbling edge press has no pending target.
			if (pending.current && getDirection(event.keyCode)) cancel();
		},
		onFocusCapture,
		onKeyUpCapture: event => {
			const move = pending.current || lastMove.current;
			if (move?.direction === getDirection(event.keyCode)) move.released = true;
			if (event.keyCode === blockedKey.current) {
				blockedKey.current = null;
				consume(event);
			}
		},
		onClickCapture: event => {
			if (pending.current) consume(event);
		},
		onBlurCapture: event => {
			if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) reset();
		},
		onMouseMoveCapture: onPointerInput,
		onPointerMoveCapture: onPointerInput,
		onMouseDownCapture: onPointerInput,
		onPointerDownCapture: onPointerInput,
		onWheelCapture: onPointerInput
	};
	return {registerItem, handlers};
};
