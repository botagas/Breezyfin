import test from 'node:test';
import {strict as assert} from 'node:assert';
import {searchInput, searchKeys} from './search-input.mjs';

test('remote, direct typing, recent queries and pointer share one bounded session history', () => {
	let ui;
	const terms = [];
	const search = searchInput(data => { ui = data; }, term => terms.push(term));
	search.open();
	for (const key of [13, 39, 13, 40, 40, 40, 40, 39, 39, 39, 13]) search.key(key);
	assert.deepEqual(terms, ['ab']);
	assert.equal(ui, null);
	search.open();
	assert.equal(search.type('ArrowLeft'), false);
	for (const c of ['\u65e5', '\u672c', '\u{1d11e}', 'Backspace']) search.type(c);
	search.key(13);
	assert.equal(terms[1], '\u65e5\u672c');
	for (let i = 0; i < 10; i++) {
		search.open('title ' + i);
		search.key(13);
	}
	assert.equal(search.state().recent, 5);
	search.open();
	const {x, y} = searchKeys[41];
	search.point(x + 2, y + 2, true);
	assert.equal(terms.at(-1), 'title 8');
	assert.equal(search.state().recent, 5);
	search.reset();
	assert.equal(search.state().recent, 0);
	assert.equal(search.type('w'), false);
});

test('blank queries cannot navigate; Back consumes the overlay without forwarding a click', () => {
	const search = searchInput(() => {}, () => assert.fail('Navigation'));
	search.open();
	assert.equal(search.point(10, 10, true), true);
	search.type(' ');
	search.key(13);
	assert.ok(search.state().editing);
	for (let i = 0; i < 70; i++) search.type('x');
	assert.equal(search.state().length, 64);
	search.key(461);
	assert.equal(search.point(10, 10, true), false);
	assert.equal(search.state().length, 0);
	assert.equal(search.key(461), false);
});
