import assert from 'node:assert/strict';

async function posters(page) {
	// Compare the actual three rendered card interiors, not the source bitmaps.
	const clip = {x: 48, y: 278, width: 1824, height: 260};
	const bytes = await page.screenshot({clip});
	return bytes.toString('base64');
}

async function compare(page, reference, candidate) {
	const error = await page.evaluate(async images => {
		const ctx = document.createElement('canvas').getContext('2d');
		const data = [];
		for (const image of images) {
			const bytes = Uint8Array.from(atob(image), c => c.charCodeAt(0));
			const bitmap = await window.createImageBitmap(new Blob([bytes], {type: 'image/png'}));
			ctx.canvas.width = bitmap.width;
			ctx.canvas.height = bitmap.height;
			ctx.drawImage(bitmap, 0, 0);
			bitmap.close();
			data.push([0, 1, 2].map(n => ctx.getImageData(n * 326, 0, 260, 130).data));
		}
		return data[0].map((pixels, card) => {
			let delta = 0, min = 255, max = 0;
			for (let i = 0; i < pixels.length; i++) {
				delta += Math.abs(pixels[i] - data[1][card][i]);
				if (!(i % 4)) {
					min = Math.min(min, pixels[i]);
					max = Math.max(max, pixels[i]);
				}
			}
			if (max - min < 32) throw Error('Missing reference artwork');
			return delta / pixels.length;
		});
	}, [reference, candidate]);
	assert.ok(error.every(n => n < 1), 'Poster pixel error: ' + JSON.stringify(error));
	return error;
}

export async function artworkChecks({page, key, click, state, ready, bitmaps, restart}) {
	await page.evaluate(() => { window.labTest.portraits = true; });
	let reference, requests;
	for (const mode of ['reference', 'combined', 'failure']) {
		const crop = mode !== 'reference';
		assert.equal(await restart(true, {handles: crop, crop, schedule: crop}), true);
		await ready('home');
		if (mode === 'failure') {
			await page.evaluate(() => {
				const proto = window.OffscreenCanvas.prototype;
				const transfer = proto.transferToImageBitmap;
				proto.transferToImageBitmap = function () {
					if (this.width !== 400 || this.height > 228) return transfer.call(this);
					proto.transferToImageBitmap = transfer;
					throw Error('Synthetic poster transfer failure');
				};
			});
		}
		await click(1711, 65);
		await click(1458, 232);
		await ready('movies');
		await page.waitForTimeout(300);
		if (!crop) {
			reference = await posters(page);
			requests = (await state()).art.requests;
		} else if (mode === 'failure') {
			const stats = (await bitmaps()).crop;
			assert.ok(stats.disabled && stats.failures === 1 && stats.cropped === 0);
			assert.equal((await state()).art.requests, requests);
			await compare(page, reference, await posters(page));
			console.log('Artwork: failed transfer kept original posters without extra requests');
		} else {
			const stats = (await bitmaps()).crop;
			assert.ok(stats.cropped >= 3 && stats.saved > 0 && !stats.failures);
			const error = await compare(page, reference, await posters(page));
			for (const direction of ['ArrowDown', 'ArrowUp']) {
				for (let i = 0; i < 6; i++) await key(direction);
			}
			await ready('movies');
			assert.equal((await state()).index, 0);
			await page.waitForTimeout(300);
			await compare(page, reference, await posters(page));
			const {schedule} = await page.evaluate(() => window.lightningLab.movieStats());
			assert.ok(schedule.held > 0 && schedule.pending === 0);
			assert.equal(schedule.held, schedule.flushed + schedule.dropped);
			console.log('Artwork: three poster errors', error, 'and reversal passed');
		}
		assert.equal((await state()).textureErrors, 0);
		await key('Escape');
		await ready('home');
	}
	await page.evaluate(() => { window.labTest.portraits = false; });
}
