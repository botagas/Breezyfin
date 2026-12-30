import {JELLYFIN_TICKS_PER_SECOND} from '../../../constants/time';
import {getAssTransformProgress} from './subtitleRendererAssTransform';

const scaleFactor = value => value > 0 ? Number((value / 100).toFixed(3)) : 1;
const interpolate = (from, to, progress, op) => op.kind === 'transform' ? from + (to - from) * progress : to;

// Only scale and rotation affect an unoutlined path with an explicit fill.
// Replay the parser's compiled operations in order without building CSS styles.
const getMotionBase = cue => {
	const ops = cue.transforms;
	const path = cue.drawing.paths?.[0];
	if (!ops?.length || !path?.fill || path.fill === 'currentColor' || path.strokeWidth ||
		cue.drawing.paths.length !== 1 || cue.origin || cue.clip || cue.lines?.length || cue.runLines?.length ||
		cue.sourceStyle?.background || cue.sourceStyle?.transform || !(cue.absolutePosition || cue.move)) return null;
	const initial = ops[0].initialState;
	if (!initial || initial.borderStyle === 3 || initial.rotationX || initial.rotationY || initial.skewX || initial.skewY) return null;
	return initial;
};

const unsupported = ({reset, values}) => reset || values.rotationX != null || values.rotationY != null ||
	values.skewX != null || values.skewY != null || values.borderStyle != null;

export const supportsDrawingMotion = cue => Boolean(getMotionBase(cue)) &&
	!cue.transforms.some(op => op.updates.some(unsupported));

export const getDrawingMotion = (cue, ticks) => {
	const initial = getMotionBase(cue);
	if (!initial) return null;
	const elapsed = (ticks - cue.startTicks) / JELLYFIN_TICKS_PER_SECOND * 1000;
	let scaleX = Number(initial.scaleX ?? 100);
	let scaleY = Number(initial.scaleY ?? 100);
	let rotationZ = Number(initial.rotationZ ?? 0);
	for (const op of cue.transforms) {
		const progress = getAssTransformProgress(op, elapsed, cue);
		if (progress === null) continue;
		for (const update of op.updates) {
			if (unsupported(update)) return null;
			const {values} = update;
			if (values.scaleX != null) scaleX = interpolate(scaleX, values.scaleX, progress, op);
			if (values.scaleY != null) scaleY = interpolate(scaleY, values.scaleY, progress, op);
			if (values.rotationZ != null) rotationZ = interpolate(rotationZ, values.rotationZ, progress, op);
		}
	}
	return {
		scaleX: scaleFactor(scaleX),
		scaleY: scaleFactor(scaleY),
		angle: Number(rotationZ.toFixed(3)) * Math.PI / 180
	};
};
