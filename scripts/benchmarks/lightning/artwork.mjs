import {checkAbort} from './request-compat.mjs';

async function decode(url) {
	const image = new window.Image();
	image.src = url;
	await image.decode();
}

// Only mounted slots pin entries. The renderer manages GPU textures separately.
export function artworkPool(image, notify, {
	parallel = 3, maxEntries = 36, maxBytes = 8 * 1024 * 1024, validate = decode,
	create = blob => URL.createObjectURL(blob), revoke = url => URL.revokeObjectURL(url)
} = {}) {
	const cache = new Map(), pending = new Map(), failed = new Set();
	const metrics = {requests: 0, loaded: 0, hits: 0, evictions: 0, cancelled: 0, failures: 0, fallbacks: 0};
	let wanted = new Map(), bytes = 0, disposed = false;

	function remove(id) {
		const entry = cache.get(id);
		cache.delete(id);
		bytes -= entry.bytes;
		revoke(entry.url);
	}
	function reserve(size, slots = 1) {
		if (size > maxBytes) return false;
		for (const id of cache.keys()) {
			if (cache.size + slots <= maxEntries && bytes + size <= maxBytes) break;
			if (wanted.has(id)) continue;
			remove(id);
			metrics.evictions++;
		}
		return cache.size + slots <= maxEntries && bytes + size <= maxBytes;
	}
	async function prepare(item, signal) {
		const {id, paths} = item;
		for (const path of paths) {
			for (const suffix of ['&format=Webp', '']) {
				let url;
				try {
					checkAbort(signal);
					metrics.requests++;
					const blob = await image(path + suffix, signal);
					checkAbort(signal);
					if (!blob.size || blob.size > maxBytes || !/^image\/(webp|jpeg|png|avif)$/i.test(blob.type)) continue;
					url = create(blob);
					await validate(url);
					if (signal.aborted || !wanted.has(id) || !reserve(blob.size)) break;
					cache.set(id, {url, bytes: blob.size});
					bytes += blob.size;
					url = null;
					metrics.loaded++;
					return;
				} catch (error) {
					if (signal.aborted) return;
					if (error.status === 401 || error.status === 403) break;
					metrics.fallbacks++;
				} finally {
					if (url) revoke(url);
				}
			}
			if (signal.aborted) return;
		}
		failed.add(id);
		metrics.failures++;
	}
	function pump() {
		if (disposed) return;
		for (const [id, item] of wanted) {
			if (pending.size >= parallel) break;
			if (cache.has(id) || pending.has(id) || failed.has(id)) continue;
			const controller = new AbortController();
			pending.set(id, controller);
			prepare(item, controller.signal).finally(() => {
				pending.delete(id);
				pump();
				if (!disposed && !controller.signal.aborted && wanted.has(id)) notify();
			});
		}
	}
	function update(items) {
		if (disposed) return;
		const next = new Map(items.map(item => [item.id, item]));
		for (const [id, controller] of pending) {
			if (!next.has(id) && !controller.signal.aborted) {
				controller.abort();
				metrics.cancelled++;
			}
		}
		for (const id of failed) if (!next.has(id)) failed.delete(id);
		for (const id of next.keys()) {
			if (!cache.has(id)) continue;
			if (!wanted.has(id)) metrics.hits++;
			const entry = cache.get(id);
			cache.delete(id);
			cache.set(id, entry);
		}
		wanted = next;
		pump();
	}
	return {
		update,
		url: id => cache.get(id)?.url || '',
		setCapacity(count) {
			if (disposed || pending.size || !Number.isInteger(count) || count < Math.max(1, wanted.size) || count > 84) return false;
			maxEntries = count;
			return reserve(0, 0);
		},
		stats: () => ({...metrics, bytes, maxEntries, entries: cache.size, pending: pending.size, wanted: wanted.size,
			ready: [...wanted.keys()].filter(id => cache.has(id)).length}),
		dispose() {
			update([]);
			disposed = true;
			for (const id of cache.keys()) remove(id);
		}
	};
}
