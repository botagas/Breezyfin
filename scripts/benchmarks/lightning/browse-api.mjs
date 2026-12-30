import {
	getItemFilterTags, getLibraryChildItems, getLatestMediaItems, getNextUpItems,
	getRecentlyAddedItems, getResumeMediaItems, getSeasonEpisodes, getSeriesSeasons, searchLibraryItemsPage
} from '../../../src/services/jellyfin/libraryApi.js';
import {getLikesWatchlist} from '../../../src/services/jellyfin/watchlistApi.js';
import {getCalendarEvents} from '../../../src/services/jellyfin/calendarApi.js';
import {getDiscoveryFeed} from '../../../src/services/jellyfin/discoveryApi.js';
import {getMyRequestItems} from '../../../src/services/jellyfin/requestsApi.js';

const strict = {throwOnError: true};
const asPage = result => ({
	Items: result.items, TotalRecordCount: result.totalRecordCount,
	more: result.hasMore, next: result.nextStartIndex
});

function homePage(api, row, count, offset) {
	switch (row) {
		case 'Continue Watching': return getResumeMediaItems(api, count, offset, strict);
		case 'Next Up': return getNextUpItems(api, count, offset, strict);
		case 'Recently Added': return getRecentlyAddedItems(api, count, offset, strict);
		case 'Latest Movies': return getLatestMediaItems(api, ['Movie'], count, offset, strict);
		case 'Latest TV Shows': return getLatestMediaItems(api, ['Series'], count, offset, strict);
		default: throw Error('Unknown Home row');
	}
}

export function browseApi(session, service) {
	const encode = encodeURIComponent;
	function plugin(signal) {
		const api = service(signal);
		return {
			...api, serverUrl: session.serverUrl,
			getItemFilterTags: (...args) => getItemFilterTags(api, ...args),
			getLibraryItems: (...args) => getLibraryChildItems(api, ...args)
		};
	}
	function page(spec) {
		const types = spec.filter ? [spec.filter] : spec.types || ['Movie', 'Series'];
		return async (startIndex, limit, signal) => {
			const api = service(signal, true);
			const options = {limit, startIndex};
			switch (spec.route) {
				case 'homeSection': return homePage(api, spec.title, limit, startIndex);
				case 'favorites':
					return getLibraryChildItems(api, null, types, limit, startIndex, {...strict, filters: 'IsFavorite'});
				case 'library':
					return getLibraryChildItems(api, spec.parent, types, limit, startIndex, {...strict, filters: spec.status});
				case 'search': {
					const result = await searchLibraryItemsPage(api, spec.term, types, limit, startIndex, signal);
					if (result.error) throw result.error;
					return asPage(result);
				}
				case 'watchlist': return asPage(await getLikesWatchlist(api, limit, startIndex, types));
				case 'requests': return asPage(await getMyRequestItems(plugin(signal), {
					...options, itemTypes: types, username: 'TestUser', throwOnError: true
				}));
				case 'calendar':
				case 'discovery': {
					const response = spec.route === 'calendar'
						? await getCalendarEvents(plugin(signal), {...options, start: spec.start, end: spec.end})
						: await getDiscoveryFeed(plugin(signal), spec.feed || 'Trending', options);
					return response.available ? asPage(response.result) : {Items: [], unavailable: true};
				}
				case 'person': {
					const params = new URLSearchParams({...options, personIds: spec.person, recursive: 'true',
						includeItemTypes: types.join(','), sortBy: 'PremiereDate', sortOrder: 'Descending',
						fields: 'Overview,ImageTags,BackdropImageTags,UserData'});
					return session.json('/Users/' + session.userId + '/Items?' + params, signal);
				}
				case 'similar': {
					const params = new URLSearchParams({...options, userId: session.userId});
					const result = await session.json('/Items/' + encode(spec.item) + '/Similar?' + params, signal);
					return {...result, more: false};
				}
				default: throw Error('Unknown collection');
			}
		};
	}
	return {
		page,
		async libraries(signal) {
			const {Items} = await session.json('/Users/' + session.userId + '/Views', signal);
			return Items.filter(row => row?.Id && ['movies','tvshows','mixed','homevideos','boxsets'].includes(row.CollectionType || 'mixed'))
				.map(row => ({title: row.Name, parent: row.Id,
					types: row.CollectionType === 'tvshows' ? ['Series'] : row.CollectionType === 'movies' ? ['Movie'] :
						row.CollectionType === 'homevideos' ? ['Video'] : ['Movie', 'Series']}));
		},
		seasons: (id, signal) => getSeriesSeasons(service(signal), encode(id)),
		episodes: (id, season, signal) => getSeasonEpisodes(service(signal), encode(id), encode(season)),
		async groups(signal) {
			const groups = await session.json('/SyncPlay/List', signal);
			if (!Array.isArray(groups)) throw Error('Invalid group list');
			return groups.map(g => ({title: String(g.GroupName || 'SyncPlay group').slice(0, 80),
				count: Array.isArray(g.Participants) ? g.Participants.length : 0}));
		}
	};
}
