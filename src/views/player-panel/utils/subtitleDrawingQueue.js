import {isWorkerDrawing} from './subtitleDrawingCanvas';
import {createDrawingMeasurements} from './subtitleDrawingMeasurements';
import {packDrawingChunk} from './subtitleDrawingTransfer';

const CHUNK_SIZE = 64;
const MAX_DRAWINGS = 16384;
const MAX_LAG_TICKS = 2500000; // 250 ms on the subtitle clock.

const canAdvance = (previous, next) => {
	const {frame, stage, pixelRatio} = previous;
	const lag = next.frame.currentTicks - frame.currentTicks;
	return lag >= 0 && lag <= MAX_LAG_TICKS && pixelRatio === next.pixelRatio &&
		stage.width === next.stage.width && stage.height === next.stage.height &&
		frame.drawings.length === next.frame.drawings.length &&
		frame.drawings.every((event, index) => event === next.frame.drawings[index] && next.frame.currentTicks < event.endTicks);
};

export const startDrawingQueue = (events, createWorker, present, recover, report, retry = false) => {
	const metrics = createDrawingMeasurements(report, retry);
	let worker;
	try {
		worker = createWorker();
	} catch {
		metrics?.fail('creation');
		recover('creation');
		return null;
	}
	const indices = new WeakMap();
	let cursor = 0;
	let count = 0;
	let sequence = 0;
	let initialStage;
	let ready = false;
	let inBurst = false;
	let active;
	let stopped = false;
	let pending;
	let timer;
	let watchdog;

	const invalidate = () => {
		if (active) active.invalid = true;
		pending = null;
	};
	const dispose = () => {
		if (stopped) return;
		stopped = true;
		invalidate();
		clearTimeout(timer);
		clearTimeout(watchdog);
		worker.terminate();
	};
	const fail = reason => {
		if (stopped) return;
		dispose();
		metrics?.fail(reason);
		recover(reason);
	};
	const send = (data, buffer) => {
		const frame = data.type === 'frame';
		watchdog = setTimeout(() => fail(frame ? 'frame-timeout' : 'preparation-timeout'), frame ? 600 : 3000);
		worker.postMessage(data, [buffer]);
	};
	const complete = () => {
		ready = true;
		metrics?.ready();
	};
	const prepare = () => {
		const chunk = [];
		const limit = Math.min(events.length, cursor + 512);
		while (cursor < limit && chunk.length < CHUNK_SIZE) {
			const event = events[cursor++];
			if (!isWorkerDrawing(event)) continue;
			if (count >= MAX_DRAWINGS) return fail('drawing-limit');
			indices.set(event, count++);
			chunk.push(event);
		}
		if (!chunk.length) {
			if (cursor < events.length) timer = setTimeout(prepare, 8);
			else complete();
			return;
		}
		try {
			const {items, motion} = packDrawingChunk(chunk);
			send({type: 'append', items, motion, stage: initialStage, pixelRatio: window.devicePixelRatio,
				measure: Boolean(metrics && initialStage)}, motion.buffer);
			initialStage = undefined;
		} catch {
			fail('preparation');
		}
	};
	const dispatch = () => {
		try {
			const {frame, stage, pixelRatio} = pending;
			active = pending;
			active.id = ++sequence;
			pending = null;
			const ids = Uint32Array.from(frame.drawings, event => indices.get(event));
			send({type: 'frame', currentTicks: frame.currentTicks, id: active.id, indices: ids, stage, pixelRatio,
				measure: metrics?.send()}, ids.buffer);
			return true;
		} catch {
			fail('dispatch');
			return false;
		}
	};

	watchdog = setTimeout(() => fail('startup-timeout'), 3000);
	worker.onerror = event => {
		event.preventDefault();
		fail('worker-error');
	};
	worker.onmessageerror = () => fail('message-error');
	worker.onmessage = ({data}) => {
		try {
			if (stopped) return;
			if (data.type !== 'ready' && (!active || data.id !== active.id)) return;
			clearTimeout(watchdog);
			if (data.type === 'ready') {
				if (data.warmupMs != null) metrics?.warmed(data.warmupMs);
				if (cursor === events.length) complete();
				else timer = setTimeout(prepare, 8);
				return;
			}
			metrics?.reply(data.timing, active.invalid);
			if (!active.invalid) {
				present(data.bitmap);
				metrics?.presented();
			}
			active = null;
			if (pending) dispatch();
			else if (!inBurst) metrics?.flush();
		} catch {
			fail('presentation');
		} finally {
			data.bitmap?.close();
		}
	};
	return {
		dispose,
		invalidate,
		setStage (stage) {
			if (!count && stage?.width > 0 && stage.height > 0) initialStage = {width: stage.width, height: stage.height};
		},
		draw (frame, stage) {
			inBurst = Boolean(frame);
			if (!inBurst && !active) metrics?.flush();
			if (!ready || stopped || !frame || !frame.drawings.every(event => indices.has(event))) {
				invalidate();
				return false;
			}
			const next = {frame, stage: {width: stage.width, height: stage.height}, pixelRatio: window.devicePixelRatio};
			// Replacing the waiting sample must not starve a still-relevant bitmap.
			if (active && !active.invalid && (!canAdvance(active, next) ||
				(pending && frame.currentTicks < pending.frame.currentTicks))) invalidate();
			pending = next;
			return Boolean(active) || dispatch();
		}
	};
};
