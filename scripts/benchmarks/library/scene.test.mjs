import test from 'node:test';
import assert from 'node:assert/strict';
import {start, slots} from './scene.mjs';
import {capture} from './capture.mjs';

test('a recycled scene binds the selected row to the requested position and stays in range', async t => {
	const saved = new Map();
	const stub = (key, value) => {
		saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
		globalThis[key] = value;
	};
	t.after(() => {
		for (const [key, prior] of saved) {
			if (prior) Object.defineProperty(globalThis, key, prior);
			else delete globalThis[key];
		}
	});
	let receive;
	stub('window', {parent: {}, requestAnimationFrame: callback => callback(), addEventListener: (_, listener) => { receive = listener; }});
	stub('document', {querySelector: () => ({width: 1920, height: 829})});
	const messages = [], draws = [];
	const port = {postMessage: message => messages.push(message)};
	start(async () => (...args) => draws.push(args));
	await receive({source: window.parent, ports: [port], data: {items: Array(42)}});
	const move = (key, y, expected) => {
		port.onmessage({data: {key, y, seq: messages.length}});
		assert.equal(messages.at(-1).index, expected);
		const [base, offset, index] = draws.at(-1);
		assert.ok(base >= 0 && base + slots.length <= 42);
		assert.ok(index >= base && index < base + slots.length);
		assert.equal(offset + Math.floor((index - base) / 3) * 591, y);
	};
	move(37, 0, 0);
	move(39, 0, 1);
	move(39, 0, 2);
	move(39, 0, 2);
	for (let row = 1; row <= 13; row++) move(40, 250, row * 3 + 2);
	move(40, 250, 41);
	for (let row = 12; row >= 0; row--) move(38, 0, row * 3 + 2);
	move(37, 0, 1);
	move(37, 0, 0);
	for (let row = 1; row <= 13; row++) move(40, 250, row * 3);
	move(40, 250, 39);
	port.onmessage({data: {index: 33, y: 120}});
	assert.equal(draws.at(-1)[2], 33);
	assert.equal(messages.at(-1).index, 39);
});

test('capture refuses an inactive session before navigation', async t => {
	const saved = globalThis.document;
	t.after(() => {
		if (saved) globalThis.document = saved;
		else delete globalThis.document;
	});
	globalThis.document = {createElement: () => ({getContext: () => ({})})};
	await assert.rejects(capture({active: () => false, key: assert.fail}), /inactive grid/);
});
