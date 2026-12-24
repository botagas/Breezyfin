import {isSubtitleDialogueCue} from './subtitleRendererAssStage';

const getCompositeKey = (cue) => {
	if (cue.layoutMode !== 'ass' || cue.absolutePosition || cue.move || cue.origin || cue.clip || cue.drawing) return null;
	const text = cue.runLines
		? cue.runLines.map(line => line.map(run => run.text).join('')).join('\n')
		: (cue.lines || []).join('\n');
	const normalizedText = text.replace(/\u200b/g, '').trim();
	if (!normalizedText) return null;
	return JSON.stringify([
		cue.startTicks, cue.endTicks, cue.placement, cue.horizontalAlign, normalizedText,
		cue.sourceMargins, cue.sourceFontSize, cue.scriptGeometry, cue.sourceStyle?.transform || ''
	]);
};

export const protectSubtitleCompositeCues = (cues) => {
	const groups = new Map();
	for (const cue of cues) {
		const key = getCompositeKey(cue);
		if (key === null) continue;
		if (!groups.has(key)) groups.set(key, []);
		groups.get(key).push(cue);
	}
	const protectedCues = new Set();
	for (const group of groups.values()) {
		// A plain foreground can be part of the same authored effect as an animated glow.
		if (new Set(group.map(cue => cue.layer ?? 0)).size < 2 || group.every(isSubtitleDialogueCue)) continue;
		group.forEach(cue => protectedCues.add(cue));
	}
	return cues.map(cue => protectedCues.has(cue) ? {...cue, controlsProtected: true} : cue);
};
