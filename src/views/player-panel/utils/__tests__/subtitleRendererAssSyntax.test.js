import {scanAssOverrideBlocks, scanAssTags, splitAssTransformArguments} from '../subtitleRendererAssSyntax';
import {normalizeSubtitleText, normalizeSubtitleEvents, findActiveSubtitleCues} from '../subtitleRenderer';

const ass = text => `[Script Info]\nPlayResX: 640\nPlayResY: 360\n[Events]\nFormat: Layer, Start, End, Style, Text\nDialogue: 0,0:00:00.00,0:00:02.00,Default,${text}`;

describe('shared ASS override scanner', () => {
	it('recognizes tags after comments and removes pure ASS comments', () => {
		const [cue] = normalizeSubtitleText(ass('{note}{generated effect \\an5\\pos(200,100)\\p1}m 0 0 l 20 0 20 20 0 20'), 'ass');
		expect(cue.lines).toEqual([]);
		expect(cue.drawing.paths).toHaveLength(1);
		expect(cue.absolutePosition.x).toBe(200);
		expect(cue.placement).toBe('middle');
	});
	it('preserves literal caption braces unless an ASS tag is recognized', () => {
		const [cue] = normalizeSubtitleEvents([{Text: '{literal} {\\unknown} {comment \\an8}<i>Top</i>', StartPositionTicks: 0, EndPositionTicks: 10}]);
		expect(cue.runLines.flat().map(run => run.text).join('')).toBe('{literal} {\\unknown} Top');
		expect(cue.placement).toBe('top');
	});
	it('preserves text outside incomplete blocks and resumes at the next completed block', () => {
		const blocks = scanAssOverrideBlocks('Visible {broken {\\i1}Italic');
		expect(blocks).toHaveLength(1);
		expect(blocks[0].index).toBe(16);
		expect(normalizeSubtitleText(ass('Visible {unclosed'), 'ass')[0].lines).toEqual(['Visible {unclosed']);
	});
	it('separates sibling transforms and balances nested parameter parentheses', () => {
		const [block] = scanAssOverrideBlocks('{\\bord1\\t(0,100,\\clip(0,0,10,10)\\bord4)\\t(100,200,\\bord2)}');
		expect(block.tags.filter(tag => tag.transform).map(tag => tag.payload)).toEqual(['0,100,\\clip(0,0,10,10)\\bord4', '100,200,\\bord2']);
		expect(block.staticBlock).toBe('{\\bord1}');
		expect(splitAssTransformArguments('0,100,\\clip(0,0,10,10)\\bord4')).toEqual(['0','100','\\clip(0,0,10,10)\\bord4']);
	});
	it('does not leak future or malformed transform properties into static extraction', () => {
		const [cue] = normalizeSubtitleText(ass('{\\an8\\t(0,1000,\\fs80\\pos(1,1)\\p1)}Caption'), 'ass');
		expect(cue.sourceFontSize).toBeUndefined();
		expect(cue.absolutePosition).toBeUndefined();
		expect(cue.drawing).toBeUndefined();
		expect(scanAssTags('\\bord1\\t(0,100,\\bord9').filter(tag => tag.transform)[0].complete).toBe(false);
		const [malformed] = normalizeSubtitleText(ass('{\\bord1\\t(0,100,\\p1}Still visible'), 'ass');
		expect(malformed.drawing).toBeUndefined();
		expect(malformed.lines).toEqual(['Still visible']);
	});
	it('handles drawing/text transitions after a comment prefix', () => {
		const [cue] = normalizeSubtitleText(ass('{effect \\p1}m 0 0 l 10 0 10 10{\\p0}Caption'), 'ass');
		expect(cue.drawing).toBeTruthy();
		expect(cue.runLines.flat().map(run => run.text).join('')).toBe('Caption');
		expect(findActiveSubtitleCues([cue], 1).cues).toHaveLength(1);
	});
	it('scans dense and malformed inputs without recursive traversal', () => {
		expect(scanAssOverrideBlocks('{comment \\an8}'.repeat(2000))).toHaveLength(2000);
		expect(scanAssTags('\\t(' + '('.repeat(10000))).toHaveLength(1);
	});
});
