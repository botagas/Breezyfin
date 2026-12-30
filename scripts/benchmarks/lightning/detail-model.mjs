import {detailOptions} from './detail-options.mjs';

export const actions = [
	['Audio', 42, 949, 164, 96], ['Subtitle', 256, 949, 199, 96], ['Play', 505, 949, 159, 96],
	['Favorite', 1613, 695, 56, 56], ['Watchlist', 1717, 695, 56, 56], ['Watched', 1822, 695, 56, 56],
	['Back', 42, 24, 56, 56]
];
export const castSlots = 5;
export const castStep = 380;
export const castToggle = ['Cast', 24, 77, 159, 47];
export const relatedToggle = ['More like this', 200, 77, 252, 47];

export const inside = (x, y, [, left, top, width, height]) =>
	x >= left && y >= top && x < left + width && y < top + height;

export function detailsModel(count) {
	let focus = 0, origin = 0, section = 0, person = -1, first = 0, related = false;
	function select(index) {
		if (!actions[index]) return;
		section = 0;
		related = false;
		focus = index;
		if (index < 6) origin = index;
	}
	function cast(index) {
		if (index < -1 || index >= count) return;
		section = 1;
		related = false;
		person = index;
		if (index >= 0) first = Math.max(0, Math.min(index, Math.max(first, index - castSlots + 1)));
	}
	function key(code) {
		const delta = code === 39 ? 1 : code === 37 ? -1 : 0;
		if (section) {
			if (code === 38) {
				if (person < 0) select(origin);
				else cast(-1);
			} else if (person < 0 && delta) related = delta > 0;
			else if (person < 0 && code === 40) cast(first);
			else if (delta && person >= 0 && person + delta >= 0) cast(person + delta);
		} else if (focus === 6) {
			if (code === 40) select(origin);
		} else if (code === 38) select(6);
		else if (code === 40) cast(-1);
		else if (delta && focus + delta < 6) select(focus + delta);
	}
	function point(x, y) {
		if (!section) {
			const i = actions.findIndex(box => inside(x, y, box));
			if (i < 0) return false;
			select(i);
		} else if (inside(x, y, castToggle)) cast(-1);
		else if (inside(x, y, relatedToggle)) { cast(-1); related = true; }
		else if (x >= 1650 && y < 115) select(origin);
		else {
			const i = Math.floor((x - 24) / castStep);
			if (i < 0 || i >= castSlots || i + first >= count || y < 124 || y >= 571 || (x - 24) % castStep >= 374) return false;
			cast(first + i);
		}
		return true;
	}
	return {
		key, point, select, cast,
		state: () => ({section, person, first, focus,
			control: section ? (related ? 'related' : person < 0 ? 'cast-toggle' : 'cast') : actions[focus][0].toLowerCase()})
	};
}

const list = value => Array.isArray(value) ? value : [];
const text = (value, size = 140) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, size);
const image = (id, kind, tag, width) => '/Items/' + encodeURIComponent(id) + '/Images/' + kind +
	'?' + new URLSearchParams({width, quality: 82, ...(tag ? {tag} : {})});

export function detailCard(item, original) {
	if (!item?.Id || item.Id !== original.id) throw Error('Details mismatch');
	const minutes = Math.round(Number(item.RunTimeTicks) / 600000000);
	const people = list(item.People).filter(p => p?.Name);
	const hero = item.ParentBackdropItemId || item.SeriesId;
	const logo = item.ImageTags?.Logo ? item.Id : item.ParentLogoItemId;
	const tags = item.ImageTags;
	const cast = people.filter(p => p.Type === 'Actor' || p.Type === 'GuestStar').slice(0, 40).map((p, i) => ({
		name: text(p.Name), role: text(p.Role || p.Type), personId: p.Id, id: 'actor:' + (p.Id || item.Id + ':' + i),
		paths: p.Id && p.PrimaryImageTag ? [image(p.Id, 'Primary', p.PrimaryImageTag, 320)] : []
	}));
	const tracks = list(item.MediaStreams || item.MediaSources?.[0]?.MediaStreams);
	return {
		...detailOptions(item, tracks),
		title: text(item.Name || original.title), overview: text(item.Overview, 700),
		genres: list(item.Genres).slice(0, 3).map(g => text(g, 26)).join('  /  '),
		meta: [item.ProductionYear, item.CommunityRating > 0 ? Number(item.CommunityRating).toFixed(1) + ' / 10' : '',
			minutes > 0 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' : '', text(item.OfficialRating, 14)].filter(Boolean).join('     '),
		credit: people.filter(p => p.Type === 'Director').slice(0, 2).map(p => text(p.Name)).join(', '),
		tracks: ['Audio', 'Subtitle'].map(kind => tracks.filter(t => t?.Type === kind).length),
		hero: {id: 'hero:' + item.Id, paths: [
			...(item.BackdropImageTags?.[0] || !hero ? [image(item.Id, 'Backdrop/0', item.BackdropImageTags?.[0], 1920)] : []),
			...(hero ? [image(hero, 'Backdrop/0', item.ParentBackdropImageTags?.[0], 1920)] : []),
			image(item.Id, 'Primary', tags?.Primary, 1280)
		]},
		logo: logo ? {id: 'logo:' + logo, paths: [image(logo, 'Logo', tags?.Logo || item.ParentLogoImageTag, 960)]} : null,
		cast
	};
}

export function previewCard(item, samples) {
	const options = detailOptions({Type: 'Movie', RunTimeTicks: 70800000000},
		['English', 'French', 'English', 'French', 'German', 'Spanish', 'Dutch'].map((Title, i) => ({
			Title, Index: i + 1, Type: i < 2 ? 'Audio' : 'Subtitle', Codec: i < 2 ? 'aac' : 'srt'
		})));
	return {...options, title: item.title, overview: 'A team follows the last of the winter light across an archipelago in the far north. Their journey takes them to a village at the edge of the sea, where a signal has gone quiet.',
		genres: 'Adventure  /  Mystery', meta: '2026     8.2 / 10     1h 58m', credit: 'River Ellis',
		tracks: [2, 5], hero: {src: item.src}, cast: samples.slice(1, 11).map((c, i) => ({
			name: 'Actor ' + (i + 1), role: 'Cast', src: c.src
		}))};
}
