const maximum = 192;
const budget = 4 * 1024 * 1024;

// Only own flags we set. Never keep a second copy of the pixels.
export function labelRetention() {
	const recent = new Map();
	let events, retry, fallback = '', bytes = 0, peakBytes = 0, peakCount = 0, releases = 0;

	function drop(texture) {
		bytes -= recent.get(texture);
		recent.delete(texture);
		texture.preventCleanup = false;
	}
	function leave() {
		events?.off('criticalCleanupFailed', pressure);
		events?.off('contextLost', lost);
		events = retry = undefined;
		for (const texture of recent.keys()) drop(texture);
	}
	function pressure() {
		const request = retry;
		fallback = 'criticalCleanupFailed';
		leave();
		request?.();
	}
	function lost() {
		fallback = 'contextLost';
		leave();
	}
	function enter(bus, request) {
		leave();
		fallback = '';
		peakBytes = peakCount = releases = 0;
		if (typeof bus?.on !== 'function' || typeof bus.off !== 'function') return;
		events = bus;
		retry = request;
		events.on('criticalCleanupFailed', pressure);
		events.on('contextLost', lost);
	}
	function touch(texture) {
		if (!events || texture?.state !== 'loaded') return;
		const size = Math.ceil(texture.memUsed);
		if (recent.has(texture)) drop(texture);
		if (!Number.isFinite(size) || size <= 0 || size > budget || texture.preventCleanup !== false) return;
		while (recent.size >= maximum || bytes + size > budget) {
			drop(recent.keys().next().value);
			releases++;
		}
		texture.preventCleanup = true;
		recent.set(texture, size);
		bytes += size;
		peakBytes = Math.max(bytes, peakBytes);
		peakCount = Math.max(recent.size, peakCount);
	}
	return {
		enter, leave, touch,
		stats: () => ({active: Boolean(events), entries: recent.size, bytes, peakBytes, peakCount, releases, fallback})
	};
}
