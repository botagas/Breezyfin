// The host sends only a bounded snapshot of local data images and display strings.
export const slots = Array.from({length: 12}, (_, i) => i);
export const x = i => 24 + i % 3 * 652;

export function start(create) {
	window.addEventListener('message', async event => {
		if (event.source !== window.parent || !event.ports.length) return;
		const port = event.ports[0];
		const {items, mode, scale} = event.data;
		const report = error => port.postMessage({error: String(error).slice(0, 100)});
		window.onerror = message => report(message);
		window.onunhandledrejection = e => report(e.reason);
		try {
			const render = await create(items, mode, scale);
			let index = 0;
			let base = -1;
			const draw = (position, seq) => {
				const next = Math.max(0, Math.min(items.length - 12, Math.floor(index / 3) * 3 - 3));
				render(next, position - (index - index % 3 - next) / 3 * 591, index, next !== base);
				base = next;
				if (seq != null) {
					window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
						const canvas = document.querySelector('canvas');
						port.postMessage({seq, index, size: [canvas.width, canvas.height]});
					}));
				}
			};
			port.onmessage = ({data}) => {
				if (data.key) {
					const step = {37: -1, 38: -3, 39: 1, 40: 3}[data.key];
					if (step && !(step === -1 && index % 3 === 0) && !(step === 1 && index % 3 === 2)) {
						if (index + step >= 0 && index + step < items.length) index += step;
					}
				} else index = data.index;
				draw(data.y, data.seq);
			};
			draw(0, 0);
		} catch (error) {
			report(error);
		}
	}, {once: true});
}
