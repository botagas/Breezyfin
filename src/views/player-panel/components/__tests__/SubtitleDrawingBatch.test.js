import {act, fireEvent, render, screen} from '@testing-library/react';
import PlayerSubtitleOverlay from '../PlayerSubtitleOverlay';
import {setRuntimeSuspension} from '../../../../hooks/useRuntimeSuspension';
import {findActiveSubtitleCues, findActiveSubtitleEvents, normalizeSubtitleEvents} from '../../utils/subtitleRenderer';
import {findDrawingBatch, getDrawingDocument, splitDrawingFrame} from '../../utils/subtitleDrawingCanvas';

const originalPath = window.Path2D;
const metrics = {clientWidth: 1280, clientHeight: 720, videoWidth: 1280, videoHeight: 720};
const shape = {
	Format: 'ass', StartPositionTicks: 0, EndPositionTicks: 40000000,
	PlayResX: 640, PlayResY: 360,
	AssStyle: {scaleX: 50, angle: 90, primaryColor: 'rgb(255, 255, 255)'},
	Text: '{\\an5\\move(50,40,250,200)\\fad(1000,0)\\p1}m 0 0 l 20 0 20 20 c'
};
const events = normalizeSubtitleEvents(Array(80).fill(shape));
const fixed = normalizeSubtitleEvents(Array(40).fill({
	...shape, AssStyle: {},
	Text: '{\\an5\\pos(50,40)\\fad(1000,0)\\1c&HFFFFFF&\\fscx30\\t(0,2000,\\fscx90\\frz180)\\p1}m 0 0 l 20 0 20 20 c'
}));
const isolated = (activeSubtitle, source = fixed) => (
	<PlayerSubtitleOverlay activeSubtitle={activeSubtitle} drawingDocument={getDrawingDocument(source)} videoElement={metrics} />
);
const active = time => findActiveSubtitleCues(events, time).cues;
const overlay = (cues, source = events, videoElement = metrics) => (
	<PlayerSubtitleOverlay cues={cues} drawingDocument={getDrawingDocument(source)} videoElement={videoElement} />
);
let ctx;
beforeEach(() => {
	ctx = Object.fromEntries(['setTransform', 'clearRect', 'rotate', 'scale', 'translate', 'fill', 'stroke'].map(k => [k, jest.fn()]));
	window.Path2D = jest.fn();
	jest.spyOn(window.HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
});
afterEach(() => {
	jest.restoreAllMocks();
	window.Path2D = originalPath;
});

it('matches decorated Canvas matrices and fades on isolated frames, including a reverse seek', () => {
	for (const time of [0.2, 1.5, 0.6]) {
		const activeSubtitle = findActiveSubtitleEvents(fixed, time);
		expect(splitDrawingFrame(activeSubtitle)?.drawings).toEqual(activeSubtitle.events);
		const {unmount: removeReference} = render(overlay(findActiveSubtitleCues(fixed, time).cues, fixed));
		const transforms = ctx.setTransform.mock.calls;
		const opacity = ctx.globalAlpha;
		removeReference();
		ctx.setTransform.mockClear();
		const {unmount: removeCandidate} = render(isolated(activeSubtitle));
		expect(ctx.setTransform.mock.calls).toEqual(transforms);
		expect(ctx.globalAlpha).toBe(opacity);
		expect(document.querySelector('canvas').dataset.drawingCount).toBe('40');
		removeCandidate();
		ctx.setTransform.mockClear();
	}
});

it('keeps region lyrics, skips duplicate paints and clears a completed frame once', () => {
	const activeSubtitle = findActiveSubtitleEvents(fixed, 1);
	activeSubtitle.events.push({lines: ['Lyric'], layoutMode: 'ass', format: 'ass'});
	const view = render(isolated(activeSubtitle));
	expect(screen.getByText('Lyric')).toBeTruthy();
	view.rerender(isolated(activeSubtitle));
	expect(ctx.fill).toHaveBeenCalledTimes(40);
	view.rerender(isolated(findActiveSubtitleEvents(fixed, 5)));
	view.rerender(isolated(findActiveSubtitleEvents(fixed, 6)));
	expect(ctx.clearRect).toHaveBeenCalledTimes(2);
});

it('rejects sparse, moving, interleaved or clipped layers before isolation', () => {
	for (const layer of [fixed.slice(0, 31), events, [...fixed, {absolutePosition: {x: 1}}],
		[...fixed, {...fixed[0], clip: {type: 'drawing'}}]]) {
		expect(splitDrawingFrame({events: layer, currentTicks: 1})).toBeNull();
	}
});

it('recovers current SVG transforms on context loss and re-enables Canvas on replacement', () => {
	const view = render(isolated(findActiveSubtitleEvents(fixed, 0.5)));
	fireEvent(document.querySelector('canvas'), new Event('contextlost'));
	expect(document.querySelectorAll('svg')).toHaveLength(40);
	expect(document.querySelector('[style*="rotate(45.000deg)"]')).toBeTruthy();
	view.rerender(isolated(findActiveSubtitleEvents(fixed, 1)));
	expect(document.querySelector('[style*="rotate(90.000deg)"]')).toBeTruthy();
	view.rerender(isolated(findActiveSubtitleEvents(events, 1), events));
	expect(document.querySelector('canvas').dataset.drawingCount).toBe('80');
});

it('presents the worker bitmap and repaints a pending frame locally on worker failure', () => {
	const original = {Worker: window.Worker, OffscreenCanvas: window.OffscreenCanvas};
	const worker = {postMessage: jest.fn(), terminate: jest.fn()};
	window.Worker = jest.fn(() => worker);
	window.OffscreenCanvas = class { transferToImageBitmap () {} };
	ctx.drawImage = jest.fn();
	jest.useFakeTimers();
	try {
		const view = render(isolated(findActiveSubtitleEvents(fixed, 0)));
		const canvas = document.querySelector('canvas');
		expect(canvas.dataset.drawingBackend).toBe('main');
		act(() => {
			worker.onmessage({data: {type: 'ready'}});
			jest.advanceTimersByTime(8);
			worker.onmessage({data: {type: 'ready'}});
		});
		view.rerender(isolated(findActiveSubtitleEvents(fixed, 0.25)));
		const bitmap = {width: 1280, height: 720, close: jest.fn()};
		const {id} = worker.postMessage.mock.calls.at(-1)[0];
		act(() => worker.onmessage({data: {type: 'frame', id, bitmap}}));
		expect(ctx.drawImage).toHaveBeenCalledWith(bitmap, 0, 0);
		expect(canvas.dataset.drawingBackend).toBe('worker');
		view.rerender(isolated(findActiveSubtitleEvents(fixed, 0.75)));
		act(() => worker.onerror({preventDefault: jest.fn()}));
		expect(canvas.dataset.drawingBackend).toBe('main');
		expect(ctx.globalAlpha).toBeCloseTo(0.75);
		expect(ctx.fill).toHaveBeenCalledTimes(80);
		view.unmount();
		expect(worker.terminate).toHaveBeenCalledTimes(1);
	} finally {
		Object.assign(window, original);
		jest.useRealTimers();
	}
});

describe('frame timeout recovery', () => {
	const original = {Worker: window.Worker, OffscreenCanvas: window.OffscreenCanvas};
	const report = jest.fn();
	const workers = [];
	const tick = ms => act(() => { jest.advanceTimersByTime(ms); });
	const ready = worker => {
		worker.onmessage({data: {type: 'ready'}});
		tick(8);
		worker.onmessage({data: {type: 'ready'}});
	};
	const scene = (time, enabled = true) => (
		<PlayerSubtitleOverlay activeSubtitle={findActiveSubtitleEvents(fixed, time)}
			drawingDocument={getDrawingDocument(fixed)} videoElement={metrics}
			diagnosticsEnabled={enabled} appendPlaybackDiagnostic={report} />
	);
	beforeEach(() => {
		jest.useFakeTimers();
		workers.length = 0;
		report.mockClear();
		window.Worker = jest.fn(() => {
			const worker = {postMessage: jest.fn(), terminate: jest.fn()};
			workers.push(worker);
			return worker;
		});
		window.OffscreenCanvas = class { transferToImageBitmap () {} };
		ctx.drawImage = jest.fn();
	});
	afterEach(() => {
		act(() => { setRuntimeSuspension('test', false); });
		Object.assign(window, original);
		jest.useRealTimers();
	});

	it('repaints locally, waits for uninterrupted idle, then permits only one replacement', () => {
		const view = render(scene(0));
		ready(workers[0]);
		view.rerender(scene(0.25));
		ctx.fill.mockClear();
		tick(600);
		expect(workers[0].terminate).toHaveBeenCalledTimes(1);
		expect(ctx.fill).toHaveBeenCalledTimes(40);
		expect(report).toHaveBeenCalledWith(expect.objectContaining({reason: 'frame-timeout', stage: 'fallback'}));
		tick(1500);
		view.rerender(scene(5));
		tick(490);
		view.rerender(scene(1));
		tick(500);
		expect(workers).toHaveLength(1);
		view.rerender(scene(5));
		tick(500);
		expect(workers).toHaveLength(2);
		ready(workers[1]);
		expect(report).toHaveBeenCalledWith(expect.objectContaining({stage: 'ready', message: expect.stringContaining('retry:')}));
		view.rerender(scene(1.25));
		const bitmap = {width: 1280, height: 720, close: jest.fn()};
		workers[1].onmessage({data: {type: 'frame', id: 1, bitmap}});
		expect(ctx.drawImage).toHaveBeenCalledWith(bitmap, 0, 0);
		view.rerender(scene(1.5));
		tick(601);
		expect(workers[1].terminate).toHaveBeenCalledTimes(1);
		view.rerender(scene(5));
		tick(5000);
		expect(workers).toHaveLength(2);
	});

	it('cancels the idle retry on suspension and unmount and stays silent with diagnostics off', () => {
		const view = render(scene(0, false));
		ready(workers[0]);
		view.rerender(scene(1, false));
		tick(601);
		view.rerender(scene(5, false));
		act(() => { setRuntimeSuspension('test', true); });
		tick(900);
		act(() => { setRuntimeSuspension('test', false); });
		tick(450);
		view.unmount();
		tick(900);
		expect(workers).toHaveLength(1);
		expect(report).not.toHaveBeenCalled();
	});

	it('does not retry a worker error', () => {
		const view = render(scene(0));
		act(() => workers[0].onerror({preventDefault: jest.fn()}));
		view.rerender(scene(5));
		tick(4000);
		expect(workers).toHaveLength(1);
		expect(report).toHaveBeenCalledWith(expect.objectContaining({reason: 'worker-error'}));
	});

	it('cancels the old retry and gives a replacement document its own budget', () => {
		const view = render(scene(0));
		ready(workers[0]);
		view.rerender(scene(1));
		tick(601);
		view.rerender(scene(5));
		const replacement = fixed.map(event => ({...event, cueId: 'replacement:' + event.cueId}));
		const next = time => isolated(findActiveSubtitleEvents(replacement, time), replacement);
		view.rerender(next(5));
		tick(700);
		expect(workers).toHaveLength(2);
		ready(workers[1]);
		view.rerender(next(1));
		tick(601);
		view.rerender(next(5));
		tick(500);
		expect(workers).toHaveLength(3);
		view.unmount();
	});
});

it('paints all particles with cached paths, respects fades, motion and rotation, and clears idle frames once', () => {
	const view = render(overlay(active(0.5)));
	expect(ctx.fill).toHaveBeenCalledTimes(80);
	expect(window.Path2D).toHaveBeenCalledTimes(1);
	expect(ctx.globalAlpha).toBeCloseTo(0.5);
	const matrix = ctx.setTransform.mock.calls.at(-1);
	[0, 2, -1, 0, 160, 100].forEach((value, i) => expect(matrix[i]).toBeCloseTo(value));
	expect(ctx.rotate).not.toHaveBeenCalled();
	expect(ctx.scale).not.toHaveBeenCalled();
	expect(ctx.translate).not.toHaveBeenCalled();
	view.rerender(overlay(active(2)));
	expect(ctx.setTransform.mock.calls.at(-1).slice(4)).toEqual([310, 220]);
	expect(ctx.globalAlpha).toBe(1);
	view.rerender(overlay([]));
	view.rerender(overlay([]));
	expect(ctx.clearRect).toHaveBeenCalledTimes(3);
	view.rerender(overlay(active(0.5)));
	expect(window.Path2D).toHaveBeenCalledTimes(1);
	expect(ctx.fill).toHaveBeenCalledTimes(240);
});

it('skips unchanged batches on control and diagnostics renders but repaints on resize and time changes', () => {
	const cues = active(1);
	const video = {...metrics};
	const view = render(overlay(cues, events, video));
	view.rerender(<PlayerSubtitleOverlay cues={cues} videoElement={video}
		drawingDocument={getDrawingDocument(events)} controlsVisible diagnosticsEnabled />);
	view.rerender(overlay(cues, events, video));
	expect(ctx.clearRect).toHaveBeenCalledTimes(1);
	expect(ctx.fill).toHaveBeenCalledTimes(80);
	video.clientWidth = 640;
	view.rerender(overlay(cues, events, video));
	expect(ctx.clearRect).toHaveBeenCalledTimes(2);
	view.rerender(overlay(active(2), events, video));
	expect(ctx.clearRect).toHaveBeenCalledTimes(3);
	expect(ctx.fill).toHaveBeenCalledTimes(240);
});

it('changes coordinate planes within a batch when the authored resolution changes', () => {
	const cues = active(2);
	cues[1] = {...cues[1], scriptGeometry: {playResX: 1280, playResY: 720}};
	render(overlay(cues));
	expect(ctx.setTransform.mock.calls.slice(1, 4).map(call => call.slice(4))).toEqual([
		[310, 220], [155, 110], [310, 220]
	]);
});

it('rotates a baseline offset before anisotropic scaling and retains the center anchor', () => {
	const cues = active(2).map(cue => ({
		...cue, drawingMotion: {scaleX: 0.5, scaleY: 2, angle: -Math.PI / 4},
		drawing: {...cue.drawing, paths: [{...cue.drawing.paths[0], baselineOffset: 3}]}
	}));
	render(overlay(cues));
	const [a, b, c, d, x, y] = ctx.setTransform.mock.calls.at(-1);
	expect(a * 10 + c * 7 + x).toBeCloseTo(300);
	expect(b * 10 + d * 7 + y).toBeCloseTo(240);
	expect(a).toBeCloseTo(Math.SQRT1_2);
	expect(b).toBeCloseTo(-4 * Math.SQRT1_2);
	expect(c).toBeCloseTo(Math.SQRT1_2);
	expect(d).toBeCloseTo(4 * Math.SQRT1_2);
});

it('reuses consecutive paint state only within the current frame', () => {
	const alpha = jest.fn();
	const color = jest.fn();
	Object.defineProperties(ctx, {globalAlpha: {set: alpha}, fillStyle: {set: color}});
	const cues = active(2);
	const alternate = {...cues[1], opacity: 0.25, drawing: {
		...cues[1].drawing, paths: [{...cues[1].drawing.paths[0], fill: 'red'}]
	}};
	cues[1] = alternate;
	const view = render(overlay(cues));
	expect(alpha.mock.calls.flat()).toEqual([1, 0.25, 1]);
	expect(color.mock.calls).toHaveLength(3);
	expect(color.mock.calls[1]).toEqual(['red']);
	view.rerender(overlay(active(2)));
	expect(alpha).toHaveBeenCalledTimes(4);
	expect(color).toHaveBeenCalledTimes(4);
	expect(ctx.fill).toHaveBeenCalledTimes(160);
});

it('caps the buffer, follows letterboxing, and releases the surface on replacement and unmount', () => {
	const view = render(overlay(active(1), events, {...metrics, clientWidth: 4096, clientHeight: 2304}));
	const canvas = document.querySelector('canvas');
	expect([canvas.width, canvas.height]).toEqual([1920, 1080]);
	view.rerender(overlay(active(1), events, {...metrics, clientWidth: 640}));
	expect([canvas.width, canvas.height]).toEqual([640, 360]);
	const replacement = normalizeSubtitleEvents(Array(80).fill(shape));
	view.rerender(overlay(findActiveSubtitleCues(replacement, 1).cues, replacement));
	expect(canvas.width).toBe(0);
	expect(window.Path2D).toHaveBeenCalledTimes(2);
	const second = document.querySelector('canvas');
	view.unmount();
	expect(second.width).toBe(0);
});

it('keeps positioned text on both sides of the batch and leaves unsupported drawings on SVG', () => {
	const [cue] = active(1);
	const label = text => ({...cue, cueId: text, drawing: null, lines: [text]});
	const unsupported = [
		{origin: {xPercent: 10, yPercent: 10}},
		{sourceStyle: {transform: 'rotateX(10deg)'}},
		{lines: ['Mixed']},
		{clip: {leftPercent: 0, rightPercent: 70, topPercent: 0, bottomPercent: 30}}
	].map((props, i) => ({...cue, cueId: 'other' + i, ...props}));
	render(overlay([label('Before'), ...active(1), label('After'), ...unsupported]));
	const canvas = document.querySelector('canvas');
	expect(screen.getByText('Before').compareDocumentPosition(canvas) & window.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	expect(screen.getByText('After').compareDocumentPosition(canvas) & window.Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
	expect(document.querySelectorAll('svg')).toHaveLength(4);
	expect(ctx.fill).toHaveBeenCalledTimes(80);
});

it.each(['missing', 'error', 'lost'])('restores every SVG on a %s context', failure => {
	if (failure === 'missing') window.HTMLCanvasElement.prototype.getContext.mockReturnValue(null);
	if (failure === 'error') ctx.fill.mockImplementationOnce(() => { throw new Error('paint'); });
	const view = render(overlay(active(1)));
	if (failure === 'lost') fireEvent(document.querySelector('canvas'), new Event('contextlost'));
	view.rerender(overlay(active(2)));
	expect(document.querySelector('canvas')).toBeNull();
	expect(document.querySelectorAll('svg')).toHaveLength(80);
});

it('avoids sparse batches and unsupported runtimes', () => {
	expect(findDrawingBatch(active(1).slice(0, 4))).toBeNull();
	expect(getDrawingDocument(events.slice(0, 4))).toBeNull();
	window.Path2D = undefined;
	expect(getDrawingDocument(events)).toBeNull();
});

it('keeps translucent outlined shapes on SVG and paints opaque outlines in order', () => {
	const outlined = active(1).map(cue => ({
		...cue,
		drawing: {...cue.drawing, paths: [{...cue.drawing.paths[0], stroke: 'rgb(0, 0, 0)', strokeWidth: 2}]}
	}));
	const view = render(overlay(outlined));
	expect(ctx.stroke).toHaveBeenCalledTimes(80);
	expect(ctx.fill.mock.invocationCallOrder[0]).toBeLessThan(ctx.stroke.mock.invocationCallOrder[0]);
	view.rerender(overlay(outlined.map(cue => ({...cue, opacity: 0.4}))));
	expect(document.querySelectorAll('svg')).toHaveLength(80);
	expect(ctx.stroke).toHaveBeenCalledTimes(80);
});
