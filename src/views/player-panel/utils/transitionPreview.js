const fitsPreview = ({Width, Height, TileWidth, TileHeight, Interval, ThumbnailCount} = {}) =>
	[Width, Height, TileWidth, TileHeight, Interval, ThumbnailCount].every(n => Number.isSafeInteger(n) && n > 0) &&
	Width * TileWidth <= 4096 && Height * TileHeight <= 4096;

// Jellyfin can serialize the same UUID with or without separators.
export const previewSourceKey = id => {
	const key = String(id || '').toLowerCase();
	return /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(key) ? key.replace(/-/g, '') : key;
};

export const getTransitionPreview = (source, seconds, manifest = source?.__trickplay) => {
	if (!(seconds > 0) || !Number.isFinite(seconds)) return null;
	const key = previewSourceKey(source?.Id);
	if (!key || !manifest) return null;
	const version = Object.keys(manifest).find(id => previewSourceKey(id) === key);
	if (!version) return null;
	const sizes = Object.values(manifest[version] || {}).filter(Boolean);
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
