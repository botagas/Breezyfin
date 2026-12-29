import assert from 'node:assert/strict';
import test from 'node:test';
import {setImmediate} from 'node:timers';
import imageQueue from './imageQueue.mjs';

test('superseded queued and running images cannot replace newer cards', async t => {
	const finish = [];
	const previous = globalThis.window;
	globalThis.window = {Image: class {
		decode() {
			return new Promise(resolve => finish.push(resolve));
		}
	}};
	t.after(() => {
		if (previous === undefined) delete globalThis.window;
		else globalThis.window = previous;
	});
	const uploaded = [];
	const queue = imageQueue({
		policy: 'bounded', backend: 'webgl2', blobs: [new Blob(['fixture'])],
		cards: Array.from({length: 3}, () => ({node: {style: {}}})),
		tiles: [{}, {}, {}], now: () => 1,
		upload: slot => uploaded.push(slot)
	});
	for (const index of [0, 1, 2, 3, 5]) queue.request({index, source: 0});
	assert.equal(finish.length, 2);
	finish[0]();
	finish[1]();
	await new Promise(resolve => setImmediate(resolve));
	assert.deepEqual(uploaded, [1]);
	assert.equal(finish.length, 4);
	finish[2]();
	finish[3]();
	assert.deepEqual(await queue.drain(), {peak: 2, stale: 2});
	assert.deepEqual(uploaded, [1, 0, 2]);
	assert.equal(queue.rowReady(0), false);
	queue.dispose();
});
