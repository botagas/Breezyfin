const fitsPreview = ({Width, Height, TileWidth, TileHeight, Interval, ThumbnailCount} = {}) =>
	[Width, Height, TileWidth, TileHeight, Interval, ThumbnailCount].every(n => Number.isSafeInteger(n) && n > 0) &&
	Width * TileWidth <= 4096 && Height * TileHeight <= 4096;

export const getTransitionPreview = (source, seconds) => {
	if (!(seconds > 0) || !Number.isFinite(seconds)) return null;
	const sizes = Object.values(source?.__trickplay?.[source.Id] || {}).filter(Boolean);
	const info = sizes.filter(fitsPreview).sort((a, b) => a.Width - b.Width)[0];
	if (!info) return null;
	const {Width, TileWidth, TileHeight, Interval, ThumbnailCount} = info;
	const frame = Math.floor(seconds * 1000 / Interval);
	if (frame >= ThumbnailCount) return null;
	const count = TileWidth * TileHeight;
	return {
		width: Width,
		index: Math.floor(frame / count),
		style: {
			width: `${TileWidth * 100}%`,
			height: `${TileHeight * 100}%`,
			left: `${(frame % TileWidth) * -100}%`,
			top: `${Math.floor((frame % count) / TileWidth) * -100}%`
		}
	};
};
