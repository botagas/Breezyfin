import assert from 'node:assert/strict';
import test from 'node:test';
import {clearImmediate, setImmediate} from 'node:timers';
import {burst, callbackFps, domControl, matchedRoutes, measure, roundTrip, viewport} from './measure.mjs';

test('callback FPS weights active time and skips warm-up, holds and tails', () => {
	const gaps = [100, ...Array(50).fill(20), 650, ...Array(50).fill(40), 30];
	assert.deepEqual(callbackFps(gaps, [[100, 1100], [1750, 3750]]), {
		min: 25, avg: 33.3, max: 50, callbacks: 100, elapsedMs: 3000, windows: 12
	});
});

test('sliding windows keep stalls, repeated timestamps and a final partial stride', () => {
	assert.deepEqual(callbackFps([20, 0, 1030], [[0, 1050]]), {
		min: 1, avg: 2.9, max: 2, callbacks: 3, elapsedMs: 1050, windows: 2
	});
	assert.equal(callbackFps([20, 2000, 10], [[0, 2100]]).min, 0);
	assert.equal(callbackFps([], [[0, 1000]]).max, 0);
});

test('short directions never create a cross-turn FPS window', () => {
	assert.deepEqual(callbackFps([250, 250, 1500, 200], [[0, 500], [2000, 2500]]), {
		min: null, avg: 3, max: null, callbacks: 3, elapsedMs: 1000, windows: 0
	});
	assert.equal(callbackFps([], []).avg, null);
	assert.throws(() => callbackFps([-1], [[0, 1000]]), /gap/);
	assert.throws(() => callbackFps([], [[100, 200], [150, 300]]), /range/);
});

function inspector(t) {
	const listeners = new Set(), frames = new Map();
	let serial = 0;
	const doc = {
		hasFocus: () => true,
		addEventListener(type, fn) { if (type === 'focusin') listeners.add(fn); },
		removeEventListener(type, fn) { if (type === 'focusin') listeners.delete(fn); }
	};
	const win = {
		requestAnimationFrame(fn) {
			const id = ++serial;
			frames.set(id, setImmediate(() => {
				frames.delete(id);
				fn();
			}));
			return id;
		},
		cancelAnimationFrame(id) { clearImmediate(frames.get(id)); frames.delete(id); }
	};
	globalThis.document = doc;
	globalThis.window = win;
	t.after(() => {
		delete globalThis.document;
		delete globalThis.window;
		for (const job of frames.values()) clearImmediate(job);
		assert.equal(listeners.size, 0);
		assert.equal(frames.size, 0);
	});
	const image = {src: 'poster', currentSrc: 'poster', complete: true, naturalWidth: 400};
	function focus(index, area = 'grid') {
		const card = {
			dataset: {index: String(index), spotlightId: area + '-' + index},
			querySelector: () => image
		};
		doc.activeElement = {
			closest: selector => selector === '[data-spotlight-id]' ||
				(area === 'grid' && selector === '#library-grid [data-index]') ? card : null
		};
		for (const notify of listeners) notify();
	}
	focus(0);
	return {focus, image, doc, win};
}

test('the DOM route cannot mistake toolbar indices or another Home row for a card', t => {
	const {focus} = inspector(t);
	const grid = domControl({});
	const home = domControl({row: 'Continue Watching'});
	focus(0, 'toolbar');
	assert.equal(grid.state().index, -1);
	focus(1, 'Latest Movies');
	assert.equal(home.state().index, -1);
	focus(2, 'Continue Watching');
	assert.equal(home.state().index, 2);
	assert.equal(grid.state().index, -1);
});

test('a recycled image with old dimensions is bound but not ready', t => {
	const {image} = inspector(t);
	const grid = domControl({});
	image.src = 'replacement';
	assert.deepEqual(grid.state(), {index: 0, bound: true, drawn: false});
	image.currentSrc = image.src;
	assert.equal(grid.state().drawn, true);
});

test('focus can arrive on the next frame and image completion is independent of selection', async t => {
	const {focus, image, win} = inspector(t);
	const control = domControl({
		active: () => true,
		key(code) {
			image.complete = code === 38;
			win.requestAnimationFrame(() => focus(code === 40 ? 3 : 0));
		}
	});
	const result = await measure({control, count: 1, pace: 1});
	assert.equal(result.moves, 2);
	assert.equal(result.acknowledged, 1);
	assert.equal(result.notDrawn, 1);
	assert.equal(result.late, 1);
	assert.equal(result.missing, 0);
});

test('a late selection or an inactive session stops before the next key and releases observers', async t => {
	const {doc} = inspector(t);
	let sent = 0;
	const control = domControl({active: () => true, key: () => sent++});
	await assert.rejects(measure({control, count: 1, pace: 1}), /Late movement/);
	doc.hasFocus = () => false;
	await assert.rejects(measure({control}), /first TestUser card/);
	assert.equal(sent, 1);
});

test('a session behind the app screensaver must not consume a wake key as a measured move', async t => {
	const {doc} = inspector(t);
	let sent = 0;
	const control = domControl({active: () => true, key: () => sent++});
	doc.documentElement = {dataset: {bfRuntimeSuspended: 'true'}};
	for (const run of [measure, burst, roundTrip, viewport]) {
		await assert.rejects(run({control}), /first TestUser card/);
	}
	doc.documentElement.dataset.bfRuntimeSuspended = 'false';
	doc.hidden = true;
	await assert.rejects(measure({control}), /first TestUser card/);
	assert.equal(sent, 0);
});

test('a burst counts missed input instead of waiting for a focus event before every press', async t => {
	const {focus, doc} = inspector(t);
	doc.querySelector = selector => selector === '#library-grid [data-index="3"]';
	let sent = 0;
	const control = domControl({
		active: () => true,
		key(code) {
			assert.equal(code, 40);
			if (++sent !== 2) focus(sent === 1 ? 3 : 6);
		}
	});
	const result = await burst({control, count: 3, pace: 1, settle: 0});
	assert.deepEqual(result.steps, [3, 3, 6]);
	assert.equal(result.last, 6);
	assert.equal(result.expected, 9);
	assert.equal(result.immediate, 2);
	assert.equal(result.unmounted, 2);
	assert.equal(result.finalReady, true);
	assert.equal(result.atRelease, 6);
	assert.equal(result.focusAfterRelease, null);
	assert.equal(result.readyAfterRelease, null);
});

test('a late final destination and its image are separate observations after key release', async t => {
	const {focus, doc, image, win} = inspector(t);
	doc.querySelector = () => null;
	const control = domControl({
		active: () => true,
		key() {
			image.complete = false;
			win.requestAnimationFrame(() => focus(3));
		}
	});
	const result = await burst({control, count: 1, pace: 5, settle: 10});
	assert.equal(result.atRelease, 0);
	assert.equal(result.last, 3);
	assert.equal(typeof result.focusAfterRelease, 'number');
	assert.equal(result.readyAfterRelease, null);
	assert.equal(result.finalReady, false);
});

test('a burst stops on session loss and never moves outside the lab grid', async t => {
	const {doc, win} = inspector(t);
	const state = {index: 0, focused: -1, phase: 'connected', tab: 1, source: 'TestUser'};
	win.lightningLab = {state: () => state};
	win.KeyboardEvent = class { constructor(type) { this.type = type; } };
	let sent = 0;
	doc.dispatchEvent = event => {
		if (event.type !== 'keydown') return;
		sent++;
		state.index += 3;
		state.phase = 'offline';
	};
	await assert.rejects(burst({pace: 1, count: 4, settle: 0}), /Inactive session/);
	assert.equal(sent, 1);
});

test('a rapid reversal reports missed intermediate targets without losing the endpoints', async t => {
	const {focus} = inspector(t);
	const keys = [];
	const control = domControl({active: () => true, key(code) {
		keys.push(code);
		if (keys.length === 2) focus(6);
		if (keys.length === 4) focus(0);
	}});
	const result = await roundTrip({control, count: 2, pace: 2, hold: 0, settle: 1});
	assert.deepEqual(keys, [40, 40, 38, 38]);
	assert.deepEqual(result.down, {immediate: 1, late: 1});
	assert.deepEqual(result.up, {immediate: 1, late: 1});
	assert.deepEqual([result.turn, result.final], [6, 0]);
});

test('a failed turn does not send Up and releases the timing observer', async t => {
	inspector(t);
	const sent = [];
	const control = domControl({active: () => true, key: code => sent.push(code)});
	await assert.rejects(roundTrip({control, count: 1, pace: 1, hold: 0}), /expected 3, got 0/);
	assert.deepEqual(sent, [40]);
});

test('the Movies matrix measures each direction, interval and artwork signal without a paint claim', async t => {
	const {focus, image} = inspector(t);
	t.mock.method(globalThis, 'setTimeout', fn => setImmediate(fn));
	let index = 0;
	const control = domControl({active: () => true, key(code) {
		index += code === 40 ? 3 : -3;
		focus(index);
		image.complete = false;
		setImmediate(() => { image.complete = true; });
	}});
	const passes = await matchedRoutes({control});
	assert.deepEqual(passes.map(p => p.pace), [480, 240, 160, 100, 160, 100, 160, 240]);
	assert.deepEqual(passes.map(p => p.turn), [36, 36, 48, 48, 108, 48, 48, 36]);
	const steps = passes.flatMap(p => p.steps);
	assert.equal(steps.length, 272);
	for (const {target, immediate, after} of steps) {
		assert.deepEqual(immediate, {index: target, ready: false, settled: null});
		assert.deepEqual(after, {index: target, ready: true, settled: null});
	}
	assert.ok(passes.every(p => p.frames.length && p.tail.length && p.final.index === 0));
	assert.ok(passes.every(p => p.fps.callbacks <= p.frames.length && p.fps.elapsedMs > 0));
});

test('the Home lab trace samples the selected slot without copying session data', async t => {
	const {doc, win} = inspector(t);
	t.mock.method(globalThis, 'setTimeout', fn => setImmediate(fn));
	const s = {
		index: 0, focused: -1, phase: 'connected', tab: 0, row: 0, source: 'TestUser',
		scroll: 0, target: 0, horizontal: 0, origin: 0, drawn: true
	};
	win.lightningLab = {state: () => s};
	win.KeyboardEvent = class { constructor(type, props) { this.type = type; this.code = props.keyCode; } };
	doc.dispatchEvent = event => {
		if (event.type !== 'keydown') return;
		assert.ok([39, 37].includes(event.code));
		s.index += event.code === 39 ? 1 : -1;
		s.origin = s.index;
		setImmediate(() => { s.horizontal = s.origin; });
	};
	const passes = await matchedRoutes({horizontal: true});
	assert.deepEqual(passes.map(p => p.pace), [330, 160, 160, 330]);
	assert.ok(passes.every(p => p.turn === 8 && p.steps.length === 16 && p.final.index === 0));
	assert.ok(passes.flatMap(p => p.steps).every(step => !step.immediate.settled && step.after.settled));
	assert.doesNotMatch(JSON.stringify(passes), /TestUser/);
});

test('a failed return stops the matrix before another pass starts', async t => {
	const {focus} = inspector(t);
	t.mock.method(globalThis, 'setTimeout', fn => setImmediate(fn));
	let count = 0, index = 0;
	const control = domControl({active: () => true, key(code) {
		if (++count < 24) focus(index += code === 40 ? 3 : -3);
	}});
	await assert.rejects(matchedRoutes({control}), /Missed return/);
	assert.equal(count, 24);
});

test('trusted input interrupts a comparison and releases all input and frame observers', async t => {
	const {doc, focus} = inspector(t);
	t.mock.method(globalThis, 'setTimeout', fn => setImmediate(fn));
	const handlers = new Map(), sent = [];
	doc.addEventListener = (type, fn) => handlers.set(type, fn);
	doc.removeEventListener = (type, fn) => {
		assert.equal(handlers.get(type), fn);
		handlers.delete(type);
	};
	const control = domControl({active: () => true, key(code) {
		sent.push(code);
		focus(sent.length * 3);
		handlers.get('keydown')({isTrusted: sent.length === 2});
	}});
	await assert.rejects(matchedRoutes({control}), /Inactive session/);
	assert.deepEqual(sent, [40, 40]);
	assert.equal(handlers.size, 0);
});

test('the Movies viewport distinguishes recycled gaps, pending images and different item IDs', async t => {
	const {focus, doc, win} = inspector(t);
	const rect = () => ({top: 20, bottom: 220, left: 10, right: 310, width: 300});
	const image = {
		naturalWidth: 0, complete: false, src: 'https://example.test/Items/ABC123/Images/Primary',
		currentSrc: 'https://example.test/Items/Previous/Images/Primary', getBoundingClientRect: rect
	};
	let opacity = 0;
	win.getComputedStyle = () => ({opacity: String(opacity)});
	const card = {
		dataset: {itemId: 'abc-123', index: '3'},
		getBoundingClientRect: rect,
		querySelector: () => image
	};
	const offscreen = {...card, dataset: {index: '6'}, getBoundingClientRect: () => ({...rect(), top: -200, bottom: 11})};
	const sideways = {...card, dataset: {index: '7'}, getBoundingClientRect: () => ({...rect(), left: 500, right: 800})};
	const cards = [offscreen, sideways];
	doc.querySelector = () => ({
		isConnected: true,
		getBoundingClientRect: () => ({top: 0, bottom: 500, left: 0, right: 500}),
		querySelector: selector => cards.find(node => selector === '[data-index="' + node.dataset.index + '"]'),
		querySelectorAll: () => cards
	});
	let tick;
	win.requestAnimationFrame = fn => { tick = fn; return 1; };
	win.cancelAnimationFrame = () => { tick = null; };
	const control = domControl({active: () => true, key(code) {
		focus(code === 40 ? 3 : 0);
		if (code !== 40) {
			// A complete neighbor cannot make the final, partly clipped card ready.
			cards.push({
				dataset: {index: '0'},
				querySelector: () => ({...image, complete: false}),
				getBoundingClientRect: () => ({...rect(), left: -20})
			});
			return;
		}
		tick();
		cards.push(card);
		tick();
		image.naturalWidth = 400;
		image.complete = true;
		tick();
		image.currentSrc = image.src;
		image.complete = false;
		tick();
		image.complete = true;
		tick();
		opacity = 1;
		image.getBoundingClientRect = () => ({...rect(), bottom: 20});
		tick();
		image.getBoundingClientRect = rect;
		card.dataset.itemId = 'another';
		tick();
	}});
	assert.deepEqual(await viewport({control, count: 1, pace: 1}), {
		samples: 7, noCard: 1, noImage: 5, noShown: 6, differentId: 2,
		downUnmounted: 1, upUnmounted: 1, settledClipped: 1, settledNotReady: 1
	});
	assert.equal(tick, null);
});

test('a viewport run stops after focus loss and cancels its pending sample', async t => {
	const {doc} = inspector(t);
	doc.querySelector = () => ({isConnected: true, getBoundingClientRect: () => ({}), querySelector: () => null});
	let sent = 0;
	const control = domControl({active: () => true, key() {
		sent++;
		doc.hasFocus = () => false;
	}});
	await assert.rejects(viewport({control, count: 2, pace: 1}), /Inactive session/);
	assert.equal(sent, 1);
});

test('a short viewport run does not send Up from the wrong row', async t => {
	const {doc, win} = inspector(t);
	doc.querySelector = () => ({isConnected: true, getBoundingClientRect: () => ({}), querySelector: () => null});
	win.requestAnimationFrame = () => 1;
	const sent = [];
	const control = domControl({active: () => true, key: code => sent.push(code)});
	await assert.rejects(viewport({control, count: 1, pace: 1}), /expected 3, got 0/);
	assert.deepEqual(sent, [40]);
});
