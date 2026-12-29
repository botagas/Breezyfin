export const pageSize = 18;
export const pitch = 591;
export const top = 251;
export const slotCount = 12;

export function snapshot(items) {
	if (!Array.isArray(items) || !items.length || items.length > 120) throw Error('Invalid item count');
	let bytes = 0;
	return items.map(({title, meta, badge = '', src}) => {
		if (typeof src !== 'string' || !src.startsWith('data:image/jpeg;base64,') ||
			src.length > 300000 || (bytes += src.length) > 12000000) throw Error('Invalid artwork');
		const text = value => String(value ?? '').slice(0, 160);
		return {title: text(title), meta: text(meta), badge: text(badge), src};
	});
}

export function hit(x, y, scroll, count) {
	if (x < 24 || y < top || x >= 1920 || y >= 1080) return -1;
	const column = Math.floor((x - 24) / 652);
	const offset = y - top + scroll;
	const index = 3 * Math.floor(offset / pitch) + column;
	if ((x - 24) % 652 >= 568 || offset % pitch >= 450 || index >= count) return -1;
	return index;
}

export function library(items, live = false) {
	let index = 0;
	let limit = Math.min(pageSize, items.length);
	let details = false;
	let target = 0;
	function select(next, scroll = true) {
		if (details || next < 0 || next >= items.length) return false;
		index = next;
		if (!live && index + 9 >= limit) limit = Math.min(items.length, limit + pageSize);
		if (scroll) {
			const y = Math.floor(index / 3) * pitch;
			target = Math.max(y - 250, Math.min(target, y));
		}
		return true;
	}
	function key(code) {
		if (code === 461 || code === 27) {
			if (!details) return false;
			details = false;
			return true;
		}
		if (details) return true;
		if (code === 13) details = true;
		if (code === 37 && index % 3) select(index - 1);
		if (code === 39 && index % 3 !== 2) select(index + 1);
		if (code === 38 || code === 40) select(index + (code === 38 ? -3 : 3));
		return true;
	}
	return {
		key, select,
		state: () => ({index, limit: live ? items.length : limit, details, target}),
		// Anchor the window to the visible rows, not a distant destination during key repeat.
		base: scroll => Math.max(0, Math.min(Math.floor(scroll / pitch) - 1, Math.ceil((live ? items.length : limit) / 3) - 4)) * 3
	};
}
