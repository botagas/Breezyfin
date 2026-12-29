// Pass this factory's result to benchmarkArtwork on a test Home session.
export default function recyclingRoute(workload, {queueFactory, policy, cycles = 1} = {}) {
	if (!['cached', 'decode'].includes(workload)) throw new Error('Unsupported workload');
	if (queueFactory && (workload !== 'decode' || !['attached', 'detached', 'bounded', 'limited', 'ahead'].includes(policy))) {
		throw new Error('Unsupported queue configuration');
	}
	if (![1, 2].includes(cycles)) throw new Error('Unsupported route length');
	return async function run({
		backend, scale, setup, ready, images, tiles, artwork, labels, surface, gl,
		draw, upload, frame, now, active
	}) {
		const previous = document.activeElement;
		const urls = new Set();
		const canvas = document.createElement('canvas');
		canvas.width = 640;
		canvas.height = 360;
		const ctx = canvas.getContext('2d', {willReadFrequently: true});
		const blobs = [];
		const tasks = [];
		let sampling, queue;
		const observer = new PerformanceObserver(list => {
			for (const event of list.getEntries()) tasks.push(event.duration);
		});
		const stats = samples => {
			const sorted = samples.slice().sort((a, b) => a - b);
			return [0.5, 0.95, 1].map(p => +sorted[Math.ceil(p * sorted.length) - 1].toFixed(1));
		};
		const check = () => {
			if (!active()) throw new Error('Lost test session or interrupted');
		};
		const cards = Array.from(labels.children, node => {
			node.tabIndex = -1;
			node.style.height = '328px';
			node.style.outlineOffset = '-4px';
			const title = document.createElement('span');
			title.style.cssText = 'position:absolute;top:288px;white-space:nowrap';
			const badge = document.createElement('span');
			badge.style.cssText = 'position:absolute;top:8px;right:8px;background:#142230;padding:0 10px';
			const progress = document.createElement('div');
			progress.style.cssText = 'position:absolute;top:280px;height:8px;background:#7cf';
			node.replaceChildren(title, badge, progress);
			return {node, title, badge, progress};
		});
		const heap = () => performance.memory?.usedJSHeapSize;
		const pages = [];
		const append = () => {
			const start = pages.length;
			for (let index = start; index < start + 30; index++) {
				pages.push({index, title: 'Preview ' + (index + 1), watched: index % 4 === 0,
					progress: index * 17 % 100, source: (index + 5 * Math.floor(index / 12)) % 12});
			}
		};
		const position = index => {
			const slot = index % 12;
			const tile = tiles[slot], card = cards[slot], item = pages[index];
			const y = Math.floor(index / 3) * 336;
			tile.y = y;
			if (backend === 'dom') artwork.children[slot].style.top = y + 'px';
			card.node.style.top = y + 'px';
			card.node.dataset.previewIndex = String(index);
			card.title.textContent = item.title;
			card.badge.textContent = item.watched ? 'Watched' : 'HD';
			card.progress.style.width = item.progress + '%';
		};
		const bind = async index => {
			const slot = index % 12, tile = tiles[slot], item = pages[index];
			const img = backend === 'dom' ? artwork.children[slot] :
				workload === 'decode' ? new window.Image() : images[item.source];
			if (workload === 'decode') {
				const url = URL.createObjectURL(blobs[item.source]);
				urls.add(url);
				img.src = url;
				await img.decode();
				URL.revokeObjectURL(url);
				urls.delete(url);
			} else if (backend === 'dom') {
				img.src = images[item.source].currentSrc;
				if (!img.complete) await img.decode();
			}
			tile.image = workload === 'cached' ? images[item.source] : img;
			if (upload) upload(slot, tile.image);
			position(index);
		};
		const bindRow = row => Promise.all([0, 1, 2].map(col => bind(row * 3 + col)));
		const validate = top => {
			if (gl && (gl.isContextLost() || gl.getError() !== gl.NO_ERROR)) throw new Error('GL error');
			draw(top * 336);
			for (let i = 0; i < 6; i++) {
				const index = top * 3 + i, slot = index % 12;
				if (cards[slot].node.dataset.previewIndex !== String(index)) throw new Error('Stale label');
				const image = tiles[slot].image;
				if (!surface) {
					if (!artwork.children[slot].naturalWidth) throw new Error('Missing artwork');
					continue;
				}
				const x = (i % 3) * 536, y = Math.floor(i / 3) * 336;
				ctx.drawImage(image, 0, 0, 640, 360, 0, 0, 32, 18);
				ctx.drawImage(surface, x * scale, y * scale, 512 * scale, 288 * scale, 32, 0, 32, 18);
				const a = ctx.getImageData(0, 0, 32, 18).data;
				const b = ctx.getImageData(32, 0, 32, 18).data;
				const error = a.reduce((sum, v, j) => sum + Math.abs(v - b[j]), 0) / a.length;
				if (error > 20) throw new Error('Artwork mismatch: ' + Math.round(error));
			}
		};
		try {
			if (workload === 'decode') {
				for (const image of images) {
					check();
					ctx.drawImage(image, 0, 0);
					const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
					if (!blob) throw new Error('Image preparation failed');
					blobs.push(blob);
				}
			}
			append();
			await Promise.all([0, 1, 2, 3].map(bindRow));
			if (queueFactory) {
				if (policy === 'attached' && backend !== 'dom') throw new Error('Attached requires DOM');
				queue = queueFactory({policy, blobs, cards, tiles, artwork, backend, upload, now});
				tiles.forEach((_, i) => queue.seed(i));
			}
			check();
			draw(0);
			await frame();
			await frame();
			validate(0);
			await new Promise(resolve => setTimeout(resolve, 300));
			const responses = [], gaps = [], binds = [], appends = [], reverse = [];
			let top = 0, focused, missingSecond = 0, missingEnd = 0;
			const readyTimes = [];
			const startHeap = heap();
			observer.observe({entryTypes: ['longtask']});
			let last = await frame();
			const begin = last;
			let previousFrame = begin;
			const sample = () => {
				const time = now();
				gaps.push(time - previousFrame);
				previousFrame = time;
				sampling = window.requestAnimationFrame(sample);
			};
			sampling = window.requestAnimationFrame(sample);
			for (let step = 0; step < 78 * cycles; step++) {
				check();
				const dir = step % 78 < 66 ? 1 : -1;
				const target = top + dir;
				const incoming = dir > 0 ? target + (queue ? 1 : 2) : target;
				const t = now();
				const page = (target + 2) * 3 + 2 >= pages.length;
				if (page) append();
				if (queue) {
					const rows = policy === 'ahead' ? [incoming, incoming + dir] : [incoming];
					for (const row of rows) {
						for (let col = 0; col < 3; col++) {
							const id = row * 3 + col;
							if (cards[id % 12].node.dataset.previewIndex === String(id)) continue;
							position(id);
							queue.request(pages[id]);
						}
					}
				} else await bindRow(incoming);
				binds.push(now() - t);
				const index = target * 3 + 1;
				if (focused) focused.style.outline = '';
				focused = cards[index % 12].node;
				focused.style.outline = '4px solid white';
				focused.focus({preventScroll: true});
				if (document.activeElement !== focused || focused.dataset.previewIndex !== String(index)) {
					throw new Error('Focus mismatch at ' + step);
				}
				let count = 0, seen = false;
				do {
					queue?.publish();
					draw(Math.round((top + dir * Math.min(1, (now() - t) / 95)) * 336));
					const complete = queue?.rowReady(incoming);
					const next = await frame();
					last = next;
					if (complete && !seen) {
						readyTimes.push(next - t);
						seen = true;
					}
					if (++count === 2) {
						if (queue && !complete) missingSecond++;
						responses.push(next - t);
						if (page) appends.push(next - t);
						if (dir < 0) reverse.push(next - t);
					}
				} while (last - t < 120 || count < 2);
				if (queue && !seen) missingEnd++;
				top = target;
			}
			window.cancelAnimationFrame(sampling);
			observer.disconnect();
			const queueStats = await queue?.drain();
			const endHeap = heap();
			check();
			validate(top);
			return {backend, workload, scale, setup, ready, elapsed: Math.round(last - begin),
				...(queue && {policy, ...queueStats, missingSecond, missingEnd,
					readyInStep: readyTimes.length ? stats(readyTimes) : null}),
				steps: responses.length, items: pages.length, response: stats(responses), bind: stats(binds),
				append: stats(appends), reverse: stats(reverse), frames: stats(gaps),
				over50: gaps.filter(n => n > 50).length, long: tasks.length,
				heapDeltaKiB: startHeap && Math.round((endHeap - startHeap) / 1024)};
		} finally {
			queue?.dispose();
			window.cancelAnimationFrame(sampling);
			observer.disconnect();
			for (const url of urls) URL.revokeObjectURL(url);
			if (labels.contains(document.activeElement) && previous?.isConnected) previous.focus({preventScroll: true});
			canvas.width = 0;
		}
	};
}
