import {pitch, top} from './model.mjs';

export const tabs = ['Home', 'Movies', 'Theme', 'Connect'];
export const tabX = index => 474 + index * 242;

export const themes = {
	classic: {background: '#12151a', accent: '#55d3ff', secondary: '#aabac7', border: '#303843'},
	elegant: {background: '#0c1820', accent: '#8de5cc', secondary: '#b5c8ca', border: '#21353b'}
};

// Keep artwork on the same renderer node while recycling the departing row.
export function gridLayout(items, base, index) {
	return items.slice(base, base + 12).map((item, i) => ({
		slot: (base + i) % 12, item, active: base + i === index,
		x: 24 + i % 3 * 652, y: Math.floor(i / 3) * pitch
	}));
}

export function homeModel(rows) {
	let row = 0, details = false, target = 0;
	const positions = rows.map(() => 0);
	const origins = rows.map(() => 0);
	function select(r, col, scroll = true) {
		if (details || !rows[r]?.items[col]) return false;
		row = r;
		positions[row] = col;
		if (scroll) {
			target = row * pitch;
			origins[row] = Math.max(0, Math.min(col - 1, rows[row].items.length - 3));
		} else origins[row] = Math.max(col - 2, Math.min(origins[row], col));
		return true;
	}
	function key(code) {
		if (code === 461 || code === 27) {
			if (!details) return false;
			details = false;
			return true;
		}
		if (details) return true;
		if (code === 13) details = true;
		if (code === 37 || code === 39) select(row, positions[row] + (code === 37 ? -1 : 1));
		if (code === 38 || code === 40) {
			const next = row + (code === 38 ? -1 : 1);
			select(next, positions[next]);
		}
		return true;
	}
	function layout(scroll, horizontal = origins[row]) {
		const first = Math.floor(scroll / pitch);
		const cards = [];
		// Three rows, with a fourth column for the entering artwork during motion.
		for (let r = first; r < Math.min(first + 3, rows.length); r++) {
			const origin = row === r ? horizontal : origins[r];
			const start = Math.floor(origin);
			for (let column = start; column < start + 4; column++) {
				const item = rows[r].items[column];
				if (!item) break;
				cards.push({
					slot: r % 3 * 4 + column % 4, item, row: r, column,
					x: 24 + Math.round((column - origin) * 652), y: (r - first) * pitch,
					active: row === r && positions[r] === column, label: column === start ? rows[r].name : ''
				});
			}
		}
		return {cards, base: first * 3};
	}
	return {
		select, key, layout,
		state: () => ({index: positions[row], row, details, target, origin: origins[row], limit: rows[row].items.length}),
		current: () => rows[row].items[positions[row]],
		point(x, y, scroll, horizontal = origins[row]) {
			if (x < 0 || x >= 1920 || y < top || y >= 1080) return false;
			const offset = y + scroll - top;
			const r = Math.floor(offset / pitch);
			if (!rows[r] || offset % pitch >= 450) return false;
			const local = x - 24 + Math.round((r === row ? horizontal : origins[r]) * 652);
			if (local < 0 || local % 652 >= 568) return false;
			return select(r, Math.floor(local / 652), false);
		}
	};
}
