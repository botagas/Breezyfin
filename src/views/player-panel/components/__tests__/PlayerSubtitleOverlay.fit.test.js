import {act, render, screen} from '@testing-library/react';
import PlayerSubtitleOverlay from '../PlayerSubtitleOverlay';

const metrics = {clientHeight: 1080, clientWidth: 1920, videoHeight: 1080, videoWidth: 1920};
const cue = {
	layoutMode: 'managed', lines: ['Large caption'], startTicks: 0, endTicks: 100000000,
	placement: 'bottom', horizontalAlign: 'center',
	runLines: [[{text: 'Large caption', style: {fontSize: '80px'}}, {text: ' small', style: {fontSize: '40px'}}]]
};
const rect = (left, top, width, height) => ({left, top, width, height, right: left + width, bottom: top + height});

describe('managed subtitle visual fitting', () => {
	let frames;
	let nextId;
	let observer;
	let resolveFonts;
	let previousFonts;
	let previousObserver;
	let fontEvents;
	const flush = () => act(() => {
		const pending = [...frames.values()];
		frames.clear();
		pending.forEach(callback => callback());
	});
	beforeEach(() => {
		frames = new Map(); nextId = 0;
		jest.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {frames.set(++nextId, callback); return nextId;});
		jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => frames.delete(id));
		jest.spyOn(window.Element.prototype, 'getBoundingClientRect').mockImplementation(function () {
			return this.hasAttribute('data-subtitle-stage') ? rect(0, 0, 1920, 1080) : rect(-40, -100, 2000, 1200);
		});
		previousFonts = Object.getOwnPropertyDescriptor(document, 'fonts');
		fontEvents = {};
		Object.defineProperty(document, 'fonts', {configurable: true, value: {
			ready: new Promise(resolve => {resolveFonts = resolve;}),
			addEventListener: (name, callback) => {fontEvents[name] = callback;},
			removeEventListener: (name, callback) => {if (fontEvents[name] === callback) delete fontEvents[name];}
		}});
		previousObserver = window.ResizeObserver;
		window.ResizeObserver = jest.fn(callback => {
			observer = {callback, observe: jest.fn(), disconnect: jest.fn()}; return observer;
		});
	});
	afterEach(() => {
		jest.restoreAllMocks();
		window.ResizeObserver = previousObserver;
		if (previousFonts) Object.defineProperty(document, 'fonts', previousFonts);
		else delete document.fonts;
	});
	it('scales explicit run sizes together, around the bottom-center anchor', () => {
		render(<PlayerSubtitleOverlay cues={[cue]} videoElement={metrics} diagnosticsEnabled />);
		flush();
		const run = screen.getByText('Large caption');
		const box = run.closest('.subtitleText');
		expect(run.style.fontSize).toBe('80px');
		expect(screen.getByText('small').style.fontSize).toBe('40px');
		expect(box.style.transform).toContain('scale(0.864000)');
		expect(box.style.transformOrigin).toBe('50% 100%');
		expect(box.dataset.assFitScale).toBe('0.864');
		expect(frames.size).toBe(0);
	});
	it.each([['left', 'top', '0% 0%'], ['right', 'middle', '100% 50%']])('preserves the %s/%s anchor', (horizontalAlign, placement, origin) => {
		render(<PlayerSubtitleOverlay cues={[{...cue, horizontalAlign, placement}]} videoElement={metrics} />);
		flush();
		expect(screen.getByText('Large caption').closest('.subtitleText').style.transformOrigin).toBe(origin);
	});
	it('remeasures for resize and font completion without accumulating scale', async () => {
		render(<PlayerSubtitleOverlay cues={[cue]} videoElement={metrics} diagnosticsEnabled />);
		flush();
		const first = screen.getByText('Large caption').closest('.subtitleText').style.transform;
		act(() => window.dispatchEvent(new Event('resize'))); flush();
		expect(screen.getByText('Large caption').closest('.subtitleText').style.transform).toBe(first);
		await act(async () => resolveFonts()); flush();
		act(() => observer.callback()); flush();
		expect(screen.getByText('Large caption').closest('.subtitleText').style.transform).toBe(first);
		expect(frames.size).toBe(0);
	});
	it('cancels pending measurements and font callbacks on unmount', async () => {
		const view = render(<PlayerSubtitleOverlay cues={[cue]} videoElement={metrics} />);
		const activeObserver = observer;
		view.unmount();
		expect(frames.size).toBe(0);
		expect(activeObserver.disconnect).toHaveBeenCalled();
		await act(async () => resolveFonts());
		expect(frames.size).toBe(0);
		expect(fontEvents.loadingdone).toBeUndefined();
	});
	it('cancels the old cue when replacing the source or suppressing output', () => {
		const view = render(<PlayerSubtitleOverlay cues={[cue]} videoElement={metrics} diagnosticsEnabled />);
		const oldObserver = observer;
		view.rerender(<PlayerSubtitleOverlay cues={[{...cue, startTicks: 10, runLines: [[{text: 'Replacement', style: {}}]]}]} videoElement={metrics} diagnosticsEnabled />);
		expect(oldObserver.disconnect).toHaveBeenCalled();
		flush();
		expect(screen.queryByText('Large caption')).toBeNull();
		expect(screen.getByText('Replacement').closest('[data-ass-fit-scale]')).toBeTruthy();
		view.rerender(<PlayerSubtitleOverlay cues={[cue]} videoElement={metrics} visible={false} />);
		expect(frames.size).toBe(0);
	});
	it('does not fit authored margin cues', () => {
		render(<PlayerSubtitleOverlay cues={[{...cue, layoutMode: 'ass'}]} videoElement={metrics} diagnosticsEnabled />);
		expect(frames.size).toBe(0);
		expect(screen.getByText('Large caption').closest('[data-ass-fit-reason]').dataset.assFitReason).toBe('authored-margins');
	});
	it('updates diagnostic attributes when diagnostics is toggled without a cue change', () => {
		const view = render(<PlayerSubtitleOverlay cues={[cue]} videoElement={metrics} diagnosticsEnabled />);
		flush();
		const box = screen.getByText('Large caption').closest('.subtitleText');
		expect(box.hasAttribute('data-ass-fit-scale')).toBe(true);
		view.rerender(<PlayerSubtitleOverlay cues={[cue]} videoElement={metrics} diagnosticsEnabled={false} />);
		flush();
		expect(box.hasAttribute('data-ass-fit-scale')).toBe(false);
	});
});
