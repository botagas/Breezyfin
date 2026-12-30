export const rail = {x: 125, y: 825, width: 1670};
export const buttons = [
	[81, 57, 150, 76], [262, 902, 180, 90], [459, 902, 265, 90], [741, 902, 180, 90],
	[955, 902, 200, 90], [1171, 902, 235, 90], [1422, 902, 238, 90]
];

export const timeline = buttons.length;
export function clockLabel(seconds) {
	const total = Math.floor(Math.max(0, seconds || 0));
	const two = n => String(n).padStart(2, '0');
	const hours = Math.floor(total / 3600);
	return (hours ? hours + ':' : '') + two(Math.floor(total / 60) % 60) + ':' + two(total % 60);
}

export function transport({activate, move, jump, back, seconds = 10}) {
	let focus = 2, origin = 2;
	function select(index) {
		focus = index;
		if (index > 0 && index < timeline) origin = index;
	}
	return {
		get focus() { return focus; },
		key(code) {
			if (code === 27 || code === 461) back();
			else if (code === 13) {
				if (focus === timeline) select(origin);
				else activate(focus);
			} else if (code === 38) select(focus === timeline || !focus ? 0 : timeline);
			else if (code === 40) select(focus === 0 ? timeline : origin);
			else if (code === 37 || code === 39) {
				const step = code === 37 ? -1 : 1;
				if (focus === timeline) move(step * seconds);
				else if (focus > 0 && focus + step > 0 && focus + step < timeline) select(focus + step);
			}
		},
		point(x, y, click) {
			if (Math.abs(y - rail.y) <= 35 && x >= rail.x && x <= rail.x + rail.width) {
				select(timeline);
				if (click) jump((x - rail.x) / rail.width);
				return;
			}
			const index = buttons.findIndex(([left, top, w, h]) => x >= left && x < left + w && y >= top && y < top + h);
			if (index < 0) return;
			select(index);
			if (click) activate(index);
		}
	};
}
