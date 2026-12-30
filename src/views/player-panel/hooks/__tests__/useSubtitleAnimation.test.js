import {act, renderHook} from '@testing-library/react';
import {findActiveSubtitleCues, findActiveSubtitleEvents, normalizeSubtitleText} from '../../utils/subtitleRenderer';
import useSubtitleAnimation from '../useSubtitleAnimation';

const setup = (text = '{\\move(0,0,500,0)}Test', rate = 1) => {
	const events = normalizeSubtitleText(`[Script Info]
PlayResX: 640
PlayResY: 360
[Events]
Format: Layer, Start, End, Style, Text
Dialogue: 0,0:00:00.00,0:00:05.00,Default,${text}`, 'ass');
	const video = Object.assign(new EventTarget(), {currentTime: 0, playbackRate: rate, readyState: 4});
	const offset = {current: 1};
	const at = time => findActiveSubtitleCues(events, time).cues;
	const view = renderHook(({active, animation}) => useSubtitleAnimation(active, animation, video, offset)?.cues,
		{initialProps: {active: null, animation: {events, currentTime: 1, subtitleKey: 'a'}}});
	const tick = (time, key = 'a') => {
		video.currentTime = time;
		act(() => video.dispatchEvent(new Event('timeupdate')));
		const currentTime = time + offset.current;
		view.rerender({active: findActiveSubtitleEvents(events, currentTime), animation: {events, currentTime, subtitleKey: key}});
		return view.result.current;
	};
	tick(0);
	const native = tick(0.2 * rate);
	return {...view, native, video, tick, at, offset};
};

const advance = ms => act(() => { jest.advanceTimersByTime(ms); });
beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

it.each([0.5, 1, 2])('samples once at rate %s with the stream offset, then waits for native progress', rate => {
	const {result, native, at, tick} = setup(undefined, rate);
	advance(99);
	expect(result.current).toBe(native);
	advance(1);
	expect(result.current).not.toBe(native);
	expect(result.current[0].absolutePosition.x).toBeCloseTo(at(1 + rate * 0.3)[0].absolutePosition.x, 4);
	const frame = result.current;
	advance(500);
	expect(result.current).toBe(frame);
	const next = tick(0.4 * rate);
	expect(result.current).toBe(next);
});

it.each(['pause', 'waiting', 'seeking', 'ended', 'emptied', 'ratechange', 'error'])('cancels on %s', type => {
	const {video, native, result} = setup();
	act(() => video.dispatchEvent(new Event(type)));
	advance(150);
	expect(result.current).toBe(native);
	expect(jest.getTimerCount()).toBe(0);
});

it.each(['Plain', '{\\fad(100,100)}Middle', '{\\move(0,0,500,0,0,400)}Finished'])('does not schedule static %s', text => {
	setup(text);
	expect(jest.getTimerCount()).toBe(0);
});

it.each(['{\\fad(2000,0)}Fade', '{\\t(0,3000,\\fscx200)}Scale', '{\\kf300}Sweep'])('samples %s', text => {
	const {result, native} = setup(text);
	advance(100);
	expect(result.current).not.toBe(native);
});

it('skips a late callback instead of painting next to a native tick', () => {
	const {result, native} = setup();
	const now = jest.spyOn(performance, 'now').mockReturnValue(170);
	advance(100);
	now.mockRestore();
	expect(result.current).toBe(native);
});

it('drops superseded samples on faster clocks, reverse seeks, replacement and suspension', () => {
	const {tick, rerender, result} = setup();
	for (const time of [0.25, 0.1]) {
		const native = tick(time);
		expect(jest.getTimerCount()).toBe(0);
		expect(result.current).toBe(native);
	}
	tick(0.3, 'b');
	expect(jest.getTimerCount()).toBe(0);
	tick(0.5, 'b');
	tick(0.7, 'b');
	expect(jest.getTimerCount()).toBe(1);
	rerender({active: null, animation: null});
	expect(jest.getTimerCount()).toBe(0);
});

it('rejects stale seek offsets and clears a pending sample on unmount', () => {
	const {offset, result, native, tick, unmount} = setup();
	offset.current = 2;
	advance(100);
	expect(result.current).toBe(native);
	tick(0.4);
	expect(jest.getTimerCount()).toBe(1);
	unmount();
	expect(jest.getTimerCount()).toBe(0);
});
