import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as flush} from 'node:timers/promises';
import {posterLayer, cover, decodePoster} from './poster-layer.mjs';
import {uploadPoster} from './poster-array.mjs';
import {textureTracker} from './textures.mjs';

function fixture(t) {
	const canvas = Object.assign(new EventTarget(), {style: {}, setAttribute() {}, remove() { this.removed = true; }});
	globalThis.document = Object.assign(new EventTarget(), {createElement: () => canvas});
	globalThis.window = new EventTarget();
	const textures = textureTracker(), jobs = [], uploads = [], draws = [];
	let generation = 0, destroyed = 0;
	const layer = posterLayer({appendChild() {}}, textures, {
		create() {
			const id = ++generation;
			return {
				upload(index, bitmap) { uploads.push([id, index, bitmap.url]); },
				draw(cards, offset, border) { draws.push([[...cards], offset, border]); },
				destroy() { destroyed++; }
			};
		},
		decode: url => new Promise((resolve, reject) => {
			const bitmap = {url, closed: 0, close() { this.closed++; }};
			jobs.push({bitmap, finish: () => resolve(bitmap), reject});
		})
	});
	t.after(() => {
		layer.dispose();
		delete globalThis.document;
		delete globalThis.window;
		assert.ok(canvas.removed);
		assert.equal(destroyed, 1);
	});
	function bind(index, url) {
		textures.bind(index, url);
		layer.shown(index, Boolean(url));
		layer.art(index, url);
	}
	return {textures, layer, canvas, jobs, bind, uploads, draws};
}

test('center crops portrait, wide and matching images without stretching', () => {
	assert.deepEqual(cover(400, 600), [0, 187, 400, 225]);
	assert.deepEqual(cover(600, 225), [100, 0, 400, 225]);
	assert.deepEqual(cover(1280, 720), [0, 0, 1280, 720]);
});

test('only scaling creates a bitmap; a direct crop resets offsets even after upload failure', async t => {
	let resized = 0, closed = 0;
	globalThis.window = {};
	t.after(() => { delete globalThis.window; });
	window.Image = class {
		async decode() {
			this.naturalWidth = this.src === 'small' ? 200 : 400;
			this.naturalHeight = 600;
		}
	};
	window.createImageBitmap = async (image, x, y, w, h, options) => {
		resized++;
		assert.equal(image.src, 'small');
		assert.deepEqual([x, y, w, h], [0, 243, 200, 113]);
		assert.deepEqual(options, {resizeWidth: 400, resizeHeight: 225});
		return {close() { closed++; }};
	};
	const direct = await decodePoster('portrait');
	const offsets = [];
	const gl = {
		UNPACK_SKIP_ROWS: 1,
		pixelStorei: (key, value) => offsets.push([key, value]),
		texSubImage3D(...args) {
			assert.equal(args[4], 5);
			assert.equal(args.at(-1), direct.source);
			throw Error('upload failed');
		}
	};
	assert.throws(() => uploadPoster(gl, 5, direct), /upload failed/);
	assert.deepEqual(offsets, [[1, 187], [1, 0]]);
	assert.equal(resized, 0);
	const scaled = await decodePoster('small');
	assert.equal(resized, 1);
	scaled.close();
	assert.equal(closed, 1);
});

test('one synchronous layout submits one draw; replaced artwork cannot reach the GPU', async t => {
	const {bind, layer, textures, jobs, uploads, draws} = fixture(t);
	bind(0, 'old');
	layer.x(0, 24);
	layer.y(0, 591);
	layer.offset(-342);
	layer.border('#123456');
	bind(0, 'new');
	await flush();
	assert.equal(draws.length, 1);
	assert.deepEqual(draws[0][0].slice(0, 3), [24, 591, 1]);
	assert.deepEqual(draws[0].slice(1), [-342, 0x123456]);
	jobs[1].finish();
	jobs[0].finish();
	await flush();
	assert.equal(draws.at(-1)[0][2], 2);
	assert.ok(textures.has(0, 'new'));
	assert.deepEqual(uploads, [[1, 0, 'new']]);
	assert.deepEqual(jobs.map(j => j.bitmap.closed), [1, 1]);
	bind(0, '');
	await flush();
	assert.equal(draws.at(-1)[0][2], 0);
});

test('only three decodes run at once and queued slots keep only the latest assignment', async t => {
	const {jobs, bind, textures} = fixture(t);
	for (let i = 0; i < 12; i++) bind(i, String(i));
	bind(3, 'replacement');
	bind(7, '');
	assert.equal(jobs.length, 3);
	assert.equal(textures.memory().pending, 8);
	document.hidden = true;
	jobs[0].reject(Error('decode failed'));
	await flush();
	assert.equal(textures.errors, 1);
	assert.equal(jobs.length, 3);
	document.hidden = false;
	document.dispatchEvent(new Event('visibilitychange'));
	for (let i = 1; i < jobs.length; i++) {
		assert.ok(textures.memory().busy <= 3);
		jobs[i].finish();
		await flush();
	}
	assert.equal(jobs.length, 11);
	assert.equal(textures.memory().busy, 0);
	assert.ok(textures.has(3, 'replacement'));
	assert.ok(!jobs.some(j => ['3', '7'].includes(j.bitmap.url)));
});

test('context restoration repopulates only current bindings; page exit discards late uploads', async t => {
	const {canvas, bind, textures, jobs, uploads} = fixture(t);
	bind(0, 'retained');
	bind(1, 'departed');
	jobs[0].finish();
	await flush();
	assert.ok(textures.has(0, 'retained'));
	assert.equal(canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true})), false);
	assert.equal(textures.memory().textureBytes, 0);
	assert.equal(textures.has(0, 'retained'), false);
	bind(1, 'fresh');
	canvas.dispatchEvent(new Event('webglcontextrestored'));
	jobs[1].finish();
	jobs[2].finish();
	jobs[3].finish();
	await flush();
	assert.deepEqual(uploads, [[1, 0, 'retained'], [2, 0, 'retained'], [2, 1, 'fresh']]);
	assert.equal(textures.memory().discarded, 1);
	assert.ok(textures.has(0, 'retained'));
	assert.ok(textures.has(1, 'fresh'));
	bind(2, 'late');
	window.dispatchEvent(new Event('pagehide'));
	jobs[4].finish();
	await flush();
	assert.ok(jobs.every(job => job.bitmap.closed === 1));
	assert.equal(uploads.length, 3);
	assert.equal(textures.has(1, 'fresh'), false);
	assert.equal(textures.memory().textureBytes, 0);
});
