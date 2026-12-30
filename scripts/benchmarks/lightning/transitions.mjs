import {callbackFps} from '../measure.mjs';

// Each adapter asserts the current panel and TestUser before dispatching real UI events.
// Do not use the duration of a key handler as a proxy for a displayed frame.
export async function transitions(adapter, {cycles = 4, depth = 4, pace = 200} = {}) {
	// Allow a longer reversal without increasing the total grid input budget.
	if (![cycles, depth, pace].every(Number.isInteger) || cycles < 1 || cycles > 12 ||
		depth < 1 || depth > 36 || depth * cycles > 144 || pace < 120 || pace > 1000) throw Error('Route outside lab bounds');
	const {active, state, action} = adapter;
	const time = () => performance.now();
	const start = time();
	let last = start, frame;
	const gaps = [], events = [], turns = [], checkpoints = [], ranges = [];
	function tick() {
		const now = time();
		gaps.push(now - last);
		last = now;
		frame = window.requestAnimationFrame(tick);
	}
	const next = () => new Promise(resolve => window.requestAnimationFrame(resolve));
	const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
	function check() {
		if (!active() || !document.hasFocus() || document.hidden) throw Error('Inactive TestUser route');
	}
	async function step(name, goal, index = 0, dwell = pace) {
		check();
		const before = time();
		action(name);
		let focused, ready, s, elapsed;
		do {
			await next();
			check();
			s = state(goal, index);
			elapsed = Math.round(time() - before);
			if (s.focus) {
				focused ??= elapsed;
				if (s.ready) ready ??= elapsed;
			}
			if (elapsed > 5000) throw Error('Focus timeout at ' + name);
		} while (!s.focus || (ready === undefined && elapsed < dwell));
		await pause(Math.max(0, dwell - (time() - before)));
		check();
		s = state(goal, index);
		if (!s.focus) throw Error('Focus left ' + name);
		const event = {name, focused, ready: ready ?? null, drawn: s.ready, elapsed: Math.round(time() - before)};
		if (!s.ready && typeof s.bound === 'boolean') {
			event.bound = s.bound;
			event.pending = s.pending;
		}
		events.push(event);
	}
	try {
		check();
		if (!state('home', 0).focus) throw Error('Start on Home card zero');
		frame = window.requestAnimationFrame(tick);
		await next();
		for (let cycle = 0; cycle < cycles; cycle++) {
			const from = last - start;
			await step('libraries', 'popup', 0, 420);
			await step('movies', 'grid', 0, 1100);
			await step('first', 'card', 0, 400);
			for (let i = 1; i <= depth; i++) await step('down', 'card', i * 3);
			if (depth > 12) turns.push(adapter.checkpoint?.() ?? {});
			for (let i = depth - 1; i >= 0; i--) await step('up', 'card', i * 3);
			await step('open', 'details', 0, 1800);
			await step('anchor', 'audio', 0, 1200);
			await step('right', 'subtitle');
			await step('right', 'play');
			await step('more', 'cast-toggle', 0, 1100);
			await step('overview', 'intro', 0, 1150);
			await step('back', 'card', 0, 1150);
			await step('home', 'home', 0, 1200);
			await next();
			ranges.push([from, last - start]);
			checkpoints.push(adapter.checkpoint?.() ?? {});
		}
		return {cycles, depth, pace, events, gaps, ranges, fps: callbackFps(gaps, ranges), turns, checkpoints};
	} finally {
		window.cancelAnimationFrame(frame);
	}
}
