import {artworkPool} from './artwork.mjs';
import {home, homeScene, motionGlass, railMotion} from './home-scene.mjs';
import {header, windows} from './home-view.mjs';

// Keep an extra row for reversals. The number of cards is independent of the catalog size.
export function browseHome(view, textures, {shared, motionStyle} = {}) {
	const glass = motionStyle || motionGlass(live => { view.glass = live ? 'homeGlass' : 'homeStatic'; });
	let scene, pool, cards = [], backdrop, active = -1;
	const slotFor = s => s.row % windows.length * home.maxCards + s.index;
	const source = item => item?.src || (item && pool?.url(item.id)) || '';
	const rows = windows.map(r => view.$select('row' + r));
	const tops = [];
	const motion = railMotion(value => {
		for (const r of windows) rows[r].y = tops[r] - value;
	});
	const nodeFor = i => rows[Math.floor(i / home.maxCards)];
	const column = i => i % home.maxCards;
	const image = i => nodeFor(i).$select('img' + column(i))?.node;
	function refresh() {
		view.backdrop = source(backdrop);
		for (const {slot, item, rail, c} of cards) {
			const url = source(item);
			textures.bind(slot, url);
			if (rail['art' + c] !== url) rail['art' + c] = url;
		}
	}
	function syncWindow() {
		const s = scene.state();
		const first = scene.rows.findIndex(line => line.start + (line.subtitle ? 582 : 519) > s.scroll);
		const start = Math.max(0, Math.min(first, scene.rows.length - windows.length));
		cards = [];
		for (const r of windows) {
			const index = start + (r - start % windows.length + windows.length) % windows.length;
			const line = scene.rows[index];
			const rail = rows[r];
			rail.active = line ? 1 : 0;
			tops[r] = line?.top || 0;
			rail.y = tops[r] - motion.value;
			rail.moreX = line?.moreX || 0;
			rail.section = line?.name || '';
			rail.offset = -(line?.left || 0);
			for (let c = 0; c < home.maxCards; c++) {
				const slot = r * home.maxCards + c;
				const item = line?.items[c];
				rail['shown' + c] = item ? 1 : 0;
				if (!item) {
					textures.bind(slot, '');
					rail['art' + c] = '';
					continue;
				}
				cards.push({slot, item, rail, c});
				rail['title' + c] = item.title;
				rail['meta' + c] = item.meta;
				rail['badge' + c] = item.badge;
				rail['tag' + c] = item.badge ? 1 : 0;
				rail['bar' + c] = item.progress ? 1 : 0;
				rail['progress' + c] = (item.progress || 0) * 5.62;
			}
		}
		if (pool) pool.update([scene.current(), backdrop, ...cards.map(c => c.item)].filter(Boolean));
		refresh();
	}
	function edge(slot, selected) {
		const rail = nodeFor(slot);
		rail['edge' + column(slot)] = selected ? '#d4e2ffe6' : '#ffffff29';
		if (shared) rail['ring' + column(slot)] = selected ? 1 : 0;
	}
	function update(previous) {
		const s = scene.state();
		if (!previous || previous.row !== s.row || previous.scroll !== s.scroll) {
			syncWindow();
			motion.move(s.scroll, s.more);
		} else if (s.horizontal !== previous.horizontal) rows[s.row % windows.length].offset = -s.horizontal;
		if (previous && (s.scroll !== previous.scroll || previous.row === s.row && s.horizontal !== previous.horizontal)) glass.scroll();
		if (!previous || previous.focused !== s.focused) header(view, s.focused);
		if (previous?.more) rows[previous.row % windows.length].moreFill = '#00000000';
		if (s.more && s.focused === -1) rows[s.row % windows.length].moreFill = '#ffffff1f';
		const next = s.focused === -1 && !s.more ? slotFor(s) : -1;
		if (next !== active) {
			if (active >= 0) edge(active, false);
			active = next;
			if (active >= 0) edge(active, true);
		}
	}
	function suspend() {
		if (scene) motion.move(scene.state().scroll, false);
		glass.reset();
	}
	function reset() {
		motion.cancel();
		glass.reset();
		scene = backdrop = undefined;
		active = -1;
		if (!shared) pool?.dispose();
		pool = undefined;
		textures.clear();
		for (const {rail, c} of cards) {
			rail['art' + c] = rail['title' + c] = rail['meta' + c] = '';
			rail['edge' + c] = '#ffffff29';
			rail['ring' + c] = 0;
		}
		for (const rail of rows) {
			rail.active = 0;
			rail.moreFill = '#00000000';
		}
		view.backdrop = '';
		cards = [];
	}
	function change(action) {
		if (!scene) return;
		const before = scene.state();
		action(scene);
		update(before);
	}
	return {
		reset, suspend, glass, refresh,
		current: () => scene.current(),
		hide() {
			suspend();
			for (const {rail, c, slot} of cards) {
				rail['art' + c] = '';
				textures.bind(slot, '');
			}
			for (const rail of rows) rail.active = 0;
			view.backdrop = '';
		},
		resume() {
			update();
		},
		matchesOrder(expected) {
			if (!pool || scene.rows[0].name !== 'Continue Watching') return false;
			const ids = scene.rows[0].items.map(item => item.id).join('|');
			return ids.split('').reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 0) === expected;
		},
		show(catalog, session) {
			reset();
			scene = homeScene(catalog);
			backdrop = scene.current().backdrop;
			if (session) pool = shared ? shared() : artworkPool(session.blob, refresh);
			update();
		},
		key(code) { change(model => model.key(code)); },
		point(x, y) {
			const hit = scene?.point(x, y, motion.value);
			if (hit?.more) change(model => model.selectMore(hit.row, true));
			else if (hit) change(model => model.select(hit.row, hit.index, true));
			return Boolean(hit);
		},
		focus(index) { change(model => model.focus(index)); },
		title() {
			const s = scene.state();
			return s.more ? scene.rows[s.row].name : scene.current().title;
		},
		state() {
			const s = scene?.state();
			if (!s) return {index: -1, focused: -1};
			const url = source(scene.current());
			const slot = slotFor(s);
			const node = image(slot);
			const position = nodeFor(slot).$select('track')?.node.globalTransform;
			const bound = Boolean(url && node?.src === url);
			return {
				...s, rows: scene.rows.length, bound, scroll: motion.value,
				horizontal: position ? -Math.round(position.tx) : null,
				drawn: bound && textures.has(slot, url) && node.isRenderable && node.texture?.state === 'loaded',
				art: pool?.stats(), textureErrors: textures.errors,
				backdrop: view.$select('background')?.node?.texture?.state === 'loaded',
				mode: glass.mode, shader: view.$select('scene')?.node?.shader?.shaderKey,
				rtt: view.$select('scene')?.node?.rtt
			};
		}
	};
}
