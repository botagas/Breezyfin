import {normalizeSubtitleText, findActiveSubtitleCues} from '../subtitleRenderer';
import {isSubtitleDialogueCue} from '../subtitleRendererAssStage';
import {protectSubtitleCompositeCues} from '../subtitleRendererControls';

const documentWith = (events) => `[Script Info]
PlayResX: 1920
PlayResY: 1080
[V4+ Styles]
Format: Name, Fontname, Fontsize, Alignment, MarginL, MarginR, MarginV
Style: Example,Example Font,48,2,20,20,55
[Events]
Format: Layer, Start, End, Style, Text
${events.join('\n')}`;
const foreground = 'Dialogue: 1,0:00:01.00,0:00:05.00,Example,{\\bord0\\fad(150,150)}Replacement lyric';
const glow = 'Dialogue: 0,0:00:01.00,0:00:05.00,Example,{\\blur6\\c&H334560&\\1a&HFF&\\t(105,150,\\1a&H00&)}Replacement {\\c&H2E523E&}lyric';

describe('composite subtitle controls protection', () => {
	it('protects both a plain foreground and its independently animated colored layer', () => {
		const cues = normalizeSubtitleText(documentWith([glow, foreground]), 'ass');
		expect(cues).toHaveLength(2);
		expect(cues.every(cue => cue.controlsProtected)).toBe(true);
		expect(cues.every(cue => !isSubtitleDialogueCue(cue))).toBe(true);
		for (const time of [1.01, 1.12, 3, 4.99, 1.12]) {
			expect(findActiveSubtitleCues(cues, time).cues.every(cue => cue.controlsProtected)).toBe(true);
		}
	});
	it('matches zero-width markers without using a specific style name or lyric text', () => {
		const cues = normalizeSubtitleText(documentWith([glow.replace('Replacement', '\u200bReplacement'), foreground]), 'ass');
		expect(cues.every(cue => cue.controlsProtected)).toBe(true);
	});
	it('keeps ordinary inline colors, outlines, and fades eligible for avoidance', () => {
		const cues = normalizeSubtitleText(documentWith([foreground.replace('Replacement lyric', '{\\c&H204060&\\bord2}Dialogue')]), 'ass');
		expect(cues[0].controlsProtected).toBeUndefined();
		expect(isSubtitleDialogueCue(cues[0])).toBe(true);
	});
	it.each([
		['different text', foreground.replace('Replacement lyric', 'Unrelated dialogue')],
		['different timing', foreground.replace('0:00:05.00', '0:00:06.00')],
		['different alignment', foreground.replace('{\\bord0', '{\\an8\\bord0')],
		['same layer', foreground.replace('Dialogue: 1', 'Dialogue: 0')]
	])('does not protect unrelated %s', (label, other) => {
		const cues = normalizeSubtitleText(documentWith([glow, other]), 'ass');
		expect(cues.every(cue => !cue.controlsProtected)).toBe(true);
	});
	it('does not mutate caller cues or associate events across separate sources', () => {
		const cues = normalizeSubtitleText(documentWith([foreground]), 'ass');
		const result = protectSubtitleCompositeCues(cues);
		expect(result[0]).toBe(cues[0]);
		expect(result[0].controlsProtected).toBeUndefined();
		expect(normalizeSubtitleText(documentWith([glow]), 'ass')[0].controlsProtected).toBeUndefined();
	});
});
