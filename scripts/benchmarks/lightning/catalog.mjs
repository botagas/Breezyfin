import {getMediaCardPresentation} from '../../../src/utils/mediaCardPresentation.js';
import {MEDIA_GRID_PAGE_SIZE} from '../../../src/constants/pagination.js';

export function artworkPaths(item) {
	const id = encodeURIComponent(item.Id);
	const paths = [];
	const add = (kind, tag) => {
		const params = new URLSearchParams({width: '400'});
		if (tag) params.set('tag', tag);
		params.set('quality', '78');
		paths.push(`/Items/${id}/Images/${kind}?${params}`);
	};
	if (item.ImageTags?.Primary) add('Primary', item.ImageTags.Primary);
	if (item.BackdropImageTags?.length) add('Backdrop/0', item.BackdropImageTags[0]);
	add('Primary');
	return paths;
}

export function card(item) {
	const {title, subtitle, contextBadge} = getMediaCardPresentation(item);
	const played = item.UserData?.Played;
	const percent = Math.floor((item.UserData?.PlaybackPositionTicks || 0) * 100 / (item.RunTimeTicks || Infinity));
	return {
		id: item.Id, title, meta: subtitle, type: item.Type, paths: artworkPaths(item),
		badge: contextBadge || (played ? 'Watched' : percent > 0 && percent < 100 ? percent + '%' : ''),
		overview: (item.Overview || '').slice(0, 360)
	};
}

// Advance by server rows, not unique rows. A moving library may repeat an item at a page boundary.
export function pager(read, onChange, pageSize = MEDIA_GRID_PAGE_SIZE) {
	const items = [], seen = new Set();
	const controller = new AbortController();
	let cursor = 0, total = null, pending, pages = 0, failed = false, exhausted = false;
	const status = () => ({pages, total, cursor, pending: Boolean(pending), failed, exhausted});
	function next() {
		if (controller.signal.aborted || exhausted) return Promise.resolve();
		if (pending) return pending;
		failed = false;
		pending = Promise.resolve().then(async () => {
			const result = await read(cursor, pageSize, controller.signal);
			if (controller.signal.aborted) return;
			const rows = result?.Items;
			if (!Array.isArray(rows) || rows.some(row => !row?.Id)) throw Error('Invalid items response');
			if (Number.isInteger(result.TotalRecordCount)) total = result.TotalRecordCount;
			for (const item of rows) {
				if (seen.has(item.Id)) continue;
				seen.add(item.Id);
				items.push(card(item));
			}
			cursor += rows.length;
			pages++;
			exhausted = !rows.length || (total === null ? rows.length < pageSize : cursor >= total);
		}).catch(() => {
			if (!controller.signal.aborted) failed = true;
		}).finally(() => {
			pending = undefined;
			if (!controller.signal.aborted) onChange();
		});
		return pending;
	}
	return {
		items, next, status,
		near(index) {
			if (!failed && index + 12 >= items.length) return next();
		},
		dispose() { controller.abort(); }
	};
}
