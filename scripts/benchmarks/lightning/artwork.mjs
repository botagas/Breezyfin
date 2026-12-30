import {checkAbort} from './request-compat.mjs';

// Lightning can retain a texture after its pool entry or session is gone.
const prefix = 'bf-art:';
let serial = 0;
export const isArtworkKey = value => value.startsWith(prefix);

async function decode(url) {
	const image = new window.Image();
	image.src = url;
	await image.decode();
}

// Only mounted slots pin entries. The renderer manages GPU textures separately.
export function artworkPool(image, notify, {
	parallel = 3, maxEntries = 36, maxBytes = 8 * 1024 * 1024, validate = decode, handoff, handles = false,
	create = blob => URL.createObjectURL(blob), revoke = url => URL.revokeObjectURL(url), clock = globalThis
} = {}) {
	const cache = new Map(), pending = new Map(), failed = new Set();
	const metrics = {requests: 0, loaded: 0, keys: 0, hits: 0, evictions: 0, cancelled: 0, failures: 0, fallbacks: 0};
	let wanted = new Map(), bytes = 0, disposed = false, queued;

	function remove(id) {
		const entry = cache.get(id);
		cache.delete(id);
		bytes -= entry.bytes;
		handoff?.release(entry.url);
		if (!isArtworkKey(entry.url)) revoke(entry.url);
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
		const {id, paths, gridPoster} = item;
		for (const path of paths) {
			for (const suffix of ['&format=Webp', '']) {
				let url, bitmap;
				try {
					checkAbort(signal);
					metrics.requests++;
					const blob = await image(path + suffix, signal);
					checkAbort(signal);
					if (!blob.size || blob.size > maxBytes || !/^image\/(webp|jpeg|png|avif)$/i.test(blob.type)) continue;
					if (!handles) url = create(blob);
					if (handoff) bitmap = await handoff.prepare(blob);
					if (!bitmap) {
						checkAbort(signal);
						url ??= create(blob);
						await validate(url);
					}
					if (signal.aborted || !wanted.has(id) || !reserve(blob.size)) break;
					url ??= prefix + ++serial;
					handoff?.publish(url, blob, bitmap, gridPoster);
					bitmap = null;
					cache.set(id, {url, bytes: blob.size});
					if (isArtworkKey(url)) metrics.keys++;
					bytes += blob.size;
					url = null;
					metrics.loaded++;
					return;
				} catch (error) {
					if (signal.aborted) return;
					if (error.status === 401 || error.status === 403) break;
					metrics.fallbacks++;
				} finally {
					bitmap?.close();
					if (url && !isArtworkKey(url)) revoke(url);
				}
			}
			if (signal.aborted) return;
		}
		failed.add(id);
		metrics.failures++;
	}
	function pump(defer = false) {
		if (disposed) return;
		const first = defer && wanted.keys().next().value;
		for (const [id, item] of wanted) {
			if (pending.size >= parallel) break;
			if (cache.has(id) || pending.has(id) || failed.has(id)) continue;
			// Keep focus synchronous. One task reads the latest window, never a captured row.
			if (defer && id !== first) {
				if (queued === undefined) {
					queued = clock.setTimeout(() => {
						queued = undefined;
						pump();
					}, 0);
				}
				return;
			}
			const controller = new AbortController();
			pending.set(id, controller);
			prepare(item, controller.signal).finally(() => {
				pending.delete(id);
				if (queued === undefined) pump();
				if (!disposed && !controller.signal.aborted && wanted.has(id)) notify(id);
			});
		}
		if (queued !== undefined) {
			clock.clearTimeout(queued);
			queued = undefined;
		}
	}
	function update(items, {defer = false} = {}) {
		if (disposed) return;
		const next = new Map(items.map(item => [item.id, item]));
		if (handoff) {
			for (const id of wanted.keys()) {
				if (!next.has(id) && cache.has(id)) handoff.drop(cache.get(id).url);
			}
		}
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
		pump(defer);
	}
	return {
		update,
		url: id => cache.get(id)?.url || '',
		setCapacity(count) {
			if (disposed || pending.size || queued !== undefined || !Number.isInteger(count) || count < Math.max(1, wanted.size) || count > 84) return false;
			maxEntries = count;
			return reserve(0, 0);
		},
		stats: () => ({...metrics, bytes, maxEntries, entries: cache.size, pending: pending.size + Number(queued !== undefined), wanted: wanted.size,
			ready: [...wanted.keys()].filter(id => cache.has(id)).length}),
		dispose() {
			update([]);
			disposed = true;
			for (const id of cache.keys()) remove(id);
		}
	};
}
