import {actions, castSlots, detailsModel} from './detail-model.mjs';
import {filmSlot, actorSlot} from './shell-view.mjs';
import {gridLayout} from './navigation.mjs';
import {hit, pitch, slotCount} from './model.mjs';
import {headerHit, menu, motionGlass, railMotion, actions as icons} from './home-scene.mjs';
import {header, focusColor, viewport} from './home-view.mjs';
import {browseHome} from './home-browser.mjs';
import {artworkPool} from './artwork.mjs';
import {queries} from './queries.mjs';
import {routeRequest, catalog} from './shell-data.mjs';

const clear = '#00000000';
const selected = '#ecf6ffff';
const outline = '#ffffff29';
const highlight = '#c9e6ff73';
const libraries = menu.length + icons.indexOf('Libraries');
const appearance = menu.length + icons.indexOf('Appearance');
const account = menu.length + icons.indexOf('Account');
const modes = ['lens', 'reference'];

function movie(item) {
	return item.id ? {...item, id: 'movie:' + item.id} : item;
}

function mounted(textures, key, url, node) {
	const bound = Boolean(url && node?.src === url);
	return {bound, drawn: Boolean(bound && textures.has(key, url) && node.isRenderable && node.texture?.state === 'loaded')};
}

export function browser(view, textures, {message, account: authenticate}) {
	let pool, data, route = 'home', origin, popup = '', style = 'lens';
	let grid, focused = -1, detail, model, background;
	const movies = view.$select('movies'), feature = view.$select('feature');
	const info = view.$select('info'), cast = view.$select('cast'), choices = view.$select('choices');
	const tiles = Array.from({length: slotCount}, (_, i) => movies.$select('movie' + i));
	let sectionTarget = 0, glass, preload = false;
	const slide = railMotion(offset => {
		info.offset = -offset;
		cast.offset = 1080 - offset;
		info.shown = offset === 1080 ? 0 : 1;
		cast.shown = offset === 0 ? 0 : 1;
		if (offset === sectionTarget) glass.reset();
	}, window, 540);
	glass = motionGlass(live => {
		if (route === 'details' && (sectionTarget || slide.value)) view.glass = 'plainScene';
		else if (route === 'details') view.glass = live ? 'detailLens' : 'detailTint';
		else if (style === 'reference') view.glass = live ? 'homeGlass' : 'homeStatic';
		else view.glass = live ? 'navLens' : 'navTint';
	});
	const home = browseHome(view, textures, {shared: () => pool, motionStyle: glass});
	const request = routeRequest(label => message(label, label ? 'Back to cancel' : ''));
	const source = item => item?.src || (item && pool?.url(item.id)) || '';
	const want = list => pool?.update(list.filter(item => item?.paths?.length));
	const current = () => grid.items[grid.model.state().index];
	function bind(node, field, slot, item) {
		const url = source(item);
		textures.bind(slot, url);
		if (node[field] !== url) node[field] = url;
	}
	function drawMovies() {
		const {items, pages} = grid;
		const {index, target} = grid.model.state();
		const base = grid.model.base(target);
		const page = pages?.status();
		movies.scroll = base / 3 * pitch - target;
		movies.count = page?.failed ? 'Loading failed   /   Retry with Down' : (page?.total ?? items.length) + ' films';
		const cards = gridLayout(items, base, index);
		const assigned = new Set();
		for (const {slot, item, active, x, y} of cards) {
			assigned.add(slot);
			const tile = tiles[slot];
			// The renderer culls the component wrapper before it visits the image.
			movies['left'+slot] = x;
			movies['top'+slot] = y;
			tile.shown = 1;
			tile.title = item.title || '';
			tile.meta = item.meta || '';
			tile.badge = item.badge || '';
			tile.tag = item.badge ? 1 : 0;
			tile.ring = active && focused < 0 ? 1 : 0;
			tile.edge = active && focused < 0 ? selected : outline;
			bind(tile, 'art', filmSlot(slot), movie(item));
		}
		tiles.forEach((tile, i) => {
			if (!assigned.has(i)) {
				tile.shown = 0;
				bind(tile, 'art', filmSlot(i));
			}
		});
		header(view, focused, libraries);
		view.backdrop = source(background);
		want([movie(current()), background, ...cards.map(c => movie(c.item))]);
		pages?.near(index);
	}
	function gridKey(code) {
		const before = grid.model.state();
		if (focused >= 0) {
			if (code === 37 || code === 39) focused = (focused + (code === 37 ? -1 : 1) + account + 1) % (account + 1);
			if ([27, 40, 461].includes(code)) focused = -1;
		} else if (code === 38 && before.index < 3) focused = libraries;
		else {
			if (code === 40 && grid.pages?.status().failed) void grid.pages.next();
			grid.model.key(code);
		}
		if (before.target !== grid.model.state().target) glass.scroll();
		drawMovies();
	}
	function drawDetails() {
		const {focus, section, first, person} = model.state();
		if (sectionTarget !== section * 1080) {
			sectionTarget = section * 1080;
			glass.reset();
			slide.move(sectionTarget, true);
		}
		actions.forEach((_, i) => {
			info['button'+i] = focus === i ? focusColor.fill : clear;
			info['ink'+i] = focus === i ? focusColor.ink : focusColor.idle;
		});
		bind(feature, 'art', 'hero', detail.hero);
		info.logo = source(detail.logo);
		cast.toggle = person < 0 ? highlight : clear;
		const people = detail.cast.slice(first, first + castSlots);
		for (let i = 0; i < castSlots; i++) {
			const p = people[i];
			cast['show'+i] = p ? 1 : 0;
			cast['name'+i] = p?.name || '';
			cast['role'+i] = p?.role || '';
			cast['edge'+i] = first + i === person ? selected : outline;
			bind(cast, 'art'+i, actorSlot(i), p);
		}
		want([detail.hero, detail.logo, ...people]);
	}
	function refresh() {
		if (route === 'home') home.refresh();
		else if (route === 'movies') drawMovies();
		else drawDetails();
	}
	function setGridMargin(enabled) {
		if (preload) view.$settings.set('viewportMargin', viewport(enabled ? pitch : 0));
	}
	function hide() {
		if (route === 'home') home.hide();
		if (route === 'movies') {
			setGridMargin(false);
			movies.shown = 0;
			tiles.forEach((tile, i) => {
				tile.title = tile.meta = tile.badge = '';
				bind(tile, 'art', filmSlot(i));
			});
		}
		if (route === 'details') {
			sectionTarget = 0;
			slide.move(0, false);
			info.shown = feature.shown = cast.shown = 0;
			info.plain = 1;
			info.title = info.meta = info.genres = info.credit = info.overview = info.logo = '';
			cast.title = cast.overview = '';
			bind(feature, 'art', 'hero');
			for (let i = 0; i < castSlots; i++) {
				cast['name'+i] = cast['role'+i] = '';
				bind(cast, 'art'+i, actorSlot(i));
			}
			model = detail = undefined;
		}
		view.backdrop = '';
	}
	function change(next) {
		hide();
		route = next;
		glass.reset();
		view.header = route === 'details' ? 0 : 1;
		view.heading = route === 'movies' ? 'Library' : pool ? 'Home' : 'Home Lab';
		if (route === 'home') home.resume();
		else if (route === 'movies') {
			setGridMargin(true);
			movies.shown = 1;
			drawMovies();
		}
	}
	function openDetails(item) {
		void request.run('Loading details', signal => data.details(item, signal), value => {
			origin = route;
			change('details');
			detail = value;
			model = detailsModel(detail.cast.length);
			info.shown = feature.shown = 1;
			info.title = cast.title = detail.title;
			info.genres = detail.genres;
			info.meta = detail.meta;
			info.credit = detail.credit;
			info.overview = cast.overview = detail.overview;
			cast.count = 'Cast   ' + detail.cast.length;
			drawDetails();
		}, () => message('Details unavailable', 'Back to return'));
	}
	function library() {
		void request.run('Loading movies', signal => data.movies(signal), value => {
			grid = value;
			focused = -1;
			change('movies');
		}, () => message('Movies unavailable', 'Back to return'));
	}
	function choose(name = '') {
		popup = name;
		choices.title = name === 'libraries' ? 'Libraries' : 'Glass style';
		choices.option = name === 'libraries' ? 'Movies' : style === 'lens' ? 'Use Breezyfin toolbar' : 'Use lens toolbar';
		choices.shown = name ? 1 : 0;
	}
	function setStyle(value) {
		if (!modes.includes(value)) return false;
		style = value;
		glass.reset();
		return true;
	}
	function confirm() {
		const value = popup;
		choose();
		if (value === 'libraries') library();
		else setStyle(style === 'lens' ? 'reference' : 'lens');
	}
	function activate(i) {
		if (i === libraries || i === appearance) return choose(i === libraries ? 'libraries' : 'appearance');
		if (i === account) return authenticate();
		if (i === 0) {
			if (route === 'movies') change('home');
			if (home.state().focused >= 0) home.key(40);
		} else if (i >= 0) message(menu[i]?.[0] || icons[i-menu.length], 'Navigation preview   /   Back to return');
		else if (route === 'movies') openDetails(current());
		else if (home.state().more) message(home.title(), 'Row preview   /   Back to return');
		else openDetails(home.current());
	}
	function preview() {
		const {section, person, focus} = model.state();
		if (!section && focus === 6) return change(origin);
		if (section && person < 0) {
			model.key(40);
			return drawDetails();
		}
		const label = section ? detail.cast[person].name : actions[focus][0];
		const hint = !section && focus < 2 ? detail.tracks[focus] + ' tracks available' : 'Read-only preview';
		message(label, hint + '   /   Back to return');
	}
	function input(code) {
		const back = code === 27 || code === 461;
		if (popup) {
			if (back) choose();
			else if (code === 13) confirm();
		} else if (route === 'details') {
			if (back) change(origin);
			else if (code === 13) preview();
			else {
				model.key(code);
				drawDetails();
			}
		} else if (route === 'movies') {
			if (back && focused < 0) change('home');
			else if (code === 13) activate(focused);
			else gridKey(code);
		} else {
			const s = home.state();
			if (code === 13) activate(s.focused);
			else if (back && s.focused < 0 && !s.more) {
				if (!pool) return false;
				authenticate();
			} else home.key(code);
		}
		return true;
	}
	function pointer(x, y, click) {
		if (popup) {
			if (click) {
				if (x >= 1259 && x <= 1798 && y >= 196 && y <= 306) confirm();
				else choose();
			}
			return;
		}
		if (route === 'details') {
			if (slide.value !== sectionTarget) return;
			const section = model.state().section;
			if (!section && x >= 1650 && y > 925) {
				if (click) model.cast(-1);
			} else if (model.point(x, y) && click && section === model.state().section) return preview();
			drawDetails();
			return;
		}
		const index = headerHit(x, y);
		if (route === 'home') {
			if (index >= 0) home.focus(index);
			else if (!home.point(x, y)) return;
		} else {
			if (index < 0 && !grid.model.select(hit(x, y, grid.model.state().target, grid.items.length), false)) return;
			focused = index;
			drawMovies();
		}
		if (click) activate(index);
	}
	function state() {
		const common = {
			route, popup, style, preload, tab: route === 'movies' ? 1 : 0, mode: glass.mode,
			details: route === 'details' || Boolean(view.modal) || Boolean(popup),
			pending: request.pending, art: pool?.stats(), textureErrors: textures.errors,
			shader: view.$select('scene')?.node.shader?.shaderKey, rtt: view.$select('scene')?.node.rtt
		};
		if (route === 'home') return {...home.state(), ...common};
		if (route === 'movies') {
			const s = grid.model.state(), slot = s.index % slotCount;
			const image = tiles[slot].$select('img').node;
			const track = movies.$select('rail').node.globalTransform;
			return {...s, ...common, focused, imageY: Math.round(image.globalTransform?.ty), pages: grid.pages?.status(),
				scroll: track ? grid.model.base(s.target) / 3 * pitch + 251 - Math.round(track.ty) : null,
				...mounted(textures, filmSlot(slot), source(movie(current())), image)};
		}
		const first = detail.cast[model.state().first];
		return {logoSize: info.plain ? null : [info.logoWidth, info.logoHeight],
			...model.state(), ...common, offset: slide.value, settled: slide.value === sectionTarget,
			...mounted(textures, 'hero', source(detail.hero), feature.$select('hero').node),
			castDrawn: mounted(textures, actorSlot(0), source(first), cast.$select('actor0').node).drawn};
	}
	function reset() {
		request.cancel();
		choose();
		hide();
		data?.dispose();
		pool?.dispose();
		grid = pool = data = background = undefined;
		home.reset();
		route = 'home';
		preload = false;
		view.header = 1;
		glass.reset();
	}
	return {
		input, pointer, state, reset, glass, matchesOrder: home.matchesOrder,
		cancel: request.cancel,
		show(rows, session) {
			reset();
			const samples = session ? [] : rows.flatMap(r => r.items);
			pool = session ? artworkPool(session.blob, refresh) : undefined;
			data = catalog(session ? queries(session) : null, samples, () => {
				if (route === 'movies') drawMovies();
			});
			background = rows[0].items[0].backdrop;
			home.show(rows, session);
		},
		suspend() {
			request.cancel();
			if (route === 'details') slide.move(sectionTarget, false);
			home.suspend();
		},
		controls: {
			setStyle,
			setPreload(enabled) {
				if (route !== 'home' || popup || view.modal || typeof enabled !== 'boolean') return false;
				preload = enabled;
				return true;
			},
			setRetention(entries) {
				if (!pool || route !== 'home' || popup || view.modal || ![36, 84].includes(entries)) return false;
				return pool.setCapacity(entries);
			},
			matchesMovies(order) {
				if (!pool || !grid) return false;
				const ids = grid.items.slice(0, 3).map(item => item.id).join('|');
				return ids.split('').reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 0) === order;
			}
		}
	};
}
