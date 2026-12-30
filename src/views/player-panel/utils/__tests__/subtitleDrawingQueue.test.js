import {normalizeSubtitleEvents} from '../subtitleRenderer';
import {getDrawingMotion} from '../subtitleDrawingMotion';
import {getCueOpacityAtTicks} from '../subtitleRendererAss';
import {packDrawingChunk, unpackDrawingChunk} from '../subtitleDrawingTransfer';
import {startDrawingQueue} from '../subtitleDrawingQueue';

const events = normalizeSubtitleEvents(Array(80).fill({
	Format: 'ass', StartPositionTicks: 0, EndPositionTicks: 20000000, PlayResX: 640, PlayResY: 360,
	Text: '{\\an5\\pos(50,40)\\fad(200,100)\\1c&HFFFFFF&\\fscx30\\fscy40' +
		'\\t(0,800,2,\\fscx75\\fscy60\\blur2)\\t(400,1300,\\fscx20\\frz90)\\p1}m 0 0 l 12 0 12 12 c'
}));

it('round trips numeric operations, fades and geometry without transferring full styles', () => {
	const packed = packDrawingChunk(events);
	expect(packed.motion).toBeInstanceOf(Float64Array);
	expect(packed.items[0].transforms).toBeUndefined();
	const decoded = unpackDrawingChunk(packed);
	for (const i of [0, 79]) {
		expect(decoded[i].drawing).toEqual(events[i].drawing);
		for (const time of [0, 0.1, 0.65, 1.94, 0.4]) {
			const ticks = time * 1e7;
			expect(getDrawingMotion(decoded[i], ticks)).toEqual(getDrawingMotion(events[i], ticks));
			expect(getCueOpacityAtTicks(decoded[i], ticks)).toEqual(getCueOpacityAtTicks(events[i], ticks));
		}
	}
});

const setup = report => {
	const worker = {postMessage: jest.fn(), terminate: jest.fn()};
	const present = jest.fn();
	const recover = jest.fn();
	const queue = startDrawingQueue(events, () => worker, present, recover, report);
	const ready = () => {
		worker.onmessage({data: {type: 'ready'}});
		jest.advanceTimersByTime(8);
	};
	const draw = currentTicks => queue.draw({drawings: events, currentTicks}, {width: 640, height: 360});
	const reply = timing => {
		const bitmap = {close: jest.fn()};
		worker.onmessage({data: {type: 'frame', id: worker.postMessage.mock.calls.at(-1)[0].id, bitmap, timing}});
		expect(bitmap.close).toHaveBeenCalledTimes(1);
		return bitmap;
	};
	return {queue, worker, ready, draw, reply, recover, present};
};

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

it('paints locally during initialization, then limits work to one active and one pending sample', () => {
	const {queue, worker, ready, draw, reply, present} = setup();
	queue.setStage({width: 640, height: 360, style: {}});
	ready();
	expect(draw(0)).toBe(false);
	ready();
	ready();
	expect(worker.postMessage.mock.calls.map(([message]) => message.items.length)).toEqual([64, 16]);
	expect(worker.postMessage.mock.calls.map(([message]) => message.stage)).toEqual([{width: 640, height: 360}, undefined]);
	expect(draw(1)).toBe(true);
	expect(worker.postMessage.mock.calls.at(-1)[0].measure).toBeFalsy();
	draw(2);
	draw(3);
	expect(worker.postMessage).toHaveBeenCalledTimes(3);
	const first = reply();
	expect(present).toHaveBeenCalledWith(first);
	expect(worker.postMessage.mock.calls.at(-1)[0].currentTicks).toBe(3);
	const bitmap = reply();
	expect(present).toHaveBeenCalledWith(bitmap);
	expect(present).toHaveBeenCalledTimes(2);
	queue.dispose();
});

it('warms a bounded surface and shared path once without presenting a document chunk', () => {
	const {OffscreenCanvas, Path2D, onmessage, postMessage} = globalThis;
	const ctx = {setTransform: jest.fn(), clearRect: jest.fn(), fill: jest.fn()};
	const close = jest.fn();
	const canvas = {getContext: () => ctx, transferToImageBitmap: jest.fn(() => ({close}))};
	try {
		globalThis.OffscreenCanvas = jest.fn(() => canvas);
		globalThis.Path2D = jest.fn();
		globalThis.postMessage = jest.fn();
		jest.isolateModules(() => require('../subtitleDrawing.worker'));
		const stage = {width: 3840, height: 2160};
		const append = {type: 'append', stage, pixelRatio: 2, measure: true, ...packDrawingChunk(events.slice(0, 2))};
		globalThis.onmessage({data: append});
		expect(globalThis.postMessage).toHaveBeenLastCalledWith({type: 'ready', warmupMs: expect.any(Number)});
		globalThis.onmessage({data: append});
		expect(canvas.width).toBe(1920);
		expect(canvas.height).toBe(1080);
		expect(ctx.fill).toHaveBeenCalledTimes(1);
		expect(canvas.transferToImageBitmap).toHaveBeenCalledTimes(1);
		expect(close).toHaveBeenCalledTimes(1);
		expect(globalThis.postMessage.mock.calls.every(([message]) => message.type === 'ready')).toBe(true);
		globalThis.onmessage({data: {type: 'frame', id: 1, indices: [0, 3], currentTicks: 1, stage, pixelRatio: 2, measure: true}});
		expect(globalThis.Path2D).toHaveBeenCalledTimes(1);
		expect(ctx.fill).toHaveBeenCalledTimes(3);
		expect(canvas.transferToImageBitmap).toHaveBeenCalledTimes(2);
		expect(close).toHaveBeenCalledTimes(1);
		expect(globalThis.postMessage.mock.calls.at(-1)[0].timing).toEqual({drawMs: expect.any(Number), transferMs: expect.any(Number)});
	} finally {
		Object.assign(globalThis, {OffscreenCanvas, Path2D, onmessage, postMessage});
	}
});

it('aggregates timing and presentation counts without logging individual frames', () => {
	const report = jest.fn();
	const {queue, worker, ready, draw, reply} = setup(report);
	queue.setStage({width: 640, height: 360});
	ready();
	expect(worker.postMessage.mock.calls[0][0].measure).toBe(true);
	worker.onmessage({data: {type: 'ready', warmupMs: 120}});
	jest.advanceTimersByTime(8);
	ready();
	expect(report.mock.calls[0][0].message).toContain('warmupTransferMs=120');
	draw(1);
	expect(worker.postMessage.mock.calls.at(-1)[0].measure).toBe(true);
	jest.advanceTimersByTime(70);
	reply({drawMs: 18, transferMs: 31});
	draw(2);
	expect(worker.postMessage.mock.calls.at(-1)[0].measure).toBe(false);
	queue.draw(null);
	expect(report).toHaveBeenCalledTimes(1);
	reply();
	queue.draw(null);
	expect(report).toHaveBeenCalledTimes(2);
	expect(report.mock.calls[1][0].message).toContain('requested=2 presented=1 discarded=1 firstDrawMs=18 firstTransferMs=31 firstRoundTripMs=70');
	queue.dispose();
});

it.each([
	['older than 250 ms', 2500001],
	['reverse', -1],
	['resize', 100, 800],
	['replacement', 100, 640, events.slice(1)],
	['expired', 20000000, 640, events, 19999999]
])('rejects a superseded frame on %s and accepts the latest sample', (_, currentTicks, width = 640, drawings = events, start = 0) => {
	const {queue, ready, draw, reply, present} = setup();
	ready();
	ready();
	ready();
	draw(start);
	queue.draw({drawings, currentTicks}, {width, height: 360});
	reply();
	expect(present).not.toHaveBeenCalled();
	reply();
	expect(present).toHaveBeenCalledTimes(1);
	queue.dispose();
});

it('keeps the active watchdog and closes duplicate replies during a continuous burst', () => {
	const {queue, ready, draw, worker, reply, present, recover} = setup();
	ready();
	ready();
	ready();
	draw(0);
	const {id} = worker.postMessage.mock.calls.at(-1)[0];
	draw(2500000);
	reply();
	const bitmap = {close: jest.fn()};
	worker.onmessage({data: {type: 'frame', id, bitmap}});
	expect(bitmap.close).toHaveBeenCalledTimes(1);
	expect(present).toHaveBeenCalledTimes(1);
	jest.advanceTimersByTime(601);
	expect(recover).toHaveBeenCalledTimes(1);
	expect(recover).toHaveBeenCalledWith('frame-timeout');
	queue.dispose();
});

it('discards late results after seeking, clearing, or unmounting', () => {
	const {queue, ready, draw, reply, present} = setup();
	ready();
	ready();
	ready();
	draw(1);
	queue.invalidate();
	reply();
	draw(2);
	expect(queue.draw(null)).toBe(false);
	reply();
	draw(3);
	queue.dispose();
	reply();
	expect(present).not.toHaveBeenCalled();
	expect(jest.getTimerCount()).toBe(0);
});

it.each(['presentation', 'dispatch'])('reports %s failures without inflating presentations', reason => {
	const report = jest.fn();
	const {worker, ready, draw, present, reply, recover} = setup(report);
	ready();
	ready();
	ready();
	draw(1);
	draw(2);
	const target = reason === 'presentation' ? present : worker.postMessage;
	target.mockImplementationOnce(() => { throw Error(reason); });
	reply();
	expect(recover).toHaveBeenCalledWith(reason);
	expect(report.mock.calls.at(-1)[0].message).toContain(reason === 'presentation' ? 'presented=0' : 'presented=1');
});

it.each(['timeout', 'clone', 'context', 'startup'])('recovers once from %s failure', failure => {
	const {worker, ready, draw, recover, present, reply} = setup();
	if (failure !== 'startup') {
		ready();
		ready();
		ready();
		if (failure === 'clone') worker.postMessage.mockImplementation(() => { throw Error('clone'); });
		draw(1);
		if (failure === 'context') {
			present.mockImplementation(() => { throw Error('context'); });
			reply();
		}
	}
	jest.advanceTimersByTime(3100);
	expect(worker.terminate).toHaveBeenCalledTimes(1);
	expect(recover).toHaveBeenCalledTimes(1);
	expect(draw(2)).toBe(false);
});
