// One request owner per recycled slot. A superseded decode must not publish.
export default function imageQueue({policy, blobs, cards, tiles, artwork, backend, upload, now}) {
	const attached = policy === 'attached';
	const limit = policy === 'bounded' ? 2 : policy === 'detached' || attached ? Infinity : 3;
	const slots = [], pending = [], running = new Set();
	const mask = 'linear-gradient(#243041 288px, transparent 288px)';
	let disposed = false, failure, stale = 0, peak = 0;
	const load = async job => {
		const {slot, source} = job;
		const img = attached ? artwork.children[slot] : new window.Image();
		const url = URL.createObjectURL(blobs[source]);
		try {
			img.src = url;
			await img.decode();
			if (disposed || slots[slot] !== job) {
				stale++;
				return;
			}
			if (backend === 'dom' && !attached) {
				const old = artwork.children[slot];
				img.style.cssText = old.style.cssText;
				old.replaceWith(img);
			}
			if (upload) upload(slot, img);
			tiles[slot].image = img;
			job.decoded = true;
		} catch (error) {
			if (slots[slot] === job && !disposed) failure = error;
			else stale++;
		} finally {
			URL.revokeObjectURL(url);
		}
	};
	const pump = () => {
		while (!disposed && pending.length && running.size < limit) {
			const job = pending.shift();
			if (slots[job.slot] !== job) {
				stale++;
				continue;
			}
			const task = load(job).finally(() => {
				running.delete(task);
				pump();
			});
			running.add(task);
			peak = Math.max(peak, running.size);
		}
	};
	return {
		seed(index) {
			slots[index] = {index, ready: 0};
		},
		request(item) {
			const slot = item.index % cards.length;
			if (slots[slot]?.index === item.index) return;
			const job = {slot, index: item.index, source: item.source};
			slots[slot] = job;
			cards[slot].node.style.background = mask;
			pending.push(job);
			pump();
		},
		publish() {
			if (failure) throw failure;
			for (const job of slots) {
				if (job.decoded && job.ready === undefined) {
					cards[job.slot].node.style.background = '';
					job.ready = now();
				}
			}
		},
		rowReady(row) {
			return [0, 1, 2].every(col => {
				const index = row * 3 + col, job = slots[index % cards.length];
				return job.index === index && job.ready !== undefined;
			});
		},
		async drain() {
			while (running.size) await Promise.all(running);
			this.publish();
			return {peak, stale};
		},
		dispose() {
			disposed = true;
			pending.length = 0;
		}
	};
}
