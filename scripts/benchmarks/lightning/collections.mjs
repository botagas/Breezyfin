import {DISCOVERY_FEEDS} from '../../../src/constants/integrationEvents.js';
import {collection, openCollection} from './collection-pages.mjs';

export const gridRoutes = {
	movies: ['Movies', 7], library: ['Library', 7], homeSection: ['Home', 0],
	favorites: ['Favorites', 1], search: ['Search', 2], watchlist: ['Watchlist', 3],
	calendar: ['Calendar', 4], requests: ['My Requests', 7], discovery: ['Discover', 7],
	person: ['Cast', 7], similar: ['More like this', 7]
};
const feedName = feed => feed.replace(/([a-z])([A-Z])/g, '$1 $2');
const typeName = {Movie: 'Movies', Series: 'Shows', Episode: 'Episodes', Video: 'Videos'};

function calendarRange({anchor = new Date().toISOString().slice(0, 10), week = 0}) {
	// The plugin accepts UTC calendar dates, including both endpoints.
	const day = new Date(anchor);
	day.setUTCDate(day.getUTCDate() + 7 * week);
	const start = day.toISOString().slice(0, 10);
	day.setUTCDate(day.getUTCDate() + 6);
	return {anchor, start, end: day.toISOString().slice(0, 10)};
}

export function describe(route, options = {}) {
	const [section, tab] = gridRoutes[route];
	const title = options.title || section;
	const spec = {...options, section, route, title, tab};
	const suffix = [];
	let action = 'Filters';
	if (route === 'search') {
		suffix.push(options.term);
		action = 'Search options';
	} else if (route === 'calendar') {
		Object.assign(spec, calendarRange(options));
		const display = date => date.split('-').reverse().join('/');
		suffix.push(display(spec.start) + ' to ' + display(spec.end));
		action = 'Change week';
	} else if (route === 'discovery') {
		suffix.push(feedName(options.feed || 'Trending'));
		action = 'Change feed';
	} else if (route === 'homeSection' || route === 'similar') action = 'Browse';
	if (options.filter) suffix.push(typeName[options.filter]);
	if (options.status) suffix.push(options.status === 'IsPlayed' ? 'Watched' : 'Unwatched');
	return {...spec, action, heading: [title, ...suffix].join('   /   ')};
}

function offlineGrid(spec, rows) {
	const unavailable = ['requests', 'calendar', 'discovery'].includes(spec.route);
	const cards = spec.route === 'homeSection' ? rows.find(r => r.name === spec.title)?.items || [] :
		rows.flatMap(row => row.items.map((item, i) => ({...item, type: i % 2 ? 'Series' : 'Movie'})));
	const term = spec.term?.toLowerCase();
	const items = unavailable ? [] : cards.filter((item, i) =>
		(!term || item.title.toLowerCase().includes(term)) && (!spec.filter || spec.filter === item.type) &&
		(!spec.status || Boolean(i % 2) === (spec.status === 'IsPlayed')) &&
		(spec.route !== 'favorites' || i % 3 === 0) && (spec.route !== 'watchlist' || i % 5 === 0));
	return collection({...spec, heading: 'Samples   /   ' + spec.heading}, items, null, unavailable);
}

export function collections({api, data, rows, refresh, request, sheet, commit, search, message}) {
	function load(spec, mode = 'root') {
		async function read(signal) {
			if (spec.route === 'movies' && !spec.status) return {...await data.movies(signal), spec};
			if (!api) return offlineGrid(spec, rows);
			const page = spec.route === 'movies' ? await api.movies(signal, spec.status) : api.page(spec);
			return openCollection(spec, page, signal, refresh);
		}
		void request.run('Loading ' + spec.section, read, page => commit(page, mode),
			() => message(spec.section + ' unavailable', 'Back to return'));
	}
	function open(route, params, mode) {
		load(describe(route, params), mode);
	}
	function libraries() {
		if (!api) return open('movies');
		void request.run('Loading libraries', api.libraries, items => {
			sheet.open('allLibraries', 'Video libraries', items.map(item => ({
				label: item.title, run: () => open('library', item)
			})));
		}, () => message('Libraries unavailable', 'Back to return'));
	}
	function menu() {
		sheet.open('libraries', 'Libraries', [
			{label: 'Movies', run: () => open('movies')},
			{label: 'All video libraries', run: libraries},
			{label: 'My Requests', run: () => open('requests')},
			{label: 'Discover', run: () => open('discovery')}
		]);
	}
	function options(spec, pages) {
		const {route} = spec;
		const set = value => open(route, {...spec, ...value}, 'replace');
		const choices = [];
		const page = pages?.status();
		if (page?.failed || page?.stalled) choices.push({label: 'Load next page', run: () => pages.next()});
		if (route === 'calendar') {
			const week = spec.week || 0;
			for (const [label, offset] of [['Previous week', week-1], ['Next seven days', 0], ['Following week', week+1]]) {
				choices.push({label, selected: offset === week, run: () => set({week: offset})});
			}
		} else if (route === 'discovery') {
			for (const feed of DISCOVERY_FEEDS) {
				choices.push({label: feedName(feed),
					selected: feed === (spec.feed || 'Trending'), run: () => set({feed})});
			}
		} else if (route === 'homeSection' || route === 'similar') {
			choices.push({label: 'Search', run: () => search()}, {label: 'Libraries', run: menu});
		} else {
			if (route === 'search') choices.push({label: 'Edit search', run: () => search(spec.term)});
			const types = spec.types || ['Movie', 'Series'];
			if (route !== 'movies' && types.length > 1) {
				choices.push({label: 'All types', selected: !spec.filter, run: () => set({filter: ''})});
				for (const filter of types) {
					choices.push({label: typeName[filter] || filter,
						selected: spec.filter === filter, run: () => set({filter})});
				}
			}
			if (route === 'movies' || route === 'library') {
				for (const [label, status] of [['Any watch status', ''], ['Unwatched', 'IsUnplayed'], ['Watched', 'IsPlayed']]) {
					choices.push({label, selected: (spec.status || '') === status, run: () => set({status})});
				}
			}
		}
		sheet.open('filters', spec.action, choices);
	}
	return {open, menu, options};
}
