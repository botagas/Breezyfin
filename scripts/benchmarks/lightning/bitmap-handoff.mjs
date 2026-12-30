const maxWaiting = 6;
const maxBytes = 8 * 1024 * 1024;
const options = {premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none', imageOrientation: 'none'};

// The pool owns the source key. Only a successful take transfers bitmap ownership.
export function bitmapHandoff(decode = window.createImageBitmap?.bind(window), cropper) {
	const sources = new Map(), waiting = new Map();
	const counts = {prepared: 0, transferred: 0, discarded: 0, fallback: 0, direct: 0, peakBytes: 0};
	let bytes = 0;

	function drop(url) {
		const bitmap = waiting.get(url);
		if (!bitmap) return;
		bytes -= bitmap.width * bitmap.height * 4;
		waiting.delete(url);
		counts.discarded++;
		bitmap.close();
	}
	return {
		async prepare(blob) {
			if (!decode) return null;
			try {
				return await decode(blob, options);
			} catch {
				counts.fallback++;
				return null;
			}
		},
		publish(url, blob, bitmap, gridPoster = false) {
			if (!decode) return;
			sources.set(url, {blob, crop: gridPoster && bitmap ? cropper?.apply : undefined});
			if (!bitmap) return;
			counts.prepared++;
			const size = bitmap.width * bitmap.height * 4;
			if (size > maxBytes) {
				counts.discarded++;
				bitmap.close();
				return;
			}
			while (waiting.size >= maxWaiting || bytes + size > maxBytes) drop(waiting.keys().next().value);
			waiting.set(url, bitmap);
			bytes += size;
			counts.peakBytes = Math.max(counts.peakBytes, bytes);
		},
		take(url, compatible) {
			const source = sources.get(url);
			if (!source) return;
			const crop = compatible ? source.crop : undefined;
			const bitmap = compatible && waiting.get(url);
			if (bitmap) {
				waiting.delete(url);
				bytes -= bitmap.width * bitmap.height * 4;
				counts.transferred++;
				return {bitmap: crop ? crop(bitmap) : bitmap};
			}
			counts.direct++;
			return {blob: source.blob, crop};
		},
		drop,
		release(url) {
			drop(url);
			sources.delete(url);
		},
		stats: () => ({...counts, bytes, waiting: waiting.size, sources: sources.size})
	};
}
