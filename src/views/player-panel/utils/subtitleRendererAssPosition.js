import {normalizeAssPlayRes} from './subtitleRendererAssDimensions';

export const buildAssPositionFromCoordinates = (x, y, playResX, playResY) => {
	if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
	const {playResX: resolvedPlayResX, playResY: resolvedPlayResY} = normalizeAssPlayRes(playResX, playResY);
	return {
		x,
		y,
		playResX: resolvedPlayResX,
		playResY: resolvedPlayResY,
		xPercent: (x / resolvedPlayResX) * 100,
		yPercent: (y / resolvedPlayResY) * 100
	};
};
