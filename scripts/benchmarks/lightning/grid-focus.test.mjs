import test from 'node:test';
import {strict as assert} from 'node:assert';
import {gridFocus, gridAction} from './grid-focus.mjs';
import {library} from './model.mjs';

const fixture = length => {
	const items = Array.from({length}, (_, id) => ({id}));
	const model = library(items, true);
	return {focus: gridFocus({items, model}, 2), model};
};

test('a short last row is reachable from any column; Back first restores content', () => {
	const {model, focus} = fixture(4);
	for (const code of [39, 39, 40]) focus.key(code);
	assert.equal(model.state().index, 3);
	focus.key(38);
	focus.key(38);
	assert.equal(focus.focused, gridAction);
	focus.key(38);
	assert.equal(focus.focused, 2);
	focus.key(37);
	assert.equal(focus.focused, 1);
	focus.key(40);
	assert.equal(focus.focused, gridAction);
	assert.equal(focus.key(461), true);
	assert.equal(focus.focused, -1);
	assert.equal(focus.key(461), false);
});

test('empty content keeps the action usable and has no hidden card targets', () => {
	const {focus} = fixture(0);
	assert.equal(focus.focused, gridAction);
	assert.equal(focus.point(55, 279), false);
	assert.ok(focus.point(523, 67));
	assert.equal(focus.focused, 0);
	assert.ok(focus.point(1666, 203));
	assert.equal(focus.focused, gridAction);
	assert.equal(focus.key(27), false);
});
