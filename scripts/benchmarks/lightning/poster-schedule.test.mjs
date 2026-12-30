import assert from 'node:assert/strict';
import test from 'node:test';
import {backgroundPoster, posterSchedule} from './poster-schedule.mjs';

function frames() {
	const callbacks = new Map();
	let n = 0;
	return {
		requestAnimationFrame(fn) { callbacks.set(n, fn); return n++; },
		cancelAnimationFrame(id) { callbacks.delete(id); },
		tick() {
			const work = Array.from(callbacks.values());
			callbacks.clear();
			work.forEach(fn => fn());
		},
		callbacks
	};
}

test('visible artwork and the next card in the focused column are never delayed', () => {
	for (const slot of [0, 1, 2, 4, 8, 11]) {
		for (const y of [-319, 0, 250, 828]) assert.equal(backgroundPoster(slot, 3, y), false);
		for (const y of [-320, 829, 841]) {
			assert.equal(backgroundPoster(slot, 3, y), slot % 3 !== 0);
			assert.equal(backgroundPoster(slot, 10, y), slot % 3 !== 1);
		}
	}
});

test('only additional background posters wait, with one delivery per frame and no idle loop', () => {
	const clock = frames(), items = [];
	const s = posterSchedule((i, id) => items.push(id), clock);
	assert.equal(s.hold(0, 'active', false), false);
	assert.equal(s.hold(1, 'a', true), false);
	assert.equal(s.hold(2, 'b', true), true);
	assert.equal(s.hold(2, 'b', true), true);
	assert.equal(s.hold(7, 'c', true), true);
	assert.equal(s.hold(3, 'visible', false), false);
	assert.equal(clock.callbacks.size, 1);
	clock.tick();
	assert.deepEqual(items, ['b']);
	clock.tick();
	assert.deepEqual(items, ['b', 'c']);
	clock.tick();
	assert.equal(clock.callbacks.size, 0);
	assert.deepEqual(s.stats(), {held: 2, flushed: 2, dropped: 0, pending: 0});
});

test('a promotion, recycled slot or changed owner cannot flash an obsolete image', () => {
	const clock = frames(), items = [];
	const s = posterSchedule((i, id) => id === 'new' && items.push(id), clock);
	s.hold(1, 'a', true);
	s.hold(2, 'old', true);
	s.hold(2, 'new', true);
	s.hold(4, 'b', true);
	s.hold(5, 'gone', true);
	assert.equal(s.hold(4, 'b', false), false);
	clock.tick();
	clock.tick();
	assert.deepEqual(items, ['new']);
	assert.deepEqual(s.stats(), {held: 4, flushed: 1, dropped: 3, pending: 0});
});

test('route exit cancels queued deliveries, including a callback already dispatched before a restart', () => {
	const clock = frames(), s = posterSchedule(assert.fail, clock);
	s.hold(1, 'a', true);
	s.hold(2, 'b', true);
	const late = clock.callbacks.get(0);
	s.cancel();
	assert.equal(clock.callbacks.size, 0);
	assert.equal(s.hold(1, 'x', true), false);
	s.hold(2, 'y', true);
	late();
	assert.equal(s.stats().pending, 1);
	s.cancel();
	clock.tick();
	assert.equal(s.stats().pending, 0);
	assert.equal(posterSchedule(assert.fail, {}).hold(1, 'x', true), false);
});
