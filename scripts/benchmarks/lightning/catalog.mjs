import {getMediaCardPresentation} from '../../../src/utils/mediaCardPresentation.js';
import {MEDIA_GRID_PAGE_SIZE} from '../../../src/constants/pagination.js';

export function artworkPaths(item) {
	const paths = [];
	const add = (kind, tag, imageId = item.Id) => {
		const params = new URLSearchParams({width: '400'});
		if (tag) params.set('tag', tag);
		params.set('quality', '78');
		paths.push(`/Items/${encodeURIComponent(imageId)}/Images/${kind}?${params}`);
	};
	const primary = item.ImageTags?.Primary || item.PrimaryImageTag;
	if (primary) add('Primary', primary);
	if (item.BackdropImageTags?.length) add('Backdrop/0', item.BackdropImageTags[0]);
	if (item.SeriesId && item.SeriesId !== item.Id) add('Primary', item.SeriesPrimaryImageTag, item.SeriesId);
	if (item.ParentBackdropItemId && item.ParentBackdropImageTags?.length) {
		add('Backdrop/0', item.ParentBackdropImageTags[0], item.ParentBackdropItemId);
	}
	add('Primary');
	return [...new Set(paths)];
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
export function pager(read, onChange, pageSize = MEDIA_GRID_PAGE_SIZE, present = card) {
	const items = [], seen = new Set();
	const controller = new AbortController();
	let cursor = 0, total = null, pending, pages = 0, failed = false, exhausted = false;
	let stalled = false;
	const status = () => ({pages, total, cursor, pending: Boolean(pending), failed, exhausted, stalled});
	function next() {
		if (controller.signal.aborted || exhausted) return Promise.resolve();
		if (pending) return pending;
		failed = false;
		pending = Promise.resolve().then(async () => {
			const result = await read(cursor, pageSize, controller.signal);
			if (controller.signal.aborted) return;
			const rows = result?.Items;
			if (!Array.isArray(rows) || rows.some(row => !row?.Id)) throw Error('Invalid items response');
			// Next Up can return zero with a full page when counts are disabled.
			const count = result.TotalRecordCount;
			if (Number.isInteger(count)) total = count >= cursor + rows.length ? count : null;
			const fresh = new Map();
			for (const item of rows) {
				if (!seen.has(item.Id) && !fresh.has(item.Id)) fresh.set(item.Id, present(item));
			}
			for (const [id, item] of fresh) {
				seen.add(id);
				items.push(item);
			}
			const before = cursor;
			cursor = Number.isInteger(result.next) && result.next > before ? result.next : before + rows.length;
			pages++;
			exhausted = cursor === before || (typeof result.more === 'boolean' ? !result.more :
				(total === null ? rows.length < pageSize : cursor >= total));
			stalled = !exhausted && !fresh.size;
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
			if (!failed && !stalled && index + 12 >= items.length) return next();
		},
		dispose() { controller.abort(); }
	};
}
