import {getVerticalVisibilityDelta} from '../../../src/utils/verticalFocusScroll.js';
import {getHorizontalScrollAdjustment} from '../../../src/utils/horizontalScroll.js';

// CSS pixels from the 1920 x 1080 Elegant profile. Positions are rounded only at the scroll boundary.
export const home = {
	width: 1920, height: 1080, left: 30, pitch: 627.6, top: 144,
	posterTop: 84, widthPx: 600, heightPx: 337.5, maxCards: 10, maxRows: 5, idle: 580
};

// The More buttons sit directly after the section text in the measured English profile.
const moreLeft = {'Continue Watching': 324, 'Next Up': 167, 'Recently Added': 275, 'Latest Movies': 254, 'Latest TV Shows': 293};
export const sections = Object.keys(moreLeft);

export const menu = [
	['Home', 479, 133], ['Favorites', 650, 178], ['Search', 865, 147],
	['Watchlist', 1050, 179], ['Calendar', 1268, 173]
];
export const actions = ['Sync', 'Appearance', 'Libraries', 'Account'];
export const actionX = i => 1491 + i * 89;

export function headerHit(x, y) {
	const tab = menu.findIndex(([, left, width]) => x >= left && x < left + width && y >= 37 && y < 96);
	if (tab >= 0) return tab;
	const icon = actions.findIndex((_, i) => Math.hypot(x - actionX(i) - 42.5, y - 65.5) <= 42.5);
	return icon < 0 ? -1 : menu.length + icon;
}

export function homeScene(input) {
	let nextTop = home.top;
	const rows = input.filter(rail => rail.items.length).slice(0, home.maxRows).map(rail => {
		const start = nextTop;
		const top = Math.round(start);
		nextTop += rail.subtitle ? 639.5 : 576.5;
		return {...rail, items: rail.items.slice(0, home.maxCards), top, start, moreX: moreLeft[rail.name], index: 0, left: 0};
	});
	if (!rows.length) throw Error('Empty Home');
	let row = 0, scroll = 0, focused = -1, more = false;
	function select(r, i, pointer = false) {
		const line = rows[r];
		if (!line?.items[i]) return false;
		row = r;
		more = false;
		line.index = i;
		focused = -1;
		const width = Math.round(home.left * 2 + (line.items.length - 1) * home.pitch + home.widthPx);
		line.left += getHorizontalScrollAdjustment({
			elementLeft: Math.round(home.left + i * home.pitch), elementWidth: home.widthPx,
			scrollLeft: line.left, viewportWidth: home.width, scrollWidth: width, padding: 20
		});
		if (!pointer) {
			const top = line.start - scroll;
			const delta = getVerticalVisibilityDelta({
				targetRect: {top, bottom: top + (line.subtitle ? 582 : 519)},
				scrollerRect: {top: 0, bottom: home.height}, topBoundary: home.top - 12, bottomPadding: 16
			});
			scroll = Math.max(0, Math.floor(scroll + delta));
		}
		return true;
	}
	function selectMore(r, pointer = false) {
		const line = rows[r];
		if (!line) return;
		row = r;
		more = true;
		focused = -1;
		if (!pointer) scroll = Math.max(0, Math.min(line.top - home.top, Math.max(scroll, line.top + 55 + 24 - home.height)));
	}
	function point(x, y, position = scroll) {
		if (x < 0 || x >= home.width || y < 132 || y >= home.height) return null;
		for (let r = 0; r < rows.length; r++) {
			const line = rows[r];
			const local = x + line.left - home.left;
			const localY = y + position - line.top;
			if (x >= line.moreX && x < line.moreX + 55 && localY >= 0 && localY < 55) return {row: r, more: true};
			const dy = localY - home.posterTop;
			if (local < 0 || local % home.pitch >= home.widthPx || dy < 0 || dy >= (line.subtitle ? 479 : 416)) continue;
			const index = Math.floor(local / home.pitch);
			if (line.items[index]) return {row: r, index};
		}
		return null;
	}
	function key(code) {
		if (focused >= 0) {
			const count = menu.length + actions.length;
			if (code === 37 || code === 39) focused = (focused + (code === 37 ? -1 : 1) + count) % count;
			if ([40, 27, 461].includes(code)) focused = -1;
			return;
		}
		if (more) {
			if (code === 38 && row === 0) focused = 0;
			else if (code === 38) select(row - 1, rows[row - 1].index);
			else if ([39, 40, 27, 461].includes(code)) select(row, rows[row].index);
		} else if (code === 38 || code === 40) {
			selectMore(code === 38 ? row : row + 1);
		} else if (code === 37 || code === 39) select(row, rows[row].index + (code === 37 ? -1 : 1));
	}
	return {
		rows, key, select, selectMore, point,
		focus(index) { if (index >= 0 && index < menu.length + actions.length) focused = index; },
		current: () => rows[row].items[rows[row].index],
		state() {
			const line = rows[row];
			return {row, index: line.index, focused, more, scroll, target: scroll, horizontal: line.left, origin: line.left, limit: line.items.length};
		}
	};
}

// Match the short visibility correction for row headings. Cards cancel it and snap.
export function railMotion(paint, clock = window, duration = 190) {
	let value = 0, frame;
	function cancel() {
		if (frame !== undefined) clock.cancelAnimationFrame(frame);
		frame = undefined;
	}
	function move(target, smooth) {
		cancel();
		if (!smooth || target === value) {
			value = target;
			paint(value);
			return;
		}
		const from = value, start = clock.performance.now();
		function tick(now) {
			const t = Math.max(0, Math.min(1, (now - start) / duration));
			value = Math.round(from + (target - from) * (1 - Math.cos(Math.PI * t)) / 2);
			paint(value);
			frame = t < 1 ? clock.requestAnimationFrame(tick) : undefined;
		}
		frame = clock.requestAnimationFrame(tick);
	}
	return {move, cancel, get value() { return value; }};
}

export function motionGlass(apply, clock = window) {
	let mode = 'adaptive', timer;
	const cancel = () => {
		if (timer !== undefined) clock.clearTimeout(timer);
		timer = undefined;
	};
	return {
		set(value) {
			if (!['adaptive', 'live', 'static'].includes(value)) return false;
			cancel();
			mode = value;
			apply(mode !== 'static');
			return true;
		},
		scroll() {
			if (mode !== 'adaptive') return;
			cancel();
			apply(false);
			timer = clock.setTimeout(() => {
				timer = undefined;
				apply(true);
			}, home.idle);
		},
		reset() {
			cancel();
			apply(mode !== 'static');
		},
		get mode() { return mode; }
	};
}
