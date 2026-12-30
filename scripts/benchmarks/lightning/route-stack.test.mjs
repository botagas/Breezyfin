import test from 'node:test';
import {strict as assert} from 'node:assert';
import {routeStack} from './route-stack.mjs';

test('a visit preserves card and cast focus, then disposes only unreachable pages', () => {
	const stack = routeStack();
	const released = [];
	const rows = n => ({route: 'favorites', grid: {index: n, dispose() { released.push(n); }}});
	const first = stack.enter(rows(9));
	const detail = stack.enter({route: 'details', model: {person: 4}});
	stack.enter(rows(1));
	stack.enter(rows(2), 'replace');
	assert.equal(stack.back(), detail);
	assert.equal(stack.back(), first);
	assert.deepEqual(released, [1, 2]);
	stack.enter(rows(3), 'root');
	assert.deepEqual(released, [1, 2, 9]);
	stack.clear();
	assert.equal(stack.back().route, 'home');
	assert.deepEqual(released, [1, 2, 9, 3]);
});

test('a long chain of related titles keeps the six most recent visits and Home', () => {
	const stack = routeStack();
	let released = 0;
	for (let i = 0; i < 50; i++) stack.enter({route: 'similar', grid: {dispose() { released++; }}});
	assert.equal(released, 44);
	stack.enter({route: 'home'});
	assert.equal(released, 50);
	assert.equal(stack.current().route, 'home');
});
