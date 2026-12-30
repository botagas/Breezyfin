import assert from 'node:assert/strict';
import test from 'node:test';
import {bitmapHandoff} from './bitmap-handoff.mjs';
import {artworkPlatform} from './platform.mjs';
import {posterCrop, posterInset} from './poster-crop.mjs';

function bitmap(id, width = 400, height = 600) {
	return {id, width, height, closed: 0, close() { this.closed++; }};
}

function surface(width, height) {
	let image;
	const context = {
		drawImage(input, ...coords) { image = {input, coords}; }
	};
	return {
		width, height,
		getContext: () => context,
		transferToImageBitmap() {
			return {...bitmap(image.input.id, this.width, this.height), coords: image.coords};
		}
	};
}

test('a centered landscape window keeps a sampling margin without resizing or shifting odd posters', () => {
	assert.equal(posterInset(400, 600), 186);
	for (const [width, height] of [[400, 601], [400, 575], [359, 561], [400, 566]]) {
		const inset = posterInset(width, height), rows = height - inset * 2;
		assert.ok(rows >= width * 318 / 566 + 2 && rows < width * 318 / 566 + 4);
		assert.equal(inset + rows / 2, height / 2);
	}
	for (const size of [[0, 600], [400, 0], [400, 225], [960, 540], [800, 1200], [NaN, 600]]) {
		assert.equal(posterInset(...size), 0);
	}
});

test('queued uploads own separate bitmaps after surface reuse and disposal', () => {
	let created = 0;
	const crop = posterCrop((...size) => { created++; return surface(...size); });
	const a = bitmap(1), b = bitmap(2, 400, 601);
	const first = crop.apply(a), second = crop.apply(b);
	assert.deepEqual(first.coords, [0, 186, 400, 228, 0, 0, 400, 228]);
	assert.deepEqual([first.id, second.id, first.height, second.height], [1, 2, 228, 227]);
	assert.deepEqual([a.closed, b.closed, first.closed, second.closed], [1, 1, 0, 0]);
	assert.equal(created, 1);
	assert.equal(crop.stats().saved, 400 * (372 + 374) * 4);
	crop.release();
	crop.apply(bitmap(3));
	assert.equal(created, 2);
	crop.dispose();
	const late = bitmap(4);
	assert.equal(crop.apply(late), late);
	assert.equal(late.closed, 0);
	assert.equal(first.closed, 0);
});

test('a late decode cannot recreate a released surface when the grid is hidden', () => {
	let active = true;
	const crop = posterCrop(surface, () => active);
	crop.apply(bitmap(1));
	active = false;
	crop.release();
	const late = bitmap(2);
	assert.equal(crop.apply(late), late);
	assert.equal(crop.stats().cropped, 1);
	active = true;
	assert.equal(crop.apply(late).height, 228);
});

test('unavailable, lost and failed surfaces fall back once without closing the original', () => {
	const invalid = bitmap('empty', 0, 0);
	for (const create of [() => { throw Error('unsupported'); }, () => ({getContext: () => null}),
		() => ({getContext: () => ({isContextLost: () => true})}),
		() => ({...surface(400, 228), transferToImageBitmap() { throw Error('lost'); }}),
		() => ({...surface(400, 228), transferToImageBitmap: () => ({})}),
		() => ({...surface(400, 228), transferToImageBitmap: () => invalid})]) {
		const crop = posterCrop(create);
		const original = bitmap(1);
		assert.equal(crop.apply(original), original);
		assert.equal(crop.apply(original), original);
		assert.equal(original.closed, 0);
		assert.equal(crop.stats().failures, 1);
		assert.equal(crop.stats().disabled, true);
	}
	assert.equal(invalid.closed, 1);
});

test('only matching grid loads crop, including a re-decode after texture eviction', async () => {
	const crop = posterCrop(surface);
	const handoff = bitmapHandoff(async () => bitmap('unused'), crop);
	const Adapter = artworkPlatform(class {
		async createImage(source, premultiplied) { return {data: bitmap(source), premultiplied}; }
	}, null, (key, compatible) => handoff.take(key, compatible));
	const renderer = new Adapter();
	handoff.publish('bf-art:1', 'blob', bitmap('poster'), true);
	handoff.publish('bf-art:2', 'other', bitmap('hero'));
	assert.equal((await renderer.loadImage('bf-art:1', false)).data.height, 600);
	assert.equal((await renderer.loadImage('bf-art:1', true, 0, 0, 6, 8)).data.height, 600);
	assert.equal((await renderer.loadImage('bf-art:2', true)).data.height, 600);
	const initial = await renderer.loadImage('bf-art:1', true);
	const reload = await renderer.loadImage('bf-art:1', true);
	assert.deepEqual([initial.data.id, reload.data.id], ['poster', 'blob']);
	assert.equal(initial.data.height, 228);
	assert.equal(reload.data.height, 228);
	assert.equal(reload.premultiplied, true);
	assert.equal(crop.stats().cropped, 2);
	assert.equal(handoff.stats().bytes, 0);
});
