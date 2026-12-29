import {slots} from '../library/scene.mjs';
import {tabX, tabs, themes} from './navigation.mjs';

// Keep the lab controller, slot count and geometry constant. Only the view changes.
export function domView(textures, {createLayer, layerCards = false} = {}) {
	const bindings = new Map();
	const element = (parent, css, tag = 'div') => {
		const node = document.createElement(tag);
		node.style.cssText = 'position:absolute;' + css;
		parent.appendChild(node);
		return node;
	};
	const root = element(document.body, 'inset:0;overflow:hidden;color:white;line-height:1.2');
	const text = (parent, name, x, y, size, width, lines = 1, color = 'inherit') => {
		const node = element(parent, `left:${x}px;top:${y}px;width:${width}px;font-size:${size}px;color:${color};` +
			`overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${lines}`);
		bindings.set(name, value => { node.textContent = value; });
		return node;
	};
	const visible = (name, node) => bindings.set(name, value => { node.hidden = !value; });
	const image = (parent, name, css, slot) => {
		const node = element(parent, css + ';object-fit:cover', 'img');
		node.alt = '';
		node.draggable = false;
		node.hidden = true;
		if (slot !== undefined) {
			node.onload = () => textures.loaded(slot, node.currentSrc);
			node.onerror = () => { if (!node.hidden) textures.errors++; };
		}
		bindings.set(name, value => {
			node.hidden = !value;
			if (value) node.src = value;
			else node.removeAttribute('src');
		});
	};
	for (const key of Object.keys(themes.elegant)) {
		bindings.set(key, value => root.style.setProperty('--' + key, value));
	}
	const browse = element(root, 'inset:0;background:var(--background)');
	const surface = createLayer?.(browse, textures);
	const grid = element(browse, 'inset:0;will-change:transform');
	bindings.set('offset', y => { grid.style.transform = 'translateY(' + y + 'px)'; });
	visible('browse', browse);
	for (const i of slots) {
		const tile = element(grid, 'width:568px;height:454px');
		if (layerCards) tile.style.willChange = 'transform';
		visible('shown' + i, tile);
		bindings.set('x' + i, x => { tile.style.left = x + 'px'; });
		bindings.set('y' + i, y => { tile.style.top = y + 'px'; });
		const label = text(tile, 'label' + i, 0, -49, 31, 1300, 1, 'var(--accent)');
		bindings.set('labelX' + i, x => { label.style.left = x + 'px'; });
		const poster = element(tile, 'width:568px;height:320px;background:var(--border);outline:5px solid');
		bindings.set('edge' + i, color => { poster.style.outlineColor = color; });
		if (surface) {
			poster.style.background = 'transparent';
			bindings.set('art' + i, url => surface.art(i, url));
		} else image(poster, 'art' + i, 'inset:0;width:100%;height:100%', i);
		const badge = element(tile, 'left:399px;top:12px;width:155px;height:43px;background:#0b141ee0');
		visible('tag' + i, badge);
		text(badge, 'badge' + i, 14, 6, 25, 141);
		text(tile, 'title' + i, 0, 335, 32, 568, 2);
		text(tile, 'meta' + i, 0, 422, 26, 568, 1, 'var(--secondary)');
	}
	const header = element(browse, 'inset:0 0 auto;height:193px;background:var(--background)');
	text(header, 'brand', 26, 48, 34, 400, 1, 'var(--accent)');
	tabs.forEach((name, i) => {
		const x = tabX(i);
		const tab = text(header, 'tab' + i, x + 32, 48, 32, 207);
		bindings.set('nav' + i, value => { tab.style.color = value; });
		visible('line' + i, element(header, `left:${x + 30}px;top:100px;width:134px;height:4px;background:var(--accent)`));
	});
	text(header, 'counter', 1480, 52, 25, 440, 1, 'var(--secondary)');
	text(header, 'status', 24, 128, 32, 1860, 1, 'var(--secondary)');
	const details = element(browse, 'inset:0;background:var(--background)');
	visible('open', details);
	image(details, 'cover', 'left:80px;top:230px;width:880px;height:495px');
	text(details, 'heading', 1020, 220, 50, 810, 3);
	text(details, 'year', 1020, 426, 30, 810, 1, 'var(--accent)');
	text(details, 'description', 1020, 490, 26, 805, 7, 'var(--secondary)');
	text(details, 'action', 1020, 794, 30, 885, 1, 'var(--accent)');
	const player = element(root, 'inset:900px 0 0;background:#05111de0');
	visible('playing', player);
	text(player, 'playerTitle', 60, 25, 34, 1770);
	text(player, 'playerStatus', 60, 95, 28, 1800, 1, 'var(--accent)');
	const caption = element(root, 'left:280px;top:750px;width:1360px;height:125px;background:#000000c0');
	visible('captionVisible', caption);
	text(caption, 'caption', 30, 10, 36, 1300, 2);

	if (surface) {
		const mirror = (name, send) => {
			const update = bindings.get(name);
			bindings.set(name, value => { update(value); send(value); });
		};
		for (const key of ['offset', 'border']) mirror(key, surface[key]);
		for (const i of slots) {
			for (const key of ['x', 'y', 'shown']) mirror(key + i, value => surface[key](i, value));
		}
	}
	const view = new Proxy({}, {
		set(values, key, value) {
			if (values[key] === value) return true;
			values[key] = value;
			bindings.get(key)(value);
			return true;
		}
	});
	Object.assign(view, themes.elegant, {brand: 'Breezyfin Lab', playing: 0, captionVisible: 0});
	tabs.forEach((name, i) => { view['tab' + i] = name; });
	return view;
}
