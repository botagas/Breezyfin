// Run from the TV inspector on a warmed three-column Movies grid.
export async function route({grid, active, key, data, ids, bundle, mode, standalone = false, follow = false, scale = 1, count = 12, pace = 480}) {
	const now = () => performance.now();
	const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
	const frame = () => new Promise(window.requestAnimationFrame);
	const selected = () => document.activeElement?.closest('[data-index]');
	const check = () => {
		if (!active() || !grid.isConnected || !grid.contains(selected())) throw Error('inactive grid');
	};
	check();
	if (selected().dataset.index !== '0' || data.length !== 42 || data.some(item => !item.src.startsWith('data:image/'))) {
		throw Error('invalid starting grid');
	}
	const overlay = document.createElement('iframe');
	const oldOpacity = grid.style.opacity;
	const channel = new MessageChannel();
	const port = channel.port1;
	const start = now();
	let failure, response, tick, last, size, lastPosition;
	const intervals = [], latencies = [], focusTimes = [], positions = [];
	const stats = values => {
		values.sort((a, b) => a - b);
		return [0.5, 0.95, 1].map(p => Math.round(values[Math.ceil(values.length * p) - 1]));
	};
	const wait = async (test, limit) => {
		const deadline = now() + limit;
		while (!test()) {
			check();
			if (failure || now() > deadline) throw Error(failure || 'renderer timeout');
			await frame();
		}
	};
	try {
		if (bundle) {
			overlay.sandbox = 'allow-scripts';
			overlay.tabIndex = -1;
			overlay.style.cssText = 'position:fixed;left:0;top:251px;width:1920px;height:829px;pointer-events:none;border:none;background:#15191f;z-index:2147483645';
			port.onmessage = ({data: result}) => {
				if (result.error) failure = result.error;
				else {
					response = {...result, time: now()};
					size = result.size;
				}
			};
			overlay.onload = () => overlay.contentWindow.postMessage({mode, scale, items: data}, '*', [channel.port2]);
			overlay.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; worker-src blob:"><style>body{margin:0}canvas{width:1920px;height:829px}</style><body><script>${bundle.replace(/<\/script/gi, '<\\/script')}<\/script>`;
			document.body.append(overlay);
			await wait(() => response?.seq === 0, 10000);
			grid.style.opacity = '0';
		}
		const setup = Math.round(now() - start);
		await sleep(900);
		const observe = () => {
			const t = now();
			if (follow && selected() && active()) {
				const card = selected();
				const index = Number(card.dataset.index);
				const y = Math.round(card.getBoundingClientRect().top - 251);
				if (lastPosition !== y) port.postMessage({index, y});
				lastPosition = y;
			}
			if (last) intervals.push(t - last);
			last = t;
			tick = window.requestAnimationFrame(observe);
		};
		tick = window.requestAnimationFrame(observe);
		for (let i = 1; i <= 2 * count; i++) {
			check();
			const down = i <= count;
			const expected = 3 * (down ? i : 2 * count - i);
			const code = down ? 40 : 38;
			const t = now();
			if (standalone) {
				port.postMessage({seq: i, key: code, y: down ? 250 : 0});
			} else {
				key(code);
				await wait(() => Number(selected()?.dataset.index) === expected, 900);
				if (selected().dataset.itemId !== ids[expected]) throw Error('identity mismatch');
				focusTimes.push(now() - t);
				const y = follow ? Math.round(selected().getBoundingClientRect().top - 251) : down ? 250 : 0;
				if (bundle) port.postMessage({seq: i, index: expected, y});
			}
			if (bundle) {
				await wait(() => response?.seq === i, 1500);
				if (response.index !== expected) throw Error('selection mismatch');
			} else {
				await frame();
				await frame();
			}
			latencies.push((bundle ? response.time : now()) - t);
			await sleep(Math.max(0, pace - (now() - t)));
			positions.push(standalone ? response.index : Number(selected()?.dataset.index));
			if (positions.at(-1) !== expected) throw Error('late movement');
		}
		return {setup, size, steps: positions.length, focus: focusTimes.length ? stats(focusTimes) : null,
			response: stats(latencies), frames: stats(intervals), over100: intervals.filter(v => v > 100).length};
	} finally {
		window.cancelAnimationFrame(tick);
		grid.style.opacity = oldOpacity;
		port.close();
		channel.port2.close();
		overlay.remove();
	}
}
