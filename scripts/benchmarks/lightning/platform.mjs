import {isArtworkKey} from './artwork.mjs';

// Renderer 3.14 resolves blob: as a relative package file under file:.
export const artworkPlatform = (WebPlatform, onMemoryReader, resolve) => class extends WebPlatform {
	startLoop(stage) {
		onMemoryReader?.(() => stage.txMemManager.getMemoryInfo(), stage.eventBus, () => stage.requestRender());
		return super.startLoop(stage);
	}
	loadImage(src, premultiply, x = null, y = null, width = null, height = null) {
		const internal = isArtworkKey(src);
		if (!internal && !src.startsWith('blob:')) return super.loadImage(src, premultiply, x, y, width, height);
		const source = resolve?.(src, premultiply === true && x === null && y === null && width === null && height === null);
		if (source?.bitmap) return Promise.resolve({data: source.bitmap, premultiplied: true});
		if (source?.blob) {
			const decoded = this.createImage(source.blob, premultiply, x, y, width, height);
			if (!source.crop) return decoded;
			return decoded.then(image => ({...image, data: source.crop(image.data)}));
		}
		if (internal) return Promise.reject(Error('Expired artwork key'));
		return this.fetch(src).then(blob => this.createImage(blob, premultiply, x, y, width, height));
	}
};
