import {slotCount} from './model.mjs';
import {height, posterArray, textureBytes, width} from './poster-array.mjs';

export function cover(w, h) {
	const scale = Math.min(w / width, h / height);
	const cropW = Math.max(1, Math.round(width * scale)), cropH = Math.max(1, Math.round(height * scale));
	return [Math.floor((w - cropW) / 2), Math.floor((h - cropH) / 2), cropW, cropH];
}

export async function decodePoster(url) {
	const source = new window.Image();
	source.src = url;
	await source.decode();
	const [x, y, w, h] = cover(source.naturalWidth, source.naturalHeight);
	if (w === width && h === height) return {source, x, y};
	const bitmap = await window.createImageBitmap(source, x, y, w, h, {resizeWidth: width, resizeHeight: height});
	return {source: bitmap, close: () => bitmap.close()};
}

export function posterLayer(parent, textures, {create = posterArray, decode = decodePoster} = {}) {
	const canvas = document.createElement('canvas');
	canvas.width = 1920;
	canvas.height = 1080;
	canvas.style.pointerEvents = 'none';
	canvas.setAttribute('aria-hidden', 'true');
	const cards = new Float32Array(slotCount * 3);
	const slots = Array.from({length: slotCount}, () => ({url: '', shown: false, ready: false}));
	let gpu = create(canvas), offset = 0, border = 0, scheduled = false, disposed = false;
	let busy = 0, draws = 0, uploads = 0, resized = 0, losses = 0, discarded = 0;
	const pending = new Map();
	textures.memory = () => ({
		textureBytes: gpu ? textureBytes : 0, busy, pending: pending.size, draws, uploads, resized, discarded, losses, lost: !gpu
	});

	// Flush all synchronous slot changes before the DOM labels paint, without another frame of latency.
	function schedule() {
		if (!gpu || scheduled || document.hidden) return;
		scheduled = true;
		queueMicrotask(() => {
			scheduled = false;
			if (!gpu || document.hidden) return;
			for (let i = 0; i < slotCount; i++) {
				const slot = slots[i];
				cards[i * 3 + 2] = !slot.shown ? 0 : slot.ready ? 2 : 1;
			}
			gpu.draw(cards, offset, border);
			draws++;
		});
	}
	function pump() {
		while (gpu && !document.hidden && busy < 3 && pending.size) {
			const [index, slot] = pending.entries().next().value;
			pending.delete(index);
			const current = gpu;
			const valid = () => current === gpu && slots[index] === slot;
			busy++;
			decode(slot.url).then(image => {
				try {
					if (!valid()) { discarded++; return; }
					current.upload(index, image);
					uploads++;
					if (image.close) resized++;
					slot.ready = true;
					textures.loaded(index, slot.url);
					schedule();
				} finally {
					image.close?.();
				}
			}).catch(() => {
				if (valid()) textures.errors++;
			}).finally(() => {
				busy--;
				pump();
			});
		}
	}
	function lose(event) {
		event.preventDefault();
		losses++;
		gpu = null;
		pending.clear();
		textures.invalidate();
		for (const slot of slots) slot.ready = false;
	}
	function restore() {
		if (gpu || disposed) return;
		gpu = create(canvas);
		slots.forEach((slot, i) => { if (slot.url) pending.set(i, slot); });
		resume();
	}
	function resume() {
		if (document.hidden) return;
		pump();
		schedule();
	}
	function dispose() {
		if (disposed) return;
		disposed = true;
		canvas.removeEventListener('webglcontextlost', lose);
		canvas.removeEventListener('webglcontextrestored', restore);
		document.removeEventListener('visibilitychange', resume);
		window.removeEventListener('pagehide', dispose);
		pending.clear();
		gpu?.destroy();
		gpu = null;
		textures.invalidate();
		canvas.remove();
	}
	canvas.addEventListener('webglcontextlost', lose);
	canvas.addEventListener('webglcontextrestored', restore);
	document.addEventListener('visibilitychange', resume);
	window.addEventListener('pagehide', dispose);
	parent.appendChild(canvas);
	return {
		dispose,
		offset(y) { offset = y; schedule(); },
		border(value) { border = parseInt(value.slice(1), 16); schedule(); },
		x(i, value) { cards[i * 3] = value; schedule(); },
		y(i, value) { cards[i * 3 + 1] = value; schedule(); },
		shown(i, visible) { slots[i].shown = visible; schedule(); },
		art(i, url) {
			if (disposed || slots[i].url === url) return;
			const slot = slots[i] = {url, shown: slots[i].shown, ready: false};
			pending.delete(i);
			if (url && gpu) pending.set(i, slot);
			schedule();
			pump();
		}
	};
}
