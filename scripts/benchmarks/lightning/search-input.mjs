const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('');
const controls = ['Space', 'Delete', 'Clear', 'Search'];
const box = (label, x, y, w, h = 76) => ({label, x, y, w, h});
const recent = 40;
const close = 45;
const submit = 39;

export const searchKeys = [
	...letters.map((letter, i) => box(letter, 182 + i % 9 * 118, 385 + Math.floor(i / 9) * 92, 102)),
	...controls.map((name, i) => box(name, 182 + i * 265, 773, 249, 86)),
	...Array.from({length: 5}, (_, i) => box('', 1293, 385 + i * 92, 434)),
	box('Back', 1558, 193, 169, 66)
];

function step(index, code, count) {
	const left = code === 37, right = code === 39, up = code === 38;
	if (index === close) return up ? close : count ? recent : 8;
	if (index >= recent) {
		const row = index - recent;
		if (left) return row < 4 ? 8 + row * 9 : submit;
		if (right) return index;
		if (up && !row) return close;
		return Math.min(recent + count - 1, index + (up ? -1 : 1));
	}
	if (index >= 36) {
		if (up) return 28 + (index - 36) * 2;
		if (left && index !== 36) return index - 1;
		if (right && index === submit) return count ? recent + count - 1 : close;
		return right ? index + 1 : index;
	}
	if (left || right) {
		if (left && index % 9 === 0) return index;
		if (right && index % 9 === 8) return count ? recent + Math.min(Math.floor(index / 9), count - 1) : index;
		return index + (right ? 1 : -1);
	}
	if (up && index < 9) return close;
	if (!up && index >= 27) return Math.min(submit, 36 + Math.floor(index % 9 * 4 / 9));
	return index + (up ? -9 : 9);
}

export function searchInput(render, search) {
	let focus = -1, query = '', history = [];
	function draw() {
		render(focus < 0 ? null : {focus, query, history});
	}
	function hide() {
		focus = -1;
		query = '';
		draw();
	}
	function commit(value) {
		const term = value.trim().replace(/\s+/g, ' ');
		if (!term) return;
		history = [term, ...history.filter(text => text.toLowerCase() !== term.toLowerCase())].slice(0, 5);
		hide();
		search(term);
	}
	function append(value) {
		if (Array.from(query).length < 64 && (query || value !== ' ')) query += value;
		draw();
	}
	function remove() {
		query = Array.from(query).slice(0, -1).join('');
		draw();
	}
	function activate() {
		if (focus === close) hide();
		else if (focus >= recent) commit(history[focus - recent]);
		else if (focus === submit) commit(query);
		else if (focus === 38) { query = ''; draw(); }
		else if (focus === 37) remove();
		else append(focus === 36 ? ' ' : letters[focus].toLowerCase());
	}
	return {
		open(term = '') {
			query = term;
			focus = query ? submit : 0;
			draw();
		},
		hide,
		reset() { history = []; hide(); },
		key(code) {
			if (focus < 0) return false;
			if (code === 27 || code === 461) hide();
			else if (code === 13) activate();
			else if (code >= 37 && code <= 40) {
				focus = step(focus, code, history.length);
				draw();
			}
			return true;
		},
		type(key) {
			if (focus < 0 || !key) return false;
			if (key !== 'Backspace' && Array.from(key).length !== 1) return false;
			focus = submit;
			if (key === 'Backspace') remove();
			else append(key);
			return true;
		},
		point(x, y, click) {
			if (focus < 0) return false;
			const index = searchKeys.findIndex(b => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
			if (index < 0 || (index !== close && index >= recent + history.length)) return true;
			if (focus !== index) { focus = index; draw(); }
			if (click) activate();
			return true;
		},
		state: () => ({editing: focus >= 0, searchFocus: focus, recent: history.length, length: Array.from(query).length})
	};
}
