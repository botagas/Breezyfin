import {paintDrawingBatch, prepareDrawingPaths} from './subtitleDrawingCanvas';
import {unpackDrawingChunk} from './subtitleDrawingTransfer';

const events = [];
const paths = new Map();
const canvas = new globalThis.OffscreenCanvas(1, 1);
const context = canvas.getContext('2d');
if (!context || typeof globalThis.Path2D !== 'function') throw new Error('Drawing worker unavailable');

globalThis.onmessage = ({data}) => {
	if (data.type === 'append') {
		const chunk = unpackDrawingChunk(data);
		prepareDrawingPaths(paths, chunk);
		let warmupMs;
		if (!events.length && data.stage && chunk.length) {
			// The first bitmap transfer can cost more than painting on webOS.
			const first = chunk[0];
			paintDrawingBatch(canvas, paths, [], data.stage, {
				drawings: [first], currentTicks: first.startTicks
			}, data.pixelRatio);
			const warmupStart = data.measure && performance.now();
			canvas.transferToImageBitmap().close();
			if (data.measure) warmupMs = performance.now() - warmupStart;
		}
		events.push(...chunk);
		globalThis.postMessage({type: 'ready', warmupMs});
		return;
	}
	const {id, indices, currentTicks, stage, pixelRatio} = data;
	const start = data.measure && performance.now();
	const drawings = Array.from(indices, index => events[index]);
	paintDrawingBatch(canvas, paths, [], stage, {drawings, currentTicks}, pixelRatio);
	const painted = data.measure && performance.now();
	const bitmap = canvas.transferToImageBitmap();
	const timing = data.measure ? {drawMs: painted - start, transferMs: performance.now() - painted} : undefined;
	globalThis.postMessage({type: 'frame', id, bitmap, timing}, [bitmap]);
};
globalThis.postMessage({type: 'ready'});
