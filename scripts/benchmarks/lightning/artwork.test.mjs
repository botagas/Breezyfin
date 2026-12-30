import {setImmediate} from 'node:timers';
import test from 'node:test';
import assert from 'node:assert/strict';
import {artworkPool} from './artwork.mjs';
import {bitmapHandoff} from './bitmap-handoff.mjs';
import {artworkPlatform} from './platform.mjs';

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

function taskQueue() {
	const tasks = new Set();
	return {
		setTimeout(fn) { tasks.add(fn); return fn; },
		clearTimeout(fn) { tasks.delete(fn); },
		get size() { return tasks.size; },
		run() {
			for (const fn of [...tasks]) {
				tasks.delete(fn);
				fn();
			}
		}
	};
}

test('movie input starts focus first and coalesces queued artwork across a reversal', async () => {
	const clock = taskQueue(), requests = [], ready = [];
	const pool = artworkPool(async path => {
		requests.push(path.split('?')[0]);
		return blob();
	}, id => ready.push(id), {clock, validate: async () => {}});
	pool.update(['a', 'b', 'c'].map(item), {defer: true});
	assert.deepEqual(requests, ['/a']);
	await flush();
	assert.deepEqual(ready, ['a']);
	assert.equal(clock.size, 1);
	assert.equal(pool.setCapacity(36), false);
	pool.update(['b', 'a', 'd'].map(item), {defer: true});
	assert.deepEqual(requests, ['/a', '/b']);
	assert.equal(clock.size, 1);
	clock.run();
	await flush();
	assert.deepEqual(requests, ['/a', '/b', '/d']);
	assert.deepEqual(ready, ['a', 'b', 'd']);
	assert.equal(pool.stats().pending, 0);
	assert.equal(pool.stats().ready, 3);
	pool.dispose();
});

test('a route change or dispose cancels queued starts without delaying the next route', async () => {
	const clock = taskQueue(), requests = [];
	const {pool} = setup(async path => {
		requests.push(path.split('?')[0]);
		return blob();
	}, {clock});
	pool.update(['a', 'b'].map(item), {defer: true});
	pool.update([item('details')]);
	assert.equal(clock.size, 0);
	assert.deepEqual(requests, ['/a', '/details']);
	await flush();
	pool.update(['details', 'c'].map(item), {defer: true});
	assert.equal(clock.size, 1);
	pool.dispose();
	assert.equal(clock.size, 0);
	clock.run();
	assert.deepEqual(requests, ['/a', '/details']);
});

test('deferred loading honors the parallel limit and drains the current wanted set', async () => {
	const clock = taskQueue(), jobs = [];
	const {pool} = setup(() => new Promise(resolve => jobs.push(resolve)), {clock, parallel: 2});
	pool.update(['a', 'b', 'c', 'd'].map(item), {defer: true});
	assert.equal(jobs.length, 1);
	clock.run();
	assert.equal(jobs.length, 2);
	jobs.shift()(blob());
	await flush();
	assert.equal(jobs.length, 2);
	while (jobs.length) {
		jobs.shift()(blob());
		await flush();
	}
	assert.equal(pool.stats().ready, 4);
	pool.dispose();
});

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

function bitmap(width = 400, height = 600) {
	return {width, height, closed: 0, close() { this.closed++; }};
}

test('only the first matching uncropped request takes ownership of the prepared bitmap', async () => {
	const source = blob(), prepared = bitmap();
	const handoff = bitmapHandoff(async (value, options) => {
		assert.equal(value, source);
		assert.deepEqual(options, {premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none', imageOrientation: 'none'});
		return prepared;
	});
	const {pool} = setup(async () => source, {handoff, validate: assert.fail});
	class Base {
		async fetch(path) { return 'fetch:' + path; }
		async createImage(...args) { return args; }
	}
	const Adapter = artworkPlatform(Base, null, (path, compatible) => handoff.take(path, compatible));
	const renderer = new Adapter();
	pool.update([item('a')]);
	await flush();
	const url = pool.url('a');
	assert.deepEqual(await renderer.loadImage(url, false), [source, false, null, null, null, null]);
	assert.deepEqual(await renderer.loadImage(url, true, 0, 0, 3, 4), [source, true, 0, 0, 3, 4]);
	const first = renderer.loadImage(url, true);
	const second = renderer.loadImage(url, true);
	assert.deepEqual(await first, {data: prepared, premultiplied: true});
	assert.deepEqual(await second, [source, true, null, null, null, null]);
	assert.equal(handoff.stats().transferred, 1);
	assert.equal(handoff.stats().bytes, 0);
	pool.dispose();
	assert.equal(prepared.closed, 0);
	assert.equal((await renderer.loadImage(url, true))[0], 'fetch:' + url);
});

test('memory keys skip object URLs and never resolve a previous pool entry', async () => {
	let handoff = bitmapHandoff(async () => bitmap());
	const files = [blob(), blob(3), blob(4)];
	const Adapter = artworkPlatform(class {
		fetch() { assert.fail('memory keys must not be fetched'); }
		loadImage() { assert.fail('memory keys must not become package paths'); }
		async createImage(source) { return {data: source}; }
	}, null, (path, compatible) => handoff.take(path, compatible));
	const renderer = new Adapter();
	const create = () => setup(async () => files.shift(), {handoff, handles: true, maxEntries: 1,
		create: assert.fail, revoke: assert.fail, validate: assert.fail}).pool;
	const first = create();
	first.update([item('private-id')]);
	await flush();
	const key = first.url('private-id');
	assert.ok(key && !key.includes('private-id') && !key.startsWith('blob:'));
	assert.equal((await renderer.loadImage(key, true)).data.width, 400);
	assert.equal((await renderer.loadImage(key, true)).data.size, 2);
	first.update([item('other')]);
	await flush();
	assert.notEqual(key, first.url('other'));
	await assert.rejects(renderer.loadImage(key, true), /expired/i);
	const previous = first.url('other');
	first.dispose();
	assert.equal(handoff.stats().sources, 0);
	handoff = bitmapHandoff(async () => bitmap());
	const second = create();
	second.update([item('private-id')]);
	await flush();
	assert.notEqual(second.url('private-id'), key);
	await assert.rejects(renderer.loadImage(previous, true), /expired/i);
	assert.equal((await renderer.loadImage(second.url('private-id'), false)).data.size, 4);
	second.dispose();
});

test('memory mode creates a real URL only for validation fallback', async () => {
	const handoff = bitmapHandoff(async () => { throw Error('unsupported'); });
	const seen = [];
	const {pool, released} = setup(async () => blob(), {handoff, handles: true, validate: async url => {
		seen.push(url);
		if (seen.length === 1) throw Error('broken');
	}});
	pool.update([item('a')]);
	await flush();
	assert.deepEqual(seen, ['blob:1', 'blob:2']);
	assert.equal(pool.url('a'), 'blob:2');
	pool.dispose();
	assert.deepEqual(released, seen);
});

test('sign-out during preparation closes late bitmaps without creating a key or a fallback URL', async () => {
	for (const result of [bitmap(), null]) {
		let finish;
		const handoff = bitmapHandoff(() => new Promise(resolve => { finish = resolve; }));
		const {pool, rendered, released} = setup(async () => blob(), {handoff, handles: true});
		pool.update([item('a')]);
		await flush();
		pool.dispose();
		finish(result);
		await flush();
		if (result) assert.equal(result.closed, 1);
		assert.equal(rendered(), 0);
		assert.equal(pool.stats().keys, 0);
		assert.equal(pool.stats().pending, 0);
		assert.equal(handoff.stats().sources, 0);
		assert.deepEqual(released, []);
	}
});

test('a late bitmap cannot replace a new request for the same card after cancellation', async () => {
	const jobs = [], old = bitmap(), current = bitmap();
	const handoff = bitmapHandoff(() => new Promise(resolve => jobs.push(resolve)));
	const {pool, released} = setup(async () => blob(), {handoff});
	pool.update([item('a')]);
	await flush();
	pool.update([]);
	pool.update([item('a')]);
	jobs[0](old);
	await flush();
	assert.equal(old.closed, 1);
	assert.deepEqual(released, ['blob:1']);
	assert.equal(handoff.take('blob:1', true), undefined);
	jobs[1](current);
	await flush();
	assert.equal(pool.url('a'), 'blob:2');
	pool.update([]);
	assert.equal(current.closed, 1);
	assert.ok(handoff.take('blob:2', true).blob);
	pool.dispose();
	assert.equal(handoff.stats().sources, 0);
	assert.equal(current.closed, 1);
});

test('the staging limits release oldest and oversized images without losing the source', async () => {
	for (const [size, count, retained] of [[100, 8, 6], [1024, 3, 2], [1500, 1, 0]]) {
		const images = [];
		const handoff = bitmapHandoff(async () => {
			const next = bitmap(size, size);
			images.push(next);
			return next;
		});
		const {pool} = setup(async () => blob(), {handoff});
		pool.update(Array.from({length: count}, (_, i) => item(String(i))));
		await flush();
		assert.equal(handoff.stats().waiting, retained);
		assert.equal(handoff.stats().bytes, retained * size * size * 4);
		assert.ok(handoff.stats().peakBytes <= 8388608);
		assert.equal(images[0].closed, 1);
		assert.ok(handoff.take(pool.url('0'), true).blob);
		pool.dispose();
		pool.dispose();
		assert.ok(images.every(img => img.closed === 1));
		assert.equal(handoff.stats().bytes, 0);
		assert.equal(handoff.stats().sources, 0);
	}
});

test('failed or unavailable bitmap preparation retains validation, format retry and LRU cleanup', async () => {
	for (const decode of [null, async () => { throw Error('unsupported'); }]) {
		const handoff = bitmapHandoff(decode);
		const {pool, released} = setup(async () => blob(), {handoff, maxEntries: 1, validate: async url => {
			if (url === 'blob:1') throw Error('broken WebP');
		}});
		pool.update([item('a')]);
		await flush();
		assert.equal(pool.url('a'), 'blob:2');
		assert.equal(handoff.stats().fallback, decode ? 2 : 0);
		pool.update([item('b')]);
		await flush();
		assert.equal(handoff.take('blob:2', true), undefined);
		assert.deepEqual(released, ['blob:1', 'blob:2']);
		assert.equal(pool.stats().evictions, 1);
		pool.dispose();
	}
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

test('a 12-card window can cross the 84-entry ceiling and reverse without losing pinned images', async () => {
	const {pool, released} = setup(async () => blob(), {maxEntries: 84});
	const items = Array.from({length: 120}, (_, i) => item(String(i)));
	const starts = Array.from({length: 37}, (_, i) => 3 * i);
	for (const first of [...starts, ...starts.slice(0, -1).reverse()]) {
		const visible = items.slice(first, first + 12);
		pool.update(visible);
		await flush();
		const {entries, bytes, pending, ready} = pool.stats();
		assert.ok(entries <= 84);
		assert.equal(bytes, entries * 2);
		assert.equal(pending, 0);
		assert.equal(ready, 12);
		assert.ok(visible.every(({id}) => pool.url(id) && !released.includes(pool.url(id))));
	}
	// Only the first 36 images need a second fetch after reversal.
	assert.equal(pool.stats().requests, 120 + 36);
	assert.equal(pool.stats().evictions, 72);
	assert.equal(released.length, 72);
	pool.dispose();
	assert.equal(pool.stats().entries, 0);
	assert.equal(released.length, 156);
	assert.equal(new Set(released).size, released.length);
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
