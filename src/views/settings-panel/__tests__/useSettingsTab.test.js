import {act, renderHook} from '@testing-library/react';
import {useSettingsTab} from '../hooks/useSettingsTab';

describe('Settings section scheduling', () => {
	beforeEach(() => jest.useFakeTimers());
	afterEach(() => jest.useRealTimers());

	it.each(['playback', 'diagnostics', 'subtitles'])('shows %s controls before mounting the second section', key => {
		const {result} = renderHook(() => useSettingsTab(true));
		expect(result.current.firstSectionOnly).toBe(false);
		act(() => result.current.selectTab(key));
		expect(result.current.activeTabKey).toBe(key);
		act(() => jest.advanceTimersByTime(17));
		expect(result.current.firstSectionOnly).toBe(true);
		act(() => jest.advanceTimersByTime(20));
		expect(result.current.firstSectionOnly).toBe(false);
	});

	it('waits for visibility or approaching focus and ignores stale observer callbacks', () => {
		const original = window.IntersectionObserver;
		const observers = [];
		window.IntersectionObserver = jest.fn(callback => {
			const observer = {callback, observe: jest.fn(), disconnect: jest.fn()};
			observers.push(observer);
			return observer;
		});
		try {
			const {result, unmount} = renderHook(() => useSettingsTab(true));
			const content = document.createElement('div');
			const rows = [0, 1, 2].map(() => {
				const row = content.appendChild(document.createElement('button'));
				row.dataset.settingsRow = '';
				return row;
			});
			result.current.contentRef.current = content;
			act(() => result.current.selectTab('diagnostics'));
			expect(observers[0].observe).toHaveBeenCalledWith(rows[2]);
			act(() => observers[0].callback([{isIntersecting: false}]));
			act(() => jest.advanceTimersByTime(500));
			expect(result.current.firstSectionOnly).toBe(true);
			act(() => result.current.selectTab('subtitles'));
			expect(observers[0].disconnect).toHaveBeenCalled();
			act(() => observers[0].callback([{isIntersecting: true}]));
			expect(result.current.firstSectionOnly).toBe(true);
			act(() => rows[1].dispatchEvent(new Event('focusin', {bubbles: true})));
			expect(result.current.firstSectionOnly).toBe(false);
			act(() => result.current.selectTab('playback'));
			act(() => observers[2].callback([{isIntersecting: true}]));
			expect(result.current.firstSectionOnly).toBe(false);
			unmount();
			expect(observers[2].disconnect).toHaveBeenCalled();
		} finally {
			window.IntersectionObserver = original;
		}
	});

	it('cancels obsolete frames on replacement, suspension and unmount', () => {
		const {result, rerender, unmount} = renderHook(active => useSettingsTab(active), {initialProps: true});
		act(() => result.current.selectTab('diagnostics'));
		act(() => jest.advanceTimersByTime(17));
		act(() => result.current.selectTab('playback'));
		act(() => jest.advanceTimersByTime(16));
		expect(result.current.firstSectionOnly).toBe(true);
		rerender(false);
		act(() => jest.advanceTimersByTime(100));
		expect(result.current.firstSectionOnly).toBe(true);
		rerender(true);
		act(() => result.current.selectTab('info'));
		act(() => result.current.selectTab('invalid'));
		expect(result.current).toMatchObject({activeTabKey: 'info', firstSectionOnly: false});
		act(() => result.current.selectTab('subtitles'));
		unmount();
		expect(jest.getTimerCount()).toBe(0);
	});
});
