import {artworkPool} from './artwork.mjs';
import {pager} from './catalog.mjs';
import {library, pitch, top, hit} from './model.mjs';
import {gridLayout, homeModel, themes} from './navigation.mjs';

export function browser(view, textures) {
	let controller, pages, pool, home, api, model, items, source, grid, homeRequest, error = '';
	let tab = 1, focused = -1, theme = 'elegant', scroll = 0, frame;
	let cards = [], windowBase = 0, total = 0;
	let requested, firstPage, firstArtwork, firstWindow, moves, horizontal = 0;

	const selected = () => model && (tab === 0 ? model.current() : items[model.state().index]);
	function reset() {
		window.cancelAnimationFrame(frame);
		controller?.abort();
		controller = new AbortController();
		pages?.dispose();
		pages = undefined;
		pool?.dispose();
		pool = undefined;
		api = home = grid = homeRequest = undefined;
		firstPage = firstArtwork = firstWindow = undefined;
		textures.clear();
		error = '';
	}
	function header() {
		const state = model?.state();
		const palette = themes[theme];
		for (let i = 0; i < 4; i++) {
			view['nav' + i] = focused === i ? palette.accent : i === tab ? '#ffffff' : palette.secondary;
			view['line' + i] = focused === i || (focused === -1 && i === tab) ? 1 : 0;
		}
		view.tab3 = api ? 'Sign out' : 'Connect';
		view.counter = source + (state ? '   /   ' + (state.index + 1) + ' of ' + (tab ? total : state.limit) : '');
		view.status = error || (pages?.status().failed && tab === 1 ? 'Page failed. Select Movies to retry.' :
			(!model ? 'Loading' : ''));
	}
	function drawArt() {
		for (const {slot, item} of cards) {
			const url = item.src || pool?.url(item.id) || '';
			textures.bind(slot, url);
			if (view['art' + slot] !== url) view['art' + slot] = url;
		}
		if (model?.state().details) {
			const item = selected();
			view.cover = item.src || pool?.url(item.id) || '';
		}
		if (pool && cards.length) {
			if (pool.url(selected().id)) firstArtwork ??= Math.round(performance.now() - requested);
			if (cards.every(({item}) => pool.url(item.id))) firstWindow ??= Math.round(performance.now() - requested);
		}
	}
	function render() {
		header();
		const state = model?.state();
		if (tab === 0 && model) {
			const layout = model.layout(scroll, horizontal);
			cards = layout.cards;
			windowBase = layout.base;
		} else {
			windowBase = model?.base(scroll) || 0;
			cards = model ? gridLayout(items, windowBase, state.index) : [];
		}
		view.offset = top + windowBase / 3 * pitch - Math.round(scroll);
		const shown = new Set();
		for (const {slot, item, active, label, x, y} of cards) {
			shown.add(slot);
			view['x' + slot] = x;
			view['y' + slot] = y;
			view['labelX' + slot] = label ? 24 - x : 0;
			view['shown' + slot] = 1;
			view['label' + slot] = label || '';
			view['edge' + slot] = focused === -1 && active ? view.accent : view.border;
			view['tag' + slot] = item.badge ? 1 : 0;
			for (const field of ['title', 'meta', 'badge']) view[field + slot] = item[field];
		}
		for (let i = 0; i < 12; i++) {
			if (shown.has(i)) continue;
			textures.bind(i, '');
			view['shown' + i] = 0;
			view['art' + i] = view['title' + i] = view['label' + i] = view['meta' + i] = view['badge' + i] = '';
		}
		view.open = state?.details ? 1 : 0;
		const currentItem = selected();
		if (state?.details) {
			view.heading = currentItem.title;
			view.year = currentItem.meta;
			view.description = currentItem.overview || '';
			view.action = currentItem.id && ['Movie', 'Episode'].includes(currentItem.type) ? 'OK: muted file test     Back: browse' : 'Back to browse';
		} else {
			view.cover = view.heading = view.year = view.description = '';
		}
		pool?.update(cards.slice().sort((a, b) => Number(b.active) - Number(a.active)).map(entry => entry.item));
		drawArt();
	}
	function change(action) {
		const before = model.state();
		if (!action()) return false;
		const after = model.state();
		if (after.row !== before.row) horizontal = after.origin;
		if (tab === 1 && pages) pages.near(after.index);
		render();
		if (before.target !== after.target || before.origin !== after.origin || before.row !== after.row) {
			window.cancelAnimationFrame(frame);
			const start = performance.now(), from = scroll, fromX = horizontal;
			moves++;
			const animate = () => {
				const t = Math.min(1, (performance.now() - start) / 230);
				const fraction = 1 - (1 - t) ** 3;
				scroll = from + (after.target - from) * fraction;
				const next = tab ? model.base(scroll) : Math.floor(scroll / pitch) * 3;
				const oldColumn = Math.floor(horizontal);
				if (!tab) horizontal = t === 1 ? after.origin : fromX + (after.origin - fromX) * fraction;
				if (windowBase !== next || Math.floor(horizontal) !== oldColumn) render();
				else {
					view.offset = top + next / 3 * pitch - Math.round(scroll);
					if (fromX !== after.origin && !tab) {
						for (const {row, column, label, slot} of cards) {
							if (row !== after.row) continue;
							const delta = Math.round((column - horizontal) * 652);
							view['x' + slot] = 24 + delta;
							if (label) view['labelX' + slot] = -delta;
						}
					}
				}
				if (t < 1) frame = window.requestAnimationFrame(animate);
			};
			frame = window.requestAnimationFrame(animate);
		}
		return true;
	}
	function show(nextTab, nextModel) {
		window.cancelAnimationFrame(frame);
		focused = -1;
		tab = nextTab;
		model = nextModel;
		scroll = model?.state().target || 0;
		horizontal = model?.state().origin || 0;
		render();
	}
	function offline(data, label) {
		reset();
		items = data;
		total = items.length;
		source = label;
		moves = 0;
		show(1, library(items));
	}
	async function live(session, queries) {
		reset();
		api = queries;
		items = [];
		total = moves = 0;
		firstPage = firstArtwork = firstWindow = undefined;
		requested = performance.now();
		source = 'TestUser';
		pool = artworkPool(session.blob, drawArt);
		show(1, null);
		const {signal} = controller;
		try {
			const read = await api.movies(signal);
			if (signal.aborted) return;
			pages = pager(read, () => {
				const status = pages.status();
				items = pages.items;
				total = status.total ?? items.length;
				if (items.length && !grid) {
					grid = library(items, true);
					firstPage = Math.round(performance.now() - requested);
				}
				if (tab !== 1) return;
				if (!items.length && status.exhausted) error = 'No movies in this library';
				model = grid;
				render();
			});
			await pages.next();
		} catch {
			if (!signal.aborted) message('Could not open Movies. Check the server and reconnect.');
		}
	}
	function message(value) {
		error = value;
		header();
	}
	async function open(index) {
		error = '';
		if (index === 2) {
			theme = theme === 'elegant' ? 'classic' : 'elegant';
			Object.assign(view, themes[theme]);
			render();
			return;
		}
		if (!api) {
			if (index === 0) message('Connect as TestUser for live Home rows');
			else show(1, model);
			return;
		}
		if (index === 1) {
			show(1, grid);
			if (pages?.status().failed) await pages.next();
			return;
		}
		if (home) return show(0, home);
		show(0, null);
		const {signal} = controller;
		homeRequest ??= api.home(signal);
		const rows = await homeRequest;
		if (signal.aborted || tab !== 0 || home) return;
		homeRequest = undefined;
		if (rows.length) {
			home = homeModel(rows);
			show(0, home);
		} else message('Home unavailable. Select Home to retry.');
	}
	function key(code, activate) {
		if (focused !== -1) {
			if (code === 37 || code === 39) focused = (focused + (code === 37 ? 3 : 1)) % 4;
			if (code === 40 || code === 461 || code === 27) focused = -1;
			if (code === 13) activate(focused);
			else render();
			return true;
		}
		if (code === 38 && !model?.state().details && (!model || (tab ? model.state().index < 3 : model.state().row === 0))) {
			focused = tab;
			render();
			return true;
		}
		if (code === 13 && !model) { activate(tab); return true; }
		if (!model || !change(() => model.key(code))) {
			if (code !== 461 && code !== 27) return true;
			if (tab === 0) { activate(1); return true; }
			return false;
		}
		return true;
	}
	function point(x, y, click) {
		if (!model) return;
		if (model.state().details) {
			if (click) change(() => model.key(461));
			return;
		}
		focused = -1;
		const found = change(() => tab
			? model.select(hit(x, y, scroll, model.state().limit), false)
			: model.point(x, y, scroll, horizontal));
		if (found && click) change(() => model.key(13));
	}
	return {
		offline, live, open, message, key, point, selected, reset,
		state() {
			const id = selected()?.id;
			const url = id && pool?.url(id);
			const slot = cards.find(entry => entry.active)?.slot;
			return {
				...model?.state(), tab, focused, source, theme, total, moves, scroll: Math.round(scroll),
				horizontal: Math.round(horizontal * 652) / 652,
				pages: pages?.status(), art: pool?.stats(), bound: Boolean(url), drawn: textures.has(slot, url),
				textureErrors: textures.errors, firstPage, firstArtwork, firstWindow
			};
		}
	};
}
