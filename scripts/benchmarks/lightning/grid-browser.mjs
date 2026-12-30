import {gridLayout} from './navigation.mjs';
import {pitch, slotCount} from './model.mjs';
import {gridFocus, gridAction} from './grid-focus.mjs';
import {header, focusColor, viewport} from './home-view.mjs';
import {skin} from './panel-skin.mjs';
import {filmSlot} from './shell-view.mjs';
import {backgroundPoster, posterSchedule} from './poster-schedule.mjs';

const selected = '#ecf6ffff';
const outline = '#ffffff29';

function movie(item) {
	return item?.id ? {...item, id: 'movie:' + item.id, gridPoster: true} : item;
}

export function gridLayer(view, textures, {bind, source, want, mounted, glass}) {
	const movies = view.$select('movies');
	const tiles = Array.from({length: slotCount}, (_, i) => movies.$select('movie' + i));
	const movieSlots = new Map();
	const backgroundSlots = new Set();
	let schedule, moved;
	let grid, focus, options, background, preload, windows = 0, updates = 0;
	const current = () => grid.items[grid.model.state().index];
	function deliver(slot, id) {
		if (movieSlots.get(id) !== slot || document.hidden) return false;
		bind(tiles[slot], 'art', filmSlot(slot), {id});
		return true;
	}
	function posterFor(slot, item) {
		const tile = tiles[slot];
		if (schedule) {
			const src = source(item);
			const eligible = src && src !== tile.art && backgroundSlots.has(slot) && !document.hidden;
			if (schedule.hold(slot, item?.id, eligible)) {
				if (tile.art) bind(tile, 'art', filmSlot(slot));
				return;
			}
		}
		bind(tile, 'art', filmSlot(slot), item);
	}
	function draw(byInput = false) {
		windows++;
		moved ||= byInput;
		const {focused} = focus;
		movieSlots.clear();
		backgroundSlots.clear();
		const {items, pages} = grid;
		const {index, target} = grid.model.state();
		const base = grid.model.base(target);
		const page = pages?.status();
		const retry = !page?.pending && (page?.failed || page?.stalled);
		movies.empty = items.length ? '' : grid.unavailable ? 'This integration is not available on the server.' :
			retry ? 'Press Down or open Options to load the next page.' :
				page && !page.exhausted ? 'Looking for items...' : grid.spec.empty || 'No items to show. Try another filter.';
		const scroll = base / 3 * pitch - target;
		movies.scroll = scroll;
		const count = page?.total ?? items.length;
		const noun = grid.spec.route === 'movies' ? ' film' : ' item';
		movies.count = retry ? 'Load more with Down' : count + noun + (count === 1 ? '' : 's');
		movies.action = retry ? 'Options' : grid.spec.action || 'Filters';
		movies.fill = focused === gridAction ? focusColor.fill : skin.well;
		movies.ink = focused === gridAction ? focusColor.ink : focusColor.idle;
		const cards = gridLayout(items, base, index);
		const assigned = new Set();
		const artwork = [movie(current()), background];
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
			tile.ring = active && focused === -1 ? 1 : 0;
			tile.edge = active && focused === -1 ? selected : outline;
			const poster = movie(item);
			artwork.push(poster);
			if (options.slots && poster.id) movieSlots.set(poster.id, slot);
			if (schedule && moved && backgroundPoster(slot, index, y + scroll)) backgroundSlots.add(slot);
			posterFor(slot, poster);
		}
		tiles.forEach((tile, i) => {
			if (!assigned.has(i)) {
				tile.shown = 0;
				posterFor(i);
			}
		});
		header(view, focused, grid.spec.tab);
		view.backdrop = source(background);
		want(artwork, byInput && options.defer);
		pages?.near(index);
	}

	function key(code) {
		const {target} = grid.model.state();
		if (!focus.key(code)) return false;
		const page = grid.pages?.status();
		if (code === 40 && (page?.failed || page?.stalled)) void grid.pages.next();
		if (target !== grid.model.state().target) glass.scroll();
		draw(true);
		return true;
	}
	function point(x, y) {
		const previous = focus.focused;
		const {index} = grid.model.state();
		if (!focus.point(x, y)) return false;
		if (previous !== focus.focused || index !== grid.model.state().index) draw(true);
		return true;
	}
	function refresh(id) {
		if (!options.slots) draw();
		else if (id === background?.id) view.backdrop = source(background);
		else {
			// A slot may have changed owner while the previous image was decoding.
			const slot = movieSlots.get(id);
			if (slot === undefined) return;
			posterFor(slot, {id});
			updates++;
		}
	}
	function enter(value, config) {
		grid = value;
		const {spec} = grid;
		background = config.background;
		options = config.options;
		preload = config.preload;
		moved = false;
		schedule = config.schedule && config.live && preload && options.slots ? posterSchedule(deliver) : null;
		focus = gridFocus(grid, spec.tab);
		windows = updates = 0;
		textures.labels.enter(config.live && config.retainLabels ? textures.events : null, textures.request);
		textures.movieText.active(options.layout && config.live);
		if (preload) view.$settings.set('viewportMargin', viewport(pitch));
		movies.heading = spec.heading || spec.title;
		movies.shown = 1;
		draw();
	}
	function hide() {
		schedule?.cancel();
		backgroundSlots.clear();
		movieSlots.clear();
		textures.labels.leave();
		textures.movieText.active(false);
		if (preload) view.$settings.set('viewportMargin', viewport());
		movies.shown = 0;
		movies.heading = movies.count = movies.action = movies.empty = '';
		tiles.forEach((tile, i) => {
			tile.title = tile.meta = tile.badge = '';
			bind(tile, 'art', filmSlot(i));
		});
		grid = focus = background = undefined;
	}
	function state() {
		const s = grid.model.state(), slot = s.index % slotCount;
		const image = tiles[slot].$select('img').node;
		const track = movies.$select('rail').node.globalTransform;
		return {...s, focused: focus.focused, imageY: Math.round(image.globalTransform?.ty), pages: grid.pages?.status(),
			empty: !grid.items.length, unavailable: Boolean(grid.unavailable),
			scroll: track ? grid.model.base(s.target) / 3 * pitch + 251 - Math.round(track.ty) : null,
			...mounted(filmSlot(slot), source(movie(current())), image)};
	}
	return {
		enter, hide, refresh, key, point, current, state, draw,
		get focused() { return focus.focused; },
		stats: () => ({windows, updates, schedule: schedule?.stats()}),
		suspend() { schedule?.cancel(); },
		reset() { windows = updates = 0; schedule = null; }
	};
}
