export const sheetLayout = {
	left: 1050, top: 100, width: 798, inset: 20, rowTop: 96, stride: 92, height: 82, slots: 8, tail: 82
};

const bodyTop = sheetLayout.top + sheetLayout.rowTop;
const rowsLeft = sheetLayout.left + sheetLayout.inset;
const rowsRight = sheetLayout.left + sheetLayout.width - sheetLayout.inset;
const back = (x, y) => x >= rowsRight - 132 && x < rowsRight && y >= sheetLayout.top + 17 && y < bodyTop - 13;

export function choiceSheet(render) {
	const stack = [];
	const current = () => stack[stack.length - 1];
	function refresh() {
		const sheet = current();
		if (!sheet) return render(null);
		const {title, rows, index, first, hint} = sheet;
		const active = rows[index];
		render({
			title, index, first, length: rows.length, hint: active.hint || hint,
			rows: rows.slice(first, first + sheetLayout.slots)
		});
	}
	function select(index) {
		const sheet = current();
		if (!sheet || index === sheet.index || !sheet.rows[index]) return;
		sheet.first = Math.min(index, Math.max(sheet.first, index + 1 - sheetLayout.slots));
		sheet.index = index;
		refresh();
	}
	function open(name, title, rows, {index = 0, hint = '', child = false} = {}) {
		if (!child) stack.length = 0;
		const options = rows.length ? rows : [{label: 'No entries', hint: 'Back to return'}];
		if (!options[index]) index = 0;
		stack.push({name, title, rows: options, hint, index, first: Math.max(0, index - sheetLayout.slots + 1)});
		refresh();
	}
	function close(all = false) {
		if (!stack.length) return;
		if (all) stack.length = 0;
		else stack.pop();
		refresh();
	}
	function activate() {
		const sheet = current();
		const item = sheet?.rows[sheet.index];
		if (!item) return;
		if (!item.keep) close(true);
		item.run?.(sheet.index);
	}
	function key(code) {
		const sheet = current();
		if (!sheet) return false;
		if (code === 27 || code === 461 || code === 37) close();
		else if (code === 13) activate();
		else if (code === 38 || code === 40) select(sheet.index + (code === 38 ? -1 : 1));
		return true;
	}
	function point(x, y, click) {
		const sheet = current();
		if (!sheet) return false;
		const {left, top, width, stride, height, slots, tail} = sheetLayout;
		const n = Math.min(slots, sheet.rows.length);
		const slot = Math.floor((y - bodyTop) / stride);
		if (click && sheet.rows.length > slots && x >= rowsRight - 222 && x < rowsRight &&
			y >= bodyTop + n * stride && y < bodyTop + n * stride + 64) {
			const index = sheet.index + (x < rowsRight - 111 ? -slots : slots);
			select(Math.min(sheet.rows.length - 1, Math.max(0, index)));
		} else if (slot >= 0 && slot < n && x >= rowsLeft && x < rowsRight && (y - bodyTop) % stride < height) {
			select(sheet.first + slot);
			if (click) activate();
		} else if (click && (back(x, y) || x < left || x >= left + width || y < top || y >= bodyTop + n * stride + tail)) {
			close();
		}
		return true;
	}
	return {
		open, key, point, close: () => close(true), back: () => close(),
		get name() { return current()?.name || ''; },
		get index() { return current()?.index ?? -1; }
	};
}
