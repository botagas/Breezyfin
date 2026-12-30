import {applyNativeAudioTrackSelection} from '../../../src/utils/trackMatching.js';
import {shellPanels} from './shell-panels.mjs';
import {playbackPanel} from './player-browser.mjs';
import {paintPlayer} from './player-view.mjs';
import {activateDetail} from './detail-actions.mjs';
import {detailsModel} from './detail-model.mjs';
import {headerHit, menu, motionGlass, actions as icons} from './home-scene.mjs';
import {browseHome} from './home-browser.mjs';
import {gridLayer} from './grid-browser.mjs';
import {gridAction} from './grid-focus.mjs';
import {detailLayer} from './detail-browser.mjs';
import {choiceSheet} from './choice-sheet.mjs';
import {paintChoices} from './choice-view.mjs';
import {searchInput} from './search-input.mjs';
import {paintSearch} from './search-view.mjs';
import {routeStack} from './route-stack.mjs';
import {collections} from './collections.mjs';
import {artworkPool} from './artwork.mjs';
import {bitmapHandoff} from './bitmap-handoff.mjs';
import {posterCrop} from './poster-crop.mjs';
import {queries} from './queries.mjs';
import {routeRequest, catalog} from './shell-data.mjs';

const libraries = menu.length + icons.indexOf('Libraries');
const appearance = menu.length + icons.indexOf('Appearance');
const account = menu.length + icons.indexOf('Account');
const modes = ['lens', 'reference'];
const shellEntries = 84;
const defaults = {defer: true, slots: true, layout: true};
const artworkDefaults = {handles: false, crop: false, schedule: false};

function mounted(textures, key, url, node) {
	const bound = Boolean(url && node?.src === url);
	return {bound, drawn: Boolean(bound && textures.has(key, url) && node.isRenderable && node.texture?.state === 'loaded')};
}

export function browser(view, textures, {message, account: authenticate}) {
	let pool, api, owner, data, lists, restart, background, style = 'lens';
	let options = defaults, retainLabels = true, preload = false;
	let policy = artworkDefaults, cropper;
	const routes = routeStack();
	let step = routes.current();
	const choices = view.$select('choices'), query = view.$select('query');
	let covered = false;
	const sheet = choiceSheet(content => {
		paintChoices(choices, content);
		onPanel();
	});
	const search = searchInput(content => {
		paintSearch(query, content);
		onPanel();
	}, term => {
		lists.open('search', {term, types: ['Movie', 'Series', 'Episode']});
	});
	const glass = motionGlass(applyGlass);
	const home = browseHome(view, textures, {shared: () => pool, motionStyle: glass});
	const request = routeRequest(label => message(label, label ? 'Back to cancel' : ''));
	const source = item => item?.src || (item && pool?.url(item.id)) || '';
	const want = (list, defer = false) => pool?.update(list.filter(item => item?.paths?.length), {defer});
	function bind(node, field, slot, item) {
		const url = source(item);
		textures.bind(slot, url);
		if (node[field] !== url) node[field] = url;
	}
	const artwork = {source, want, bind, glass, mounted: (...args) => mounted(textures, ...args)};
	const grid = gridLayer(view, textures, artwork);
	const details = detailLayer(view, {...artwork, action: detailAction});
	const playerView = view.$select('player');
	const player = playbackPanel({
		sheet, paint: content => paintPlayer(playerView, content),
		selectNative: applyNativeAudioTrackSelection,
		showVideo: active => { view.sceneOpacity = active ? 0 : 1; },
		restore() {
			view.sceneOpacity = 1;
			details.showControls(true);
			glass.reset();
		}
	});
	const panels = shellPanels(view, {
		sheet, authenticate, message, request, openDetails, onPanel,
		setHome: rows => home.show(rows, owner),
		read: () => ({live: Boolean(pool), style, mode: glass.mode, preload, labels: retainLabels}),
		metrics: () => ({memory: textures.memory?.(), art: pool?.stats(), text: textures.movieText.stats(),
			retained: textures.labels.stats(), errors: textures.errors}),
		display: {style: setStyle, mode: glass.set,
			preload: value => { preload = value; }, labels: value => { retainLabels = value; }}
	});
	const popup = () => sheet.name || (search.state().editing ? 'search' : panels.active ? 'sections' : '');
	function onPanel() {
		const open = Boolean(popup());
		if (covered === open) return;
		covered = open;
		view.header = step.route === 'details' || open ? 0 : 1;
		glass.reset();
	}
	function applyGlass(live) {
		if (covered) view.glass = live ? 'panelFrost' : 'panelDim';
		else if (step.route === 'details' && (details.lower || player.active)) view.glass = 'plainScene';
		else if (step.route === 'details') view.glass = live ? 'detailLens' : 'detailTint';
		else if (style === 'reference') view.glass = live ? 'homeGlass' : 'homeStatic';
		else view.glass = live ? 'navLens' : 'navTint';
	}
	function afterPanel() {
		if (!panels.active && step.route === 'home') panels.applyHome();
	}
	function refresh(id) {
		if (step.grid) grid.refresh(id);
		else if (step.route === 'details') details.draw();
		else home.refresh();
	}
	function hide() {
		if (step.grid) grid.hide();
		else if (step.route === 'details') details.hide();
		else home.hide();
		cropper?.release();
		view.backdrop = '';
	}
	function visit(next, mode) {
		hide();
		step = next ? routes.enter(next, mode) : routes.back();
		view.header = step.route === 'details' ? 0 : 1;
		view.heading = step.grid ? (step.grid.spec.tab === 7 ? 'Library' : 'Browse') : pool ? 'Home' : 'Home Lab';
		glass.reset();
		if (step.grid) {
			grid.enter(step.grid, {background, options, retainLabels, preload, live: Boolean(pool), schedule: policy.schedule});
		} else if (step.route === 'details') details.enter(step);
		else if (!panels.applyHome()) home.resume();
	}
	function openDetails(item, mode) {
		if (!item) return;
		if (item.mediaId === null) {
			sheet.open('listing', item.title, [
				{label: item.meta || 'External listing', hint: item.overview || 'Not available for playback in this library.'},
				{label: 'Search library', run: () => search.open(item.title)}
			]);
			return;
		}
		const target = item.mediaId ? {...item, id: item.mediaId} : item;
		void request.run('Loading details', signal => data.details(target, signal), detail => {
			visit({route: 'details', detail, model: detailsModel(detail.cast.length)}, mode);
		}, () => message('Details unavailable', 'Back to return'));
	}
	function setStyle(value) {
		if (!modes.includes(value)) return false;
		style = value;
		glass.reset();
		return true;
	}
	function activate(i) {
		if (i === libraries) return lists.menu();
		if (i === appearance) {
			return sheet.open('appearance', 'Glass style', [
				{label: style === 'lens' ? 'Use Breezyfin toolbar' : 'Use lens toolbar',
					run: () => setStyle(style === 'lens' ? 'reference' : 'lens')},
				...['adaptive', 'live', 'static'].map(value => ({label: value[0].toUpperCase() + value.slice(1) + ' glass',
					selected: value === glass.mode, run: () => glass.set(value)})),
				{label: 'Settings', run: panels.settings}
			]);
		}
		if (i === account) return panels.account();
		if (i === 0) {
			if (step.grid) visit({route: 'home'});
			if (home.state().focused >= 0) home.key(40);
		} else if (i === 1) lists.open('favorites');
		else if (i === 2) search.open(step.grid?.spec.term);
		else if (i === 3) lists.open('watchlist');
		else if (i === 4) lists.open('calendar');
		else if (i === 5) panels.social();
		else if (i === gridAction) lists.options(step.grid.spec, step.grid.pages);
		else if (step.grid) openDetails(grid.current());
		else if (home.state().more) lists.open('homeSection', {title: home.title()});
		else openDetails(home.current());
	}
	function detailAction() {
		activateDetail(step, {
			sheet, visit, lists, redraw: details.draw, message, api, request, openDetails,
			player(detail, episodes) {
				details.showControls(false);
				player.open(detail, episodes, owner, panels.playback);
				glass.reset();
			}
		});
	}
	function input(code) {
		if (sheet.key(code)) {
			if (player.active && !sheet.name) player.reveal();
			return true;
		}
		if (panels.key(code)) {
			afterPanel();
			return true;
		}
		if (search.key(code) || player.key(code)) return true;
		const back = code === 27 || code === 461;
		if (step.route === 'details') {
			if (back) visit();
			else details.key(code);
		} else if (step.grid) {
			if (code === 13) activate(grid.focused);
			else if (!grid.key(code)) visit();
		} else {
			const s = home.state();
			if (code === 13) activate(s.focused);
			else if (back && s.focused < 0 && !s.more) {
				if (!pool) return false;
				panels.account();
			} else home.key(code);
		}
		return true;
	}
	function pointer(x, y, click) {
		if (sheet.point(x, y, click)) {
			if (player.active && !sheet.name) player.reveal();
			return;
		}
		if (panels.point(x, y, click)) return afterPanel();
		if (search.point(x, y, click) || player.point(x, y, click)) return;
		if (step.route === 'details') return details.point(x, y, click);
		if (step.grid) {
			if (grid.point(x, y) && click) activate(grid.focused);
			return;
		}
		const index = headerHit(x, y);
		if (index >= 0) home.focus(index);
		else if (!home.point(x, y)) return;
		if (click) activate(index);
	}
	function state() {
		const common = {
			route: step.route, popup: popup(), choice: sheet.index, style, preload, tab: step.grid ? 1 : 0, mode: glass.mode,
			details: step.route === 'details' || Boolean(view.modal) || Boolean(popup()),
			pending: request.pending, message: Boolean(view.modal), art: pool?.stats(), textureErrors: textures.errors,
			shader: view.$select('scene')?.node.shader?.shaderKey, rtt: view.$select('scene')?.node.rtt
		};
		const content = step.grid ? grid.state() : step.route === 'details' ? details.state() : home.state();
		return {...content, ...common, ...search.state(), ...player.state(), ...panels.state(),
			...(step.detail ? {tracks: step.detail.selected.slice(), marks: step.detail.marks.slice()} : {})};
	}
	function reset() {
		request.cancel();
		player.close();
		sheet.close();
		search.reset();
		panels.reset();
		hide();
		routes.clear();
		step = routes.current();
		data?.dispose();
		pool?.dispose();
		cropper?.dispose();
		cropper = undefined;
		options = defaults;
		policy = artworkDefaults;
		retainLabels = true;
		textures.labels.enter(null);
		grid.reset();
		textures.movieText.reset();
		restart = textures.handoff = undefined;
		api = lists = owner = pool = data = background = undefined;
		home.reset();
		preload = false;
		style = 'lens';
		view.header = 1;
		glass.set('adaptive');
	}
	function show(rows, session, enabled = true, settings = artworkDefaults) {
		reset();
		const samples = session ? [] : rows.flatMap(r => r.items);
		preload = Boolean(session);
		if (session) {
			restart = (next, value) => show(rows, session, next, value);
			policy = settings;
			if (enabled && policy.crop) cropper = posterCrop(undefined, () => step.grid && !document.hidden);
			if (enabled) textures.handoff = bitmapHandoff(undefined, cropper);
			pool = artworkPool(session.blob, refresh, {
				maxEntries: shellEntries, handoff: textures.handoff, handles: enabled && policy.handles
			});
			owner = session;
			api = queries(session);
		}
		panels.init(rows, api);
		data = catalog(api, samples, () => {
			if (step.route === 'movies' && !step.grid.spec.status) grid.draw();
		});
		lists = collections({
			api, data, rows, request, message, sheet, search: search.open,
			refresh: page => { if (step.grid === page) grid.draw(); },
			commit: (page, mode) => visit({route: page.spec.route, grid: page}, mode)
		});
		background = rows[0].items[0].backdrop;
		home.show(rows, session);
	}
	return {
		input, pointer, type: search.type, state, reset, show, glass, matchesOrder: home.matchesOrder,
		cancel: request.cancel,
		suspend() {
			request.cancel();
			if (step.grid) grid.suspend();
			cropper?.release();
			if (player.active) {
				sheet.close();
				player.close();
			}
			textures.labels.leave();
			if (step.route === 'details') details.suspend();
			home.suspend();
		},
		controls: {
			setStyle,
			setLabelRetention(enabled) {
				if (typeof enabled !== 'boolean' || !pool || step.route !== 'home' || popup() || view.modal ||
					request.pending || pool.stats().pending) return false;
				retainLabels = enabled;
				return true;
			},
			labelStats: () => ({enabled: retainLabels, ...textures.labels.stats()}),
			setMovieOptions(value) {
				if (!pool || step.route !== 'home' || popup() || view.modal || request.pending || pool.stats().pending ||
					!value || Object.keys(defaults).some(key => typeof value[key] !== 'boolean')) return false;
				if (options.layout !== value.layout) textures.movieText.reset();
				options = {defer: value.defer, slots: value.slots, layout: value.layout};
				return true;
			},
			movieStats: () => ({...options, ...grid.stats(), text: textures.movieText.stats()}),
			bitmapStats: () => textures.handoff ? {
				...textures.handoff.stats(), policy: {...policy}, crop: cropper?.stats()
			} : null,
			restartArtwork(enabled, value = artworkDefaults) {
				if (!restart || step.route !== 'home' || popup() || view.modal || request.pending ||
					typeof enabled !== 'boolean' || pool.stats().pending || !value ||
					Object.keys(artworkDefaults).some(key => typeof value[key] !== 'boolean')) return false;
				restart(enabled, {handles: value.handles, crop: value.crop, schedule: value.schedule});
				return true;
			},
			setPreload(enabled) {
				if (step.route !== 'home' || popup() || view.modal || typeof enabled !== 'boolean') return false;
				preload = enabled;
				return true;
			},
			setRetention(entries) {
				if (!pool || step.route !== 'home' || popup() || view.modal || ![36, shellEntries].includes(entries)) return false;
				return pool.setCapacity(entries);
			},
			matchesMovies(order) {
				if (!pool || step.route !== 'movies') return false;
				const ids = step.grid.items.slice(0, 3).map(item => item.id).join('|');
				return ids.split('').reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 0) === order;
			}
		}
	};
}
