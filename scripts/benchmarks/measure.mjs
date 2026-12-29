const foreground = () => document.hasFocus() && !document.hidden &&
	document.documentElement?.dataset.bfRuntimeSuspended !== 'true';

// Only the installed Enact app needs an active-session predicate and key dispatcher.
function inputRoute(control, count, pace, horizontal = false) {
	const state = control ? control.state : window.lightningLab.state;
	const valid = () => {
		if (!foreground()) return false;
		if (control) return control.active() && state().index >= 0;
		const s = state();
		return s.phase === 'connected' && s.source === 'TestUser' && !s.details && !s.video &&
			s.focused === -1 && s.tab === (horizontal ? 0 : 1) && (!horizontal || s.row === 0);
	};
	if (!valid() || state().index !== 0) throw Error('Start on the first TestUser card');
	if (!Number.isInteger(count) || count < 1 || !Number.isFinite(pace) || pace <= 0) throw Error('Invalid route');
	const press = control?.key || (code => {
		for (const type of ['keydown', 'keyup']) {
			document.dispatchEvent(new window.KeyboardEvent(type, {
				bubbles: true, cancelable: true, keyCode: code, which: code
			}));
		}
	});
	return {valid, state, press};
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const now = () => performance.now();
function stats(values) {
	const sorted = values.slice().sort((a, b) => a - b);
	return sorted.length ? [0.5, 0.95, 1].map(p => Math.round(sorted[Math.ceil(sorted.length * p) - 1])) : null;
}

// Count callbacks, not reciprocal gaps. A stalled second must still contribute a zero.
export function callbackFps(gaps, ranges) {
	let time = 0;
	const timestamps = gaps.map(gap => {
		if (!Number.isFinite(gap) || gap < 0) throw Error('Invalid callback gap');
		time += gap;
		return time;
	});
	let elapsedMs = 0, callbacks = 0, windows = 0, min = null, max = null;
	let previousEnd = 0, left = 0, right = 0;
	for (const [start, end] of ranges) {
		if (!Number.isFinite(start) || !Number.isFinite(end) || start < previousEnd || end < start) {
			throw Error('Invalid callback range');
		}
		previousEnd = end;
		elapsedMs += end - start;
		while (left < timestamps.length && timestamps[left] <= start) left++;
		const first = left;
		right = left;
		// Sample full one-second windows every 100 ms and at the end of each direction.
		for (let until = start + 1000; until <= end; until = Math.min(end, until + 100)) {
			while (right < timestamps.length && timestamps[right] <= until) right++;
			while (left < right && timestamps[left] <= until - 1000) left++;
			const count = right - left;
			min = min === null ? count : Math.min(min, count);
			max = max === null ? count : Math.max(max, count);
			windows++;
			if (until === end) break;
		}
		while (right < timestamps.length && timestamps[right] <= end) right++;
		callbacks += right - first;
		left = right;
	}
	const avg = elapsedMs ? Math.round(callbacks * 10000 / elapsedMs) / 10 : null;
	return {min, avg, max, callbacks, elapsedMs, windows};
}

// Unlike the strict round trip, keep sending Down when a previous destination is still pending.
export async function burst({count = 16, pace = 160, settle = 950, control} = {}) {
	const {valid, state, press} = inputRoute(control, count, pace);
	if (!Number.isFinite(settle) || settle < 0) throw Error('Invalid settle time');
	let immediate = 0, unmounted = 0, previous;
	const expected = count * 3;
	let released, atRelease, frame, focusAfterRelease = null, readyAfterRelease = null;
	function sample() {
		const {index, drawn} = state();
		if (index !== expected) return;
		const elapsed = Math.round(now() - released);
		if (focusAfterRelease === null) focusAfterRelease = elapsed;
		if (drawn && readyAfterRelease === null) readyAfterRelease = elapsed;
	}
	function tick() {
		if (!valid()) return;
		sample();
		if (readyAfterRelease === null) frame = window.requestAnimationFrame(tick);
	}
	const intervals = [], steps = [];
	for (let i = 0; i < count; i++) {
		if (!valid()) throw Error('Inactive session');
		const next = state().index + 3;
		if (control && !document.querySelector('#library-grid [data-index="' + next + '"]')) unmounted++;
		const start = now();
		if (previous !== undefined) intervals.push(start - previous);
		previous = start;
		press(40);
		if (state().index === next) immediate++;
		if (i === count - 1) break;
		await pause(Math.max(0, pace - (now() - start)));
		steps.push(state().index);
	}
	// Observe the tail only. Sampling every frame during input can change the route.
	released = now();
	atRelease = state().index;
	if (control) document.addEventListener('focusin', sample, true);
	try {
		tick();
		await pause(Math.max(0, pace - (now() - previous)));
		steps.push(state().index);
		await pause(settle);
		if (!valid()) throw Error('Inactive session');
		sample();
		const {index, drawn} = state();
		return {
			sent: count, expected, last: index, finalReady: drawn,
			atRelease, focusAfterRelease, readyAfterRelease,
			actual: stats(intervals), steps, immediate, unmounted: control ? unmounted : null
		};
	} finally {
		if (frame != null) window.cancelAnimationFrame(frame);
		if (control) document.removeEventListener('focusin', sample, true);
	}
}

// Unlike measure(), do not wait for focus or two paints before the next press.
export async function roundTrip({control, count = 16, pace = 160, hold = 650, settle = 1320} = {}) {
	if (!control) throw Error('Requires the installed Movies grid');
	return timedPass({control, count, pace, hold, settle});
}

// Keep artwork and callback sampling independent. Neither one proves a visible paint.
export async function matchedRoutes({control, horizontal = false} = {}) {
	const plan = horizontal ? [[8, 330], [8, 160], [8, 160], [8, 330]] : [
		[12, 480], [12, 240], [16, 160], [16, 100], [36, 160], [16, 100], [16, 160], [12, 240]
	];
	const passes = [];
	const trace = {interrupted: false};
	const cancel = event => { if (event.isTrusted) trace.interrupted = true; };
	const events = ['keydown', 'pointerdown', 'wheel', 'visibilitychange'];
	for (const type of events) document.addEventListener(type, cancel, true);
	try {
		for (const [count, pace] of plan) {
			await pause(400);
			const pass = await timedPass({control, count, pace, horizontal, hold: 650, settle: 1100, trace});
			if (pass.final.index !== 0) throw Error('Missed return to the first card');
			passes.push(pass);
		}
		return passes;
	} finally {
		for (const type of events) document.removeEventListener(type, cancel, true);
	}
}

async function timedPass({control, count, pace, hold, settle, horizontal = false, trace}) {
	const {valid, state, press} = inputRoute(control, count, pace, horizontal);
	if (![hold, settle].every(ms => Number.isFinite(ms) && ms >= 0)) throw Error('Invalid delay');
	const stride = horizontal ? 1 : 3;
	const sample = s => ({
		index: s.index, ready: Boolean(s.drawn),
		settled: control ? null : s.scroll === s.target && (!horizontal || s.horizontal === s.origin)
	});
	const down = {immediate: 0, late: 0}, up = {immediate: 0, late: 0};
	const frames = [], tail = [], intervals = [], ranges = [];
	const steps = [], origin = now(), at = Date.now();
	let frame, previous = origin, collecting = frames, interrupted = false;
	function tick() {
		if (!foreground()) {
			interrupted = true;
			return;
		}
		const time = now();
		collecting.push(time - previous);
		previous = time;
		frame = window.requestAnimationFrame(tick);
	}
	function checkSession() {
		if (interrupted || trace?.interrupted || !valid()) throw Error('Inactive session');
	}
	async function send(code, direction) {
		let first, last;
		for (let i = 0; i < count; i++) {
			checkSession();
			const target = (direction === down ? i + 1 : count - i - 1) * stride;
			const start = now();
			if (i === 0) first = start;
			if (last !== undefined) intervals.push(start - last);
			last = start;
			press(code);
			const dispatch = now() - start, immediate = state();
			if (immediate.index === target) direction.immediate++;
			const snapshot = trace && sample(immediate);
			await pause(Math.max(0, pace - (now() - start)));
			checkSession();
			const after = state();
			if (after.index !== target) direction.late++;
			if (trace) {
				steps.push({
					time: Math.round(start - origin), target, dispatch: Math.round(dispatch),
					immediate: snapshot, after: sample(after)
				});
			}
		}
		ranges.push([first - origin, now() - origin]);
	}
	try {
		frame = window.requestAnimationFrame(tick);
		if (trace) await pause(180);
		await send(horizontal ? 39 : 40, down);
		await pause(hold);
		checkSession();
		const turn = state().index;
		if (turn !== count * stride) throw Error(`Missed grid destination: expected ${count * stride}, got ${turn}`);
		await send(horizontal ? 37 : 38, up);
		const end = Date.now();
		collecting = tail;
		await pause(settle);
		checkSession();
		const fps = callbackFps(frames, ranges);
		if (trace) {
			return {
				count, pace, at, end, steps, turn, fps, final: sample(state()),
				frames: frames.map(Math.round), tail: tail.map(Math.round)
			};
		}
		return {
			down, up, turn, fps, final: state().index, actual: stats(intervals), frames: stats(frames),
			gapsOver100: frames.filter(ms => ms > 100).length,
			tailOver100: tail.filter(ms => ms > 100).length
		};
	} finally {
		window.cancelAnimationFrame(frame);
	}
}

// A recycled image can retain dimensions and currentSrc from its previous item.
const imageReady = image => Boolean(image?.complete && image.naturalWidth && image.currentSrc === image.src);

// Read geometry only on a separate Movies route. Layout reads perturb frame timings.
export async function viewport({count = 16, pace = 100, control} = {}) {
	if (!control) throw Error('Requires the installed Movies grid');
	const {valid, state, press} = inputRoute(control, count, pace);
	const grid = document.querySelector('#library-grid');
	if (!grid) throw Error('Missing Movies grid');
	const bounds = grid.getBoundingClientRect();
	const result = {
		samples: 0, noCard: 0, noImage: 0, noShown: 0, differentId: 0, downUnmounted: 0, upUnmounted: 0,
		settledClipped: 0, settledNotReady: 0
	};
	function intersects(element) {
		const rect = element.getBoundingClientRect();
		return Math.max(rect.left, bounds.left) < Math.min(rect.right, bounds.right) &&
			Math.max(rect.top, bounds.top + 12) < Math.min(rect.bottom, bounds.bottom - 12);
	}
	let frame, interrupted = false;
	function checkSession() {
		if (interrupted || !valid() || !grid.isConnected) throw Error('Inactive session');
	}
	function sample() {
		if (!foreground() || !grid.isConnected) {
			interrupted = true;
			return;
		}
		let visible = false, loaded = false, shown = false, different = false;
		for (const card of grid.querySelectorAll('[data-index]')) {
			if (!intersects(card)) continue;
			visible = true;
			const image = card.querySelector('img');
			if (!image?.naturalWidth || !intersects(image)) continue;
			if (imageReady(image)) {
				loaded = true;
				if (!shown && Number(window.getComputedStyle(image).opacity) > 0.05) shown = true;
			}
			const id = card.dataset.itemId?.toLowerCase().replaceAll('-', '');
			const path = image.currentSrc && new URL(image.currentSrc).pathname.toLowerCase().replaceAll('-', '');
			if (!id || !path?.includes(id)) different = true;
		}
		result.samples++;
		if (!visible) result.noCard++;
		if (!loaded) result.noImage++;
		if (!shown) result.noShown++;
		if (different) result.differentId++;
		frame = window.requestAnimationFrame(sample);
	}
	try {
		frame = window.requestAnimationFrame(sample);
		for (const code of [40, 38]) {
			for (let i = 0; i < count; i++) {
				checkSession();
				const target = (code === 40 ? i + 1 : count - i - 1) * 3;
				if (!grid.querySelector('[data-index="' + target + '"]')) {
					if (code === 40) result.downUnmounted++;
					else result.upUnmounted++;
				}
				const start = now();
				press(code);
				await pause(Math.max(0, pace - (now() - start)));
			}
			if (code === 38) window.cancelAnimationFrame(frame);
			await pause(code === 40 ? 650 : 920);
			checkSession();
			const expected = code === 40 ? count * 3 : 0;
			const actual = state().index;
			if (actual !== expected) throw Error(`Missed grid destination: expected ${expected}, got ${actual}`);
			const settledCard = grid.querySelector('[data-index="' + actual + '"]');
			const rect = settledCard?.getBoundingClientRect();
			if (!rect || rect.right <= rect.left || rect.bottom <= rect.top ||
				rect.left < bounds.left || rect.right > bounds.right || rect.top < bounds.top || rect.bottom > bounds.bottom) {
				result.settledClipped++;
			}
			if (!imageReady(settledCard?.querySelector('img'))) result.settledNotReady++;
		}
		return result;
	} finally {
		window.cancelAnimationFrame(frame);
	}
}

export async function measure({count = 12, pace = 480, horizontal = false, control} = {}) {
	const {valid, state, press} = inputRoute(control, count, pace, horizontal);
	const frame = () => new Promise(window.requestAnimationFrame);
	const frames = [], focus = [], second = [], settled = [], texture = [], pages = new Set();
	let previous, raf, missing = 0, unbound = 0, late = 0, notDrawn = 0;
	let pending, expected, selected;
	function sample() {
		if (pending === undefined) return;
		const s = state();
		if (s.index !== expected) return;
		if (!selected) {
			focus.push(now() - pending);
			selected = true;
		}
		if (s.drawn) {
			texture.push(now() - pending);
			pending = undefined;
		}
	}
	function tick() {
		const t = now();
		if (previous !== undefined) frames.push(t - previous);
		previous = t;
		sample();
		raf = window.requestAnimationFrame(tick);
	}
	const start = state();
	if (control) document.addEventListener('focusin', sample, true);
	tick();
	const startedAt = previous;
	try {
		for (let i = 1; i <= 2 * count; i++) {
			if (!valid()) throw Error('Inactive session');
			const t = now(), forward = i <= count;
			expected = Math.min(i, 2 * count - i) * (horizontal ? 1 : 3);
			pending = t;
			selected = false;
			press((forward ? 40 : 38) - (horizontal ? 1 : 0));
			sample();
			if (!control) pages.add(state().limit);
			await frame();
			await frame();
			second.push(now() - t);
			const observed = state();
			if (observed.index !== expected || !observed.bound) unbound++;
			if (observed.index !== expected || !observed.drawn) notDrawn++;
			if (!control) {
				const moving = () => {
					const {scroll, target, horizontal: position, origin} = state();
					return scroll !== target || (horizontal && position !== origin);
				};
				while (moving() && now() - t < pace) await frame();
				if (!moving()) settled.push(now() - t);
			}
			await pause(Math.max(0, pace - (now() - t)));
			if (!valid() || state().index !== expected) throw Error('Late movement at step ' + i);
			sample();
			pending = undefined;
			if (!state().bound) missing++;
			if (!state().drawn) late++;
		}
		const end = state();
		const result = {
			fps: callbackFps(frames, [[0, now() - startedAt]]),
			moves: focus.length, frames: stats(frames), focus: stats(focus), second: stats(second),
			gapsOver100: frames.filter(t => t > 100).length, acknowledged: texture.length,
			unbound, notDrawn, missing, late
		};
		if (control) return {...result, imageComplete: stats(texture)};
		const ready = end.renderer === 'dom' ? {imageLoaded: stats(texture)} : {texture: stats(texture)};
		return {
			...result, ...ready, limits: [...pages], settled: stats(settled),
			unsettled: focus.length - settled.length, textureErrors: end.textureErrors - start.textureErrors,
			requests: end.art.requests - start.art.requests, evictions: end.art.evictions - start.art.evictions,
			failures: end.art.failures - start.art.failures, bytes: end.art.bytes, entries: end.art.entries
		};
	} finally {
		window.cancelAnimationFrame(raf);
		if (control) document.removeEventListener('focusin', sample, true);
	}
}

export function domControl({active, key, row}) {
	const selector = row ? '[data-spotlight-id]' : '#library-grid [data-index]';
	function state() {
		const card = document.activeElement?.closest(selector);
		const id = card?.dataset.spotlightId;
		const index = row ? (id?.startsWith(row + '-') ? id.slice(row.length + 1) : '') : card?.dataset.index;
		if (!/^\d+$/.test(index)) return {index: -1};
		const image = card.querySelector('img');
		return {index: Number(index), bound: Boolean(image?.src), drawn: imageReady(image)};
	}
	return {active, key, state};
}
