// Renderer 3.14 resolves blob: as a relative package file under file:.
// Use its standard fetch and bitmap decode without rewriting object URLs.
export const artworkPlatform = (WebPlatform, onMemoryReader) => class extends WebPlatform {
	startLoop(stage) {
		onMemoryReader?.(() => stage.txMemManager.getMemoryInfo());
		return super.startLoop(stage);
	}
	loadImage(src, premultiply, x = null, y = null, width = null, height = null) {
		if (!src.startsWith('blob:')) return super.loadImage(src, premultiply, x, y, width, height);
		return this.fetch(src).then(blob => this.createImage(blob, premultiply, x, y, width, height));
	}
};
