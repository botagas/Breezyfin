import {home, sections} from './home-scene.mjs';

function image(id, type, tag, panel = false) {
	const params = new URLSearchParams(panel ? {width: 960, quality: 70, blur: 20} : {width: 640, quality: 76});
	if (tag) params.set('tag', tag);
	return '/Items/' + encodeURIComponent(id) + '/Images/' + type + '?' + params;
}

// Match the Home fallback order without importing the app's authenticated service singleton.
export function homeCard(item) {
	const {Id: id, ImageTags, ParentBackdropItemId, SeriesId, UserData, IndexNumber, ParentIndexNumber} = item;
	const episode = item.Type === 'Episode';
	const paths = [];
	const parent = ParentBackdropItemId || SeriesId;
	const parentTag = item.ParentBackdropImageTags?.[0];
	const tag = item.BackdropImageTags?.[0];
	if (episode && ImageTags?.Primary) paths.push(image(id, 'Primary', ImageTags.Primary));
	if (tag) paths.push(image(id, 'Backdrop/0', tag));
	if (parent && parentTag) paths.push(image(parent, 'Backdrop/0', parentTag));
	if (!episode && ImageTags?.Primary) paths.push(image(id, 'Primary', ImageTags.Primary));
	if (SeriesId) paths.push(image(SeriesId, 'Primary', item.SeriesPrimaryImageTag));
	paths.push(image(id, 'Primary'));
	const progress = Math.max(0, Math.min(100, Number(UserData?.PlayedPercentage) || 0));
	const count = episode ? item.SeriesUserData?.UnplayedItemCount || item.UnplayedItemCount :
		item.Type === 'Series' && (progress || UserData?.Played || UserData?.PlaybackPositionTicks) && UserData?.UnplayedItemCount;
	const meta = episode && [IndexNumber, ParentIndexNumber].every(n => Number.isInteger(n) && n >= 0)
		? 'S' + ParentIndexNumber + ':E' + IndexNumber : '';
	return {
		id, type: item.Type, paths: [...new Set(paths)], progress, badge: count > 0 ? String(count) : '',
		title: String(episode && item.SeriesName || item.Name || '').slice(0, 160), meta,
		backdrop: {id: 'background:' + id, paths: [
			image(id, 'Backdrop/0', tag, true),
			...(parent ? [image(parent, 'Backdrop/0', parentTag, true)] : []),
			image(id, 'Primary', ImageTags?.Primary, true)
		]}
	};
}

export function homeRows(results) {
	return results.flatMap(({status, value}, i) => {
		const items = status === 'fulfilled' && Array.isArray(value)
			? value.filter(item => item?.Id).slice(0, home.maxCards).map(homeCard) : [];
		return items.length ? [{name: sections[i], subtitle: i < 2, items}] : [];
	});
}
