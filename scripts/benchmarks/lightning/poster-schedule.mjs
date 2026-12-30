import {top} from './model.mjs';

export function backgroundPoster(slot, index, y) {
	return slot % 3 !== index % 3 && (y + 320 <= 0 || y >= 1080 - top);
}

// Limit new offscreen bindings, not input, network requests or the renderer's own queue.
export function posterSchedule(deliver, clock = globalThis) {
	const pending = new Map();
	let frame, held = 0, flushed = 0, dropped = 0;
	function arm() {
		const token = {};
		token.id = clock.requestAnimationFrame(() => {
			if (frame !== token) return;
			frame = undefined;
			if (!pending.size) return;
			const [slot, id] = pending.entries().next().value;
			pending.delete(slot);
			arm();
			if (deliver(slot, id)) flushed++;
			else dropped++;
		});
		frame = token;
	}
	function remove(slot) {
		if (pending.delete(slot)) dropped++;
	}
	return {
		hold(slot, id, eligible) {
			if (!eligible || !clock.requestAnimationFrame || !clock.cancelAnimationFrame) {
				remove(slot);
				return false;
			}
			if (!frame) {
				arm();
				return false;
			}
			if (pending.get(slot) !== id) {
				remove(slot);
				pending.set(slot, id);
				held++;
			}
			return true;
		},
		cancel() {
			if (frame) clock.cancelAnimationFrame(frame.id);
			frame = undefined;
			dropped += pending.size;
			pending.clear();
		},
		stats: () => ({held, flushed, dropped, pending: pending.size})
	};
}
