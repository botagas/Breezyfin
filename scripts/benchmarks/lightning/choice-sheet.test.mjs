import test from 'node:test';
import {strict as assert} from 'node:assert';
import {choiceSheet} from './choice-sheet.mjs';

function fixture() {
	let view;
	const sheet = choiceSheet(state => { view = state; });
	const picked = [];
	const rows = Array.from({length: 21}, (_, i) => ({label: '#' + i, run: () => picked.push(i)}));
	return {sheet, picked, rows, view: () => view};
}

test('drawer keeps the active row in eight slots and restores its parent after a child', () => {
	const {sheet, rows, picked, view} = fixture();
	sheet.open('a', 'Root', rows, {index: 17});
	assert.equal(view().first, 10);
	sheet.key(40);
	assert.equal(view().rows.length, 8);
	assert.equal(view().rows[7], rows[18]);
	sheet.open('b', 'Picker', [], {child: true});
	assert.equal(view().index, 0);
	sheet.key(461);
	assert.equal(sheet.index, 18);
	sheet.key(13);
	assert.deepEqual(picked, [18]);
	assert.equal(view(), null);
	assert.equal(sheet.key(13), false);
});

test('pointer can page through long lists; moving over a gap cannot trigger the setting', () => {
	const {sheet, rows, picked, view} = fixture();
	sheet.open('a', 'Root', rows);
	for (let n = 0; n < 3; n++) sheet.point(1800, 960, true);
	assert.equal(view().index, 20);
	sheet.point(1716, 960, true);
	assert.equal(view().index, 12);
	sheet.point(1458, 283, true);
	assert.deepEqual(picked, []);
	sheet.point(1458, 232, false);
	assert.deepEqual(picked, []);
	sheet.point(1458, 232, true);
	assert.deepEqual(picked, [12]);
	sheet.open('test', 'Root', rows);
	sheet.point(1780, 140, true);
	assert.equal(sheet.name, '');
	assert.deepEqual(picked, [12]);
});

test('the drawer consumes outside clicks and Back without forwarding to the origin', () => {
	const {sheet, rows, picked} = fixture();
	sheet.open('pick', 'Picker', rows);
	assert.equal(sheet.point(90, 90, true), true);
	assert.equal(sheet.point(90, 90, true), false);
	sheet.open('pick', 'Picker', [{label: 'Open', keep: true, run: () => sheet.open('inner', 'Inner', rows, {child: true})}]);
	sheet.key(13);
	assert.equal(sheet.name, 'inner');
	sheet.key(37);
	assert.equal(sheet.name, 'pick');
	sheet.key(27);
	assert.equal(sheet.name, '');
	assert.deepEqual(picked, []);
});
