// Keep the result in the authorized inspector only. Never log the image data or item IDs.
export async function capture({grid, active, key}) {
	const data = [], ids = [];
	const canvas = document.createElement('canvas');
	canvas.width = 400;
	canvas.height = 225;
	const context = canvas.getContext('2d');
	for (let i = 0; i <= 24; i++) {
		if (!active() || !grid.isConnected) throw Error('inactive grid');
		if (i) {
			key(i <= 12 ? 40 : 38);
			await new Promise(resolve => setTimeout(resolve, 630));
		}
		const selected = document.activeElement?.closest('[data-index]');
		if (!active() || !grid.contains(selected) || Number(selected.dataset.index) !== 3 * Math.min(i, 24 - i)) {
			throw Error('unexpected grid position');
		}
		for (const card of grid.querySelectorAll('[data-index]')) {
			const n = Number(card.dataset.index);
			const image = card.querySelector('img');
			if (n >= 42 || !image?.naturalWidth) continue;
			if (ids[n] && ids[n] !== card.dataset.itemId) throw Error('library changed');
			if (data[n]) continue;
			context.drawImage(image, 0, 0, 400, 225);
			const lines = card.innerText.split('\n').filter(Boolean);
			data[n] = {src: canvas.toDataURL('image/jpeg', 0.9), title: image.alt || lines[0] || '', meta: lines.at(-1) || ''};
			ids[n] = card.dataset.itemId;
		}
	}
	if (data.filter(Boolean).length !== 42 || new Set(ids).size !== 42 || !ids.every(Boolean)) {
		throw Error('incomplete artwork snapshot');
	}
	return {data, ids};
}
