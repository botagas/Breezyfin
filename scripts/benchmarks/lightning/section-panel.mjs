export const sectionsLayout = {
	left: 145, width: 394, tabTop: 290, stride: 100, rowsLeft: 628, rowsWidth: 1114,
	height: 82, slots: 6, close: {x: 1579, y: 145, w: 165, h: 66}
};

export function sectionPanel(paint) {
	let pages = [], key = '', section = 0, focus = 'tabs', row = 0;
	const layout = sectionsLayout;
	const content = () => pages[section]?.rows() || [];
	function draw() {
		if (!key) return paint(null);
		const rows = content();
		row = Math.max(0, Math.min(row, rows.length - 1));
		paint({title: key, pages, section, focus, rows, row});
	}
	function select(index) {
		if (index === section || !pages[index]) return;
		section = index;
		row = 0;
	}
	function close() {
		if (!key) return;
		key = '';
		pages = [];
		draw();
	}
	function activate() {
		if (focus === 'back') return close();
		if (focus === 'tabs') focus = 'rows';
		else content()[row]?.run?.();
		if (key) draw();
	}
	function navigate(code) {
		if (!key) return false;
		if (code === 27 || code === 461) close();
		else if (code === 13) activate();
		else {
			if (code === 37) focus = 'tabs';
			if (code === 39) focus = 'rows';
			if (code === 38 || code === 40) {
				const delta = code === 38 ? -1 : 1;
				if (focus === 'back') focus = 'rows';
				else if (delta < 0 && (focus === 'tabs' ? section : row) === 0) focus = 'back';
				else if (focus === 'tabs') select(section + delta);
				else row += delta;
			}
			draw();
		}
		return true;
	}
	function point(x, y, click) {
		if (!key) return false;
		const previous = {focus, section, row};
		const {left, width, rowsLeft, rowsWidth, tabTop, stride, height, close: b} = layout;
		const n = Math.floor((y - tabTop) / stride);
		if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) focus = 'back';
		else if (n < 0 || (y - tabTop) % stride >= height) return true;
		else if (x >= left && x < left + width && pages[n]) {
			select(n);
			focus = 'tabs';
		} else if (x >= rowsLeft && x < rowsLeft + rowsWidth && content()[n]) {
			focus = 'rows';
			row = n;
		} else return true;
		if (click) activate();
		else if (focus !== previous.focus || section !== previous.section || row !== previous.row) draw();
		return true;
	}
	return {
		open(name, items) {
			if (!items.length || items.length > layout.slots) throw Error('Invalid sections');
			key = name;
			pages = items;
			focus = 'tabs';
			section = row = 0;
			draw();
		},
		close, key: navigate, point, draw,
		get active() { return Boolean(key); },
		state: () => key ? {route: pages[section].route, section, zone: focus, row} : {}
	};
}
