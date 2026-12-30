import {hit} from './model.mjs';
import {actions, headerHit, menu} from './home-scene.mjs';

export const gridAction = -2;
const count = menu.length + actions.length;

export function gridFocus(grid, tab) {
	const {model, items} = grid;
	const content = () => items.length ? -1 : gridAction;
	let focused = content();
	function key(code) {
		const back = code === 27 || code === 461;
		if (focused >= 0) {
			if (code === 37 || code === 39) focused = (focused + (code === 37 ? -1 : 1) + count) % count;
			if (code === 40) focused = gridAction;
			if (back) focused = content();
		} else if (focused === gridAction) {
			if (back && !items.length) return false;
			if (back || code === 40) focused = content();
			if (code === 38) focused = tab;
		} else {
			if (back) return false;
			const {index} = model.state();
			if (code === 38 && index < 3) focused = gridAction;
			else if (code === 40 && index + 3 >= items.length && Math.floor(index / 3) < Math.floor((items.length - 1) / 3)) {
				model.select(items.length - 1);
			} else model.key(code);
		}
		return true;
	}
	function point(x, y) {
		const index = headerHit(x, y);
		if (index >= 0) focused = index;
		else if (x >= 1570 && x < 1886 && y >= 151 && y < 215) focused = gridAction;
		else if (model.select(hit(x, y, model.state().target, items.length), false)) focused = -1;
		else return false;
		return true;
	}
	return {key, point, get focused() { return focused; }};
}
