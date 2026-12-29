// A previous load in a recycled slot does not prove that the current binding is ready.
export function textureTracker() {
	const expected = new Map(), ready = new Map();
	return {
		errors: 0,
		bind(slot, url) {
			if (expected.get(slot) !== url) ready.delete(slot);
			expected.set(slot, url);
		},
		loaded(slot, url) {
			if (url && expected.get(slot) === url) ready.set(slot, url);
		},
		has(slot, url) { return Boolean(url && ready.get(slot) === url); },
		invalidate() { ready.clear(); },
		clear() { expected.clear(); ready.clear(); this.errors = 0; }
	};
}
