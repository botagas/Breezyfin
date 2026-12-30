import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';

async function silentClip(page) {
	const bytes = await page.evaluate(async () => {
		const canvas = document.createElement('canvas');
		canvas.width = 160;
		canvas.height = 90;
		const ctx = canvas.getContext('2d');
		const stream = canvas.captureStream(12);
		const recorder = new window.MediaRecorder(stream, {mimeType: 'video/webm;codecs=vp8'});
		const chunks = [];
		recorder.ondataavailable = event => chunks.push(event.data);
		const done = new Promise(resolve => { recorder.onstop = resolve; });
		recorder.start();
		for (let i = 0; i < 20; i++) {
			ctx.fillStyle = i % 2 ? '#139968' : '#139d68';
			ctx.fillRect(0, 0, canvas.width, canvas.height);
			await new Promise(resolve => setTimeout(resolve, 100));
		}
		recorder.stop();
		await done;
		for (const track of stream.getTracks()) track.stop();
		return [...new Uint8Array(await new Blob(chunks).arrayBuffer())];
	});
	let reads = 0;
	await page.route('https://test.invalid/Videos/**', async route => {
		const url = new URL(route.request().url());
		assert.ok(url.pathname.endsWith('/stream'));
		assert.equal(url.searchParams.get('static'), 'true');
		assert.equal(url.searchParams.get('mediaSourceId'), 'file');
		reads++;
		await route.fulfill({contentType: 'video/webm', body: Buffer.from(bytes)});
	});
	return () => reads;
}

async function checkVideoPixels(page) {
	const png = await page.screenshot({clip: {x: 694, y: 380, width: 110, height: 100}});
	const color = await page.evaluate(async data => {
		const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
		const image = await window.createImageBitmap(new Blob([bytes], {type: 'image/png'}));
		const ctx = document.createElement('canvas').getContext('2d');
		ctx.drawImage(image, 0, 0);
		image.close();
		return [...ctx.getImageData(15, 15, 1, 1).data];
	}, png.toString('base64'));
	assert.ok(color[0] < 40 && color[1] > 137 && color[2] > 80, 'Video covered by canvas: ' + color.join(','));
}

export async function detailChecks({page, key, click, state, ready, wait, snap}) {
	const reads = await silentClip(page);
	await page.evaluate(() => {
		window.labTest.extents = [];
		const undo = [];
		window.labTest.restore = () => undo.forEach(release => release());
		for (const context of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
			if (!context) continue;
			const paint = context.prototype.fillText;
			undo.push(() => { context.prototype.fillText = paint; });
			context.prototype.fillText = function (text, x, ...rest) {
				if (/^#(5|6)\s+(English|Spanish)$/.test(text)) {
					window.labTest.extents.push([text, this.canvas.width, x + this.measureText(text).width]);
				}
				return paint.call(this, text, x, ...rest);
			};
		}
	});
	const enter = () => key('Enter');
	const back = () => key('Escape');
	const right = () => key('ArrowRight');
	const down = () => key('ArrowDown');
	await click(850, 359);
	await ready('details');
	await enter();
	assert.equal((await state()).popup, 'audio');
	await down();
	await enter();
	await right();
	await enter();
	await down();
	await enter();
	assert.equal((await state()).popup, 'subtitle');
	assert.deepEqual((await state()).tracks, [4, -1]);
	await down();
	await snap('tracks');
	const extents = await page.evaluate(() => {
		window.labTest.restore();
		delete window.labTest.restore;
		return window.labTest.extents;
	});
	assert.ok(extents.length > 0 && extents.every(([, w, edge]) => edge <= w + 1), JSON.stringify(extents));
	await enter();
	assert.deepEqual((await state()).tracks, [4, 6]);
	await right();
	await enter();
	assert.equal((await state()).route, 'player');
	await click(960, 820);
	assert.equal((await state()).position, 3210);
	await key('ArrowLeft');
	assert.equal((await state()).position, 3200);
	await click(125, 820);
	await enter();
	await snap('player');
	assert.equal(reads(), 0);
	assert.equal(await page.locator('video').count(), 0);
	await enter();
	await wait(() => window.lightningLab.state().ready >= 2 && !window.lightningLab.state().paused);
	await enter();
	await wait(() => window.lightningLab.state().paused);
	assert.equal((await state()).muted, true);
	assert.ok(reads() >= 1);
	await wait(() => document.querySelector('video')?.textTracks?.[0]?.activeCues?.length);
	await snap('muted');
	await checkVideoPixels(page);
	await click(1230, 932);
	assert.equal((await state()).popup, 'subtitle');
	await click(1290, 226);
	assert.deepEqual((await state()).tracks, [4, -1]);
	assert.equal(await page.locator('video track').count(), 0);
	await back();
	await ready('details');
	assert.equal(await page.locator('video').count(), 0);
	assert.equal((await state()).control, 'play');
	await right();
	await enter();
	await enter();
	assert.deepEqual((await state()).marks, [true, false, false]);
	await down();
	await wait(() => window.lightningLab.state().settled);
	await right();
	await enter();
	await ready('similar');
	await back();
	await ready('details');
	assert.equal((await state()).control, 'related');
	await key('ArrowLeft');
	await down();
	await enter();
	await ready('person');
	await back();
	await ready('details');
	assert.equal((await state()).person, 0);
	await back();
	await ready('home');
	await click(1712, 65);
	await down();
	await enter();
	await down();
	await enter();
	await ready('library');
	await enter();
	await ready('details');
	await right();
	await right();
	await enter();
	assert.equal((await state()).popup, 'seasons');
	await enter();
	assert.equal((await state()).popup, 'episodes');
	await back();
	assert.equal((await state()).popup, 'seasons');
	await enter();
	await down();
	await snap('episodes');
	await enter();
	await ready('details');
	assert.equal((await state()).control, 'audio');
	await right();
	await right();
	await enter();
	await click(1515, 930);
	assert.equal((await state()).popup, 'seasons');
	await enter();
	assert.equal((await state()).choice, 1);
	await back();
	await back();
	await back();
	assert.equal((await state()).control, 'play');
	await back();
	await ready('library');
	await click(530, 67);
	await ready('home');
	console.log('Details: tracks, muted probe, cue removal, cast, related, seasons and episodes passed');
}
