// Keep the cover region centered, with one extra pixel for linear filtering.
export function posterInset(width, height) {
	if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || width > 400 || height <= width) return 0;
	return Math.max(0, Math.floor((height - width * 318 / 566) / 2) - 1);
}

export function posterCrop(create = (w, h) => new globalThis.OffscreenCanvas(w, h), active = () => true) {
	let canvas, context, disabled = false, cropped = 0, failures = 0, saved = 0;
	function release() {
		canvas = context = undefined;
	}
	function apply(bitmap) {
		if (disabled || !bitmap || typeof bitmap.close !== 'function' || !active()) return bitmap;
		const {width, height} = bitmap;
		const inset = posterInset(width, height);
		if (!inset) return bitmap;
		const rows = height - 2 * inset;
		let result;
		try {
			if (!canvas) {
				canvas = create(width, rows);
				context = canvas.getContext('2d');
			}
			if (canvas.width !== width) canvas.width = width;
			if (canvas.height !== rows) canvas.height = rows;
			if (!context || context.isContextLost?.()) throw Error('Poster surface unavailable');
			context.globalCompositeOperation = 'copy';
			context.drawImage(bitmap, 0, inset, width, rows, 0, 0, width, rows);
			// A queued upload must never point at the next poster's canvas.
			result = canvas.transferToImageBitmap();
			if (context.isContextLost?.() || result.width !== width || result.height !== rows ||
				typeof result.close !== 'function') throw Error('Invalid poster transfer');
		} catch {
			if (typeof result?.close === 'function') result.close();
			failures++;
			disabled = true;
			release();
			return bitmap;
		}
		bitmap.close();
		cropped++;
		saved += width * (height - rows) * 4;
		return result;
	}
	return {
		apply, release,
		dispose() { disabled = true; release(); },
		stats: () => ({cropped, failures, saved, disabled})
	};
}
