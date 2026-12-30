// Only numeric motion affects isolated paths. Keep unrelated ASS styles and text
// on the UI thread, and preserve the original operation order and precision.
export const packDrawingChunk = events => {
	const numbers = [];
	const items = events.map(event => {
		const {startTicks, endTicks, absolutePosition, scriptGeometry, horizontalAlign, placement,
			drawing, fade, complexFade, transforms} = event;
		const {scaleX = 100, scaleY = 100, rotationZ = 0} = transforms[0].initialState;
		const offset = numbers.length;
		numbers.push(scaleX, scaleY, rotationZ);
		for (const op of transforms) {
			for (const {values} of op.updates) {
				if (values.scaleX == null && values.scaleY == null && values.rotationZ == null) continue;
				numbers.push(op.kind === 'transform' ? 1 : 0, op.startMs ?? 0, op.endMs ?? NaN, op.accel ?? 1,
					values.scaleX ?? NaN, values.scaleY ?? NaN, values.rotationZ ?? NaN);
			}
		}
		return {offset, end: numbers.length, startTicks, endTicks, absolutePosition, scriptGeometry,
			horizontalAlign, placement, drawing, fade, complexFade};
	});
	return {items, motion: new Float64Array(numbers)};
};

export const unpackDrawingChunk = ({items, motion}) => items.map(({offset, end, ...event}) => {
	const initialState = {scaleX: motion[offset], scaleY: motion[offset + 1], rotationZ: motion[offset + 2]};
	const transforms = [{kind: 'static', initialState, updates: []}];
	for (let i = offset + 3; i < end; i += 7) {
		const values = {};
		if (!Number.isNaN(motion[i + 4])) values.scaleX = motion[i + 4];
		if (!Number.isNaN(motion[i + 5])) values.scaleY = motion[i + 5];
		if (!Number.isNaN(motion[i + 6])) values.rotationZ = motion[i + 6];
		transforms.push({
			kind: motion[i] ? 'transform' : 'static', startMs: motion[i + 1],
			endMs: Number.isNaN(motion[i + 2]) ? null : motion[i + 2],
			accel: motion[i + 3], updates: [{values}]
		});
	}
	return {...event, transforms};
});
