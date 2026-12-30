import {artworkPaths, card, pager} from './catalog.mjs';
import {library} from './model.mjs';

export function pluginCard(item) {
	const mediaId = item.CanPlay === false ? null : item.JellyfinItemId || null;
	const image = item.JellyfinImageItemId || item.JellyfinItemId;
	const paths = image ? artworkPaths({Id: image}) : [];
	if (item.ImageUrl?.startsWith('/Breezyfin/ExternalImages/')) {
		const url = new URL(item.ImageUrl, 'https://lab.invalid');
		if (url.pathname.startsWith('/Breezyfin/ExternalImages/')) {
			url.searchParams.set('width', '480');
			paths.push(url.pathname + url.search);
		}
	}
	const date = item.UtcDate ? new Date(item.UtcDate) : null;
	const when = date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('en-GB', {timeZone: 'UTC'}) : item.Year;
	return {
		id: 'event:' + item.Id, mediaId, type: item.Type, paths, title: item.Title.slice(0, 140),
		meta: [when, item.Type].filter(Boolean).join('     '), badge: mediaId ? 'In library' : '',
		overview: (item.Overview || item.EpisodeTitle || '').slice(0, 400)
	};
}

export function collection(spec, items, pages, unavailable = false) {
	return {spec, items, pages, unavailable, model: library(items, true), dispose: () => pages?.dispose()};
}

export async function openCollection(spec, read, signal, refresh) {
	if (signal.aborted) throw Error('Cancelled');
	let page, unavailable = false;
	const plugin = spec.route === 'calendar' || spec.route === 'discovery';
	const pages = pager(async (...args) => {
		const result = await read(...args);
		unavailable = Boolean(result?.unavailable);
		return result;
	}, () => { if (page) refresh(page); }, undefined, plugin ? pluginCard : card);
	signal.addEventListener('abort', pages.dispose, {once: true});
	try {
		await pages.next();
		if (signal.aborted) throw Error('Cancelled');
		if (pages.status().failed) throw Error('Collection unavailable');
		page = collection(spec, pages.items, pages, unavailable);
		return page;
	} finally {
		signal.removeEventListener('abort', pages.dispose);
		if (!page) pages.dispose();
	}
}
