const limit = 192;

// CanvasTextRenderer returns a reusable paint plan, not a bitmap. Lightning
// still owns texture sharing, eviction, and regeneration after eviction.
export function movieText(renderer) {
	const layouts = new Map();
	let enabled = false, hits = 0, misses = 0;
	function renderText(input) {
		// Lightning collapses spaces for layout but paints the original string.
		const props = !input.richText && input.text.includes('  ')
			? {...input, text: input.text.replace(/ {2,}/g, ' ')} : input;
		if (!enabled || props.richText || props.fontFamily !== 'sans-serif' || props.text.length > 160 ||
			!renderer.font.isFontLoaded(props.fontFamily)) return renderer.renderText(props);
		const key = renderer.getCacheKey(props);
		const previous = layouts.get(key);
		if (previous) {
			hits++;
			layouts.delete(key);
			layouts.set(key, previous);
			return previous;
		}
		misses++;
		const result = renderer.renderText(props);
		if (result.width > 0 && result.height > 0 && typeof result.renderSource === 'function') {
			if (layouts.size >= limit) layouts.delete(layouts.keys().next().value);
			layouts.set(key, result);
		}
		return result;
	}
	return {
		engine: {
			...renderer, renderText,
			clearCache() {
				layouts.clear();
				renderer.clearCache();
			}
		},
		active(value) { enabled = value; },
		reset() {
			enabled = false;
			layouts.clear();
			hits = misses = 0;
		},
		stats: () => ({entries: layouts.size, hits, misses})
	};
}
