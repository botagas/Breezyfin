export const DEFAULT_ASS_PLAY_RES_X = 384;
export const DEFAULT_ASS_PLAY_RES_Y = 288;

export const normalizeAssPlayRes = (x, y) => {
	let playResX = Number(x);
	let playResY = Number(y);
	const validX = Number.isFinite(playResX) && playResX > 0;
	const validY = Number.isFinite(playResY) && playResY > 0;
	if (!validX && !validY) return {playResX: DEFAULT_ASS_PLAY_RES_X, playResY: DEFAULT_ASS_PLAY_RES_Y};
	if (!validX) playResX = playResY === 1024 ? 1280 : Math.floor(playResY * 4 / 3);
	if (!validY) playResY = playResX === 1280 ? 1024 : Math.max(1, playResX - 1 - Math.floor((playResX - 1) / 4));
	return {playResX, playResY};
};

export const normalizeAssPlayResValue = (value, fallback = DEFAULT_ASS_PLAY_RES_Y) => {
	const numberValue = Number(value);
	return Number.isFinite(numberValue) && numberValue > 0 ? numberValue : fallback;
};

export const buildAssScaledValue = (value, playResY = DEFAULT_ASS_PLAY_RES_Y) => {
	const size = Number(value);
	if (!Number.isFinite(size) || size < 0) return null;
	const resolvedPlayResY = normalizeAssPlayResValue(playResY, DEFAULT_ASS_PLAY_RES_Y);
	return {
		size,
		playResY: resolvedPlayResY,
		valueVh: (size / resolvedPlayResY) * 100
	};
};
