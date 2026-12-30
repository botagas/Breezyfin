import test from 'node:test';
import {strict as assert} from 'node:assert';
import {EventEmitter} from 'node:events';
import {labelRetention} from './label-retention.mjs';

const label = (memUsed = 1024) => ({state: 'loaded', memUsed, preventCleanup: false});

test('recent labels displace older entries without copying textures or charging shared labels twice', () => {
	const keep = labelRetention(), events = new EventEmitter();
	const labels = Array.from({length: 193}, () => label());
	keep.enter(events);
	for (const item of labels.slice(0, 192)) keep.touch(item);
	keep.touch(labels[0]);
	keep.touch(labels[192]);
	assert.equal(keep.stats().entries, 192);
	assert.equal(keep.stats().bytes, 192 * 1024);
	assert.equal(labels[0].preventCleanup, true);
	assert.equal(labels[1].preventCleanup, false);
	keep.leave();
	assert.equal(keep.stats().entries, 0);
	assert.ok(labels.every(t => !t.preventCleanup));
});

test('the byte ceiling counts reported allocation, rounds up and rejects invalid candidates', () => {
	const keep = labelRetention();
	const a = label(2 ** 21), b = label(2 ** 21), c = label(0.25);
	keep.enter(new EventEmitter());
	for (const item of [a, b, c]) keep.touch(item);
	assert.equal(a.preventCleanup, false);
	assert.equal(b.preventCleanup, true);
	const foreign = {...label(), preventCleanup: true};
	for (const t of [undefined, foreign, {...label(), state: 'loading'}, label(0), label(-3),
		label(NaN), label(Infinity), label(4194305)]) keep.touch(t);
	assert.equal(keep.stats().bytes, 2097153);
	assert.equal(keep.stats().entries, 2);
	assert.equal(keep.stats().peakBytes, 4194304);
	keep.leave();
	assert.equal(foreign.preventCleanup, true);
});

test('pressure or context loss hands ownership back for the entire visit', () => {
	for (const event of ['criticalCleanupFailed', 'contextLost']) {
		const events = new EventEmitter(), keep = labelRetention();
		const a = label(), b = label();
		keep.touch(a);
		assert.equal(a.preventCleanup, false);
		keep.enter(events);
		keep.touch(a);
		events.emit('criticalCleanup');
		assert.equal(a.preventCleanup, true);
		events.emit(event);
		assert.equal(a.preventCleanup, false);
		keep.touch(b);
		assert.equal(b.preventCleanup, false);
		assert.equal(keep.stats().fallback, event);
		assert.equal(keep.stats().bytes, 0);
		keep.enter(events);
		keep.touch(b);
		assert.equal(b.preventCleanup, true);
		keep.leave();
		keep.leave();
		keep.touch(b);
		assert.equal(b.preventCleanup, false);
		assert.deepEqual(events.eventNames(), []);
	}
});

test('no retention without a pressure signal or on the control path', () => {
	const keep = labelRetention(), t = label();
	keep.enter({});
	keep.touch(t);
	assert.equal(t.preventCleanup, false);
	keep.enter(new EventEmitter());
	keep.touch(t);
	keep.enter(null);
	keep.touch(t);
	assert.equal(t.preventCleanup, false);
});

test('only the current bus can request a retry, after all protections have been released', () => {
	const keep = labelRetention(), a = new EventEmitter(), b = new EventEmitter();
	const entry = label();
	let attempts = 0;
	keep.enter(a, () => assert.fail('old request'));
	keep.touch(entry);
	keep.enter(b, () => {
		assert.equal(entry.preventCleanup, false);
		assert.equal(keep.stats().active, false);
		attempts++;
	});
	keep.touch(entry);
	a.emit('criticalCleanupFailed');
	assert.equal(entry.preventCleanup, true);
	b.emit('criticalCleanupFailed');
	b.emit('criticalCleanupFailed');
	assert.equal(attempts, 1);
	keep.enter(b, () => assert.fail('retry after context loss'));
	b.emit('contextLost');
	b.emit('criticalCleanupFailed');
	assert.deepEqual(b.eventNames(), []);
});
