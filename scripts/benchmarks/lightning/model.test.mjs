import test from 'node:test';
import assert from 'node:assert/strict';
import {library, snapshot, hit, pitch, slotCount, top} from './model.mjs';

test('page window follows the 24-step TV route and Back retains selection', () => {
	const model = library(Array(42));
	for (let i = 1; i <= 24; i++) {
		model.key(i <= 12 ? 40 : 38);
		const state = model.state();
		const expected = Math.min(i, 24 - i) * 3;
		assert.equal(state.index, expected);
		assert.ok(state.index < state.limit);
		assert.ok(state.index >= model.base(state.target));
		assert.ok(state.index < model.base(state.target) + slotCount);
		assert.equal(state.target, expected / 3 * pitch - (i <= 12 ? 250 : 0));
		model.key(13);
		model.key(40);
		assert.equal(model.state().details, true);
		assert.equal(model.key(461), true);
		assert.deepEqual(model.state(), state);
	}
	assert.equal(model.state().limit, 42);
	assert.equal(model.key(461), false);
});

test('directional navigation cannot wrap or enter a missing card', () => {
	const model = library(Array(5));
	for (const [key, index] of [[37, 0], [38, 0], [39, 1], [39, 2], [39, 2], [40, 2], [37, 1], [40, 4], [39, 4]]) {
		model.key(key);
		assert.equal(model.state().index, index);
	}
	assert.equal(model.select(-1), false);
	assert.equal(model.select(5), false);
});

test('pointer excludes gaps and header, and resolves a scrolled card', () => {
	assert.equal(hit(24, top - 1, 0, 42), -1);
	assert.equal(hit(610, top, 0, 42), -1);
	assert.equal(hit(24, top + 510, 0, 42), -1);
	assert.equal(hit(700, top + 250, pitch - 250, 42), 4);
	assert.equal(hit(700, top + 250, pitch - 250, 4), -1);
});

test('fixture rejects remote sources and oversized imports, retaining display fields only', () => {
	const item = {src: 'data:image/jpeg;base64,AA==', title: 'Sample', meta: '2026', badge: ''};
	assert.deepEqual(snapshot([{...item, privateField: 1}]), [item]);
	assert.throws(() => snapshot([{...item, src: 'https://example.invalid'}]));
	assert.throws(() => snapshot(Array(121).fill(item)));
	assert.throws(() => snapshot([]));
});
