import test from 'node:test';
import {strict as assert} from 'node:assert';
import {collections, describe} from './collections.mjs';
import {choiceSheet} from './choice-sheet.mjs';

function example() {
	const commits = [];
	const sheet = choiceSheet(() => {});
	const rows = [{name: 'Next Up', items: [{title: 'North'}, {title: 'South'}, {title: 'Northern light'}]}];
	let pending;
	const request = {
		run: (_, read, done) => {
			pending = read(new AbortController().signal).then(done);
			return pending;
		}
	};
	const controls = collections({api: null, request, rows, sheet, commit: (grid, mode) => commits.push({grid, mode})});
	return {sheet, commits, controls, wait: () => pending};
}

test('type filtering replaces rather than stacks the active search', async () => {
	const {controls, commits, wait, sheet} = example();
	controls.open('search', {term: 'north'});
	await wait();
	const first = commits[0];
	assert.equal(first.mode, 'root');
	assert.equal(first.grid.items.length, 2);
	controls.options(first.grid.spec);
	for (const code of [40, 40, 40, 13]) sheet.key(code);
	await wait();
	assert.equal(commits[1].mode, 'replace');
	assert.equal(commits[1].grid.items.length, 0);
	assert.equal(commits[1].grid.spec.term, 'north');
	assert.equal(commits[1].grid.spec.filter, 'Series');
});

test('full Home rows use the selected section and optional integrations are not faked', async () => {
	const {controls, commits, wait} = example();
	controls.open('homeSection', {title: 'Next Up'});
	await wait();
	assert.equal(commits[0].grid.items.length, 3);
	controls.open('discovery');
	await wait();
	assert.equal(commits[1].grid.unavailable, true);
	assert.equal(commits[1].grid.items.length, 0);
});

test('calendar headings and requests use seven inclusive UTC dates anchored to the visit', () => {
	const page = describe('calendar', {anchor: '2026-12-30'});
	assert.equal(page.start, '2026-12-30');
	assert.equal(page.end, '2027-01-05');
	assert.equal(page.heading, 'Calendar   /   30/12/2026 to 05/01/2027');
	const next = describe('calendar', {...page, week: 1});
	assert.equal(next.start, '2027-01-06');
	assert.equal(next.end, '2027-01-12');
	assert.deepEqual(describe('calendar', {...next, week: 0}), {...page, week: 0});
	const leap = describe('calendar', {anchor: '2024-03-01', week: -1});
	assert.equal(leap.start, '2024-02-23');
	assert.equal(leap.end, '2024-02-29');
});

test('filter changes keep a library parent and replace the old heading', () => {
	const first = describe('library', {title: 'Cinema', parent: 'a', status: 'IsPlayed'});
	const next = describe('library', {...first, status: 'IsUnplayed'});
	assert.equal(next.parent, 'a');
	assert.equal(next.heading, 'Cinema   /   Unwatched');
	assert.equal(next.tab, 7);
});
