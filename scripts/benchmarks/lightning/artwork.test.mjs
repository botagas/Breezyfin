import {setImmediate} from 'node:timers';
import test from 'node:test';
import assert from 'node:assert/strict';
import {artworkPool} from './artwork.mjs';

const item = id => ({id, paths: ['/' + id + '?width=400']});
const flush = () => new Promise(resolve => setImmediate(resolve));
const blob = (size = 2) => new Blob(['x'.repeat(size)], {type: 'image/jpeg'});
function setup(request, extra) {
	let rendered = 0, serial = 0;
	const released = [];
	const pool = artworkPool(request, () => rendered++, {
		create: () => 'blob:' + ++serial, revoke: url => released.push(url), validate: async () => {}, ...extra
	});
	return {pool, released, rendered: () => rendered};
}

test('recycled cards cannot be filled by a late network response or completed decode', async () => {
	const jobs = [], decodes = [];
	const {pool, rendered, released} = setup((path, signal) =>
		new Promise(resolve => jobs.push({path, resolve, signal})), {
		parallel: 2, validate: () => new Promise(resolve => decodes.push(resolve))
	});
	pool.update(['a', 'b', 'c'].map(item));
	assert.equal(jobs.length, 2);
	jobs[0].resolve(blob());
	await flush();
	pool.update([item('c')]);
	assert.ok(jobs.every(job => job.signal.aborted));
	decodes[0]();
	jobs[1].resolve(blob());
	await flush();
	assert.deepEqual(released, ['blob:1']);
	assert.equal(rendered(), 0);
	assert.equal(pool.url('a'), '');
	assert.equal(jobs.length, 3);
	jobs[2].resolve(blob());
	await flush();
	decodes[1]();
	await flush();
	assert.equal(rendered(), 1);
	assert.equal(pool.url('c'), 'blob:2');
	pool.dispose();
	assert.deepEqual(released, ['blob:1', 'blob:2']);
});

test('LRU keeps active artwork, respects byte and entry limits, releases on dispose', async () => {
	const {pool, released} = setup(async () => blob(), {maxEntries: 3, maxBytes: 4});
	pool.update(['a', 'b'].map(item));
	await flush();
	pool.update(['a', 'c'].map(item));
	await flush();
	assert.equal(pool.url('b'), '');
	assert.equal(pool.url('a'), 'blob:1');
	assert.equal(pool.stats().bytes, 4);
	assert.equal(pool.stats().evictions, 1);
	pool.update([]);
	pool.update([item('a')]);
	assert.equal(pool.stats().hits, 1);
	pool.dispose();
	pool.dispose();
	assert.equal(new Set(released).size, 3);
	assert.equal(released.length, 3);
	assert.equal(pool.stats().bytes, 0);
});

test('a failed WebP decode falls back without leaking the failed URL', async () => {
	const requests = [];
	const {pool, released} = setup(async path => {
		requests.push(path);
		return blob();
	}, {validate: async url => { if (url === 'blob:1') throw Error('unreadable'); }});
	pool.update([item('a')]);
	await flush();
	assert.deepEqual(requests, ['/a?width=400&format=Webp', '/a?width=400']);
	assert.deepEqual(released, ['blob:1']);
	assert.equal(pool.url('a'), 'blob:2');
	pool.dispose();
});

test('an oversized image stays on the placeholder, without retrying every paint', async () => {
	const {pool} = setup(async () => blob(10), {maxBytes: 4});
	pool.update([item('x')]);
	await flush();
	pool.update([item('x')]);
	await flush();
	assert.equal(pool.stats().failures, 1);
	assert.equal(pool.stats().requests, 2);
	assert.equal(pool.stats().entries, 0);
	pool.dispose();
});

test('file app passes object URLs unchanged and delegates packaged artwork to Lightning', async () => {
	const {artworkPlatform} = await import('./platform.mjs');
	class Base {
		loadImage(src) { return 'default:' + src; }
		async fetch(src) { return 'raw:' + src; }
		createImage(...values) { return values; }
	}
	const Adapter = artworkPlatform(Base);
	const platform = new Adapter();
	assert.deepEqual(await platform.loadImage('blob:file:///id', true),
		['raw:blob:file:///id', true, null, null, null, null]);
	assert.deepEqual(await platform.loadImage('blob:null/id', false, 1, 2, 3, 4),
		['raw:blob:null/id', false, 1, 2, 3, 4]);
	assert.equal(platform.loadImage('icon.png'), 'default:icon.png');
	assert.equal(platform.loadImage('data:image/jpeg;base64,AB'), 'default:data:image/jpeg;base64,AB');
});

test('load acknowledgement belongs to the current card slot and URL, not a prior render', async () => {
	const {textureTracker} = await import('./textures.mjs');
	const textures = textureTracker();
	textures.bind(4, 'blob:one');
	textures.loaded(4, 'blob:one');
	assert.equal(textures.has(4, 'blob:one'), true);
	textures.bind(4, 'blob:two');
	textures.loaded(4, 'blob:one');
	assert.equal(textures.has(4, 'blob:two'), false);
	assert.equal(textures.has(4, 'blob:one'), false);
	textures.loaded(4, 'blob:two');
	assert.equal(textures.has(4, 'blob:two'), true);
	textures.clear();
	assert.equal(textures.has(4, 'blob:two'), false);
});

test('Changing the revisit budget respects pinned assets, bytes, in-flight work and disposal', async () => {
	const {pool, released} = setup(async () => blob(), {maxEntries: 2, maxBytes: 6});
	pool.update([item('a'), item('b')]);
	assert.equal(pool.setCapacity(84), false);
	await flush();
	assert.equal(pool.setCapacity(1), false);
	assert.ok(pool.setCapacity(84));
	pool.update([item('c'), item('d')]);
	await flush();
	assert.equal(pool.stats().entries, 3);
	assert.equal(pool.stats().bytes, 6);
	assert.equal(pool.setCapacity(85), false);
	assert.equal(pool.setCapacity(2.5), false);
	assert.ok(pool.setCapacity(2));
	assert.equal(pool.stats().entries, 2);
	assert.equal(pool.stats().maxEntries, 2);
	assert.equal(pool.stats().ready, 2);
	assert.ok(pool.url('c') && pool.url('d'));
	assert.equal(released.length, 2);
	pool.dispose();
	assert.equal(pool.setCapacity(36), false);
	assert.equal(new Set(released).size, 4);
});
