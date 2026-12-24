import {normalizeSubtitleEvents, normalizeSubtitleText} from '../subtitleRenderer';
const event = (Text, extra = {}) => normalizeSubtitleEvents([{Text, StartPositionTicks: 0, EndPositionTicks: 100, ...extra}])[0];
const runs = (cue) => cue.runLines.flat();

describe('format-aware subtitle markup runs', () => {
	it('applies HTML italics even with ASS alignment overrides', () => {
		const cue = event('{\\an8}<i>Caption</i>');
		expect(cue.placement).toBe('top');
		expect(runs(cue)).toEqual([{text: 'Caption', style: {fontStyle: 'italic'}}]);
	});
	it('preserves HTML nesting across ASS run boundaries and line breaks', () => {
		const cue = event('<i>First {\\b1}bold<br><u>underlined</u></i> normal');
		expect(cue.runLines).toHaveLength(2);
		expect(runs(cue).find(run => run.text === 'bold').style).toEqual({fontStyle: 'italic', fontWeight: 700});
		expect(runs(cue).find(run => run.text === 'underlined').style).toEqual({fontStyle: 'italic', fontWeight: 700, textDecoration: 'underline'});
		expect(runs(cue).find(run => run.text === ' normal').style.fontStyle).toBeUndefined();
	});
	it.each(['srt', 'vtt'])('preserves nested color and formatting for %s', (format) => {
		const [cue] = normalizeSubtitleText('1\n00:00:01.000 --> 00:00:03.000\n<b><font color="red">A<i>B</i></font>C</b>', format);
		expect(runs(cue)).toEqual([
			{text: 'A', style: {fontWeight: 700, color: 'red'}},
			{text: 'B', style: {fontWeight: 700, color: 'red', fontStyle: 'italic'}},
			{text: 'C', style: {fontWeight: 700}}
		]);
	});
	it('decodes escaped formatting once without recursively interpreting entities', () => {
		const cue = event('&lt;i&gt;A &amp; B&lt;/i&gt; &amp;lt;i&amp;gt;literal');
		expect(runs(cue)[0]).toEqual({text: 'A & B', style: {fontStyle: 'italic'}});
		expect(runs(cue).map(run => run.text).join('')).toContain('&lt;i&gt;literal');
	});
	it('removes executable elements and attributes, retaining visible text', () => {
		const cue = event('<i onclick="bad()">Safe<script>bad()</script><img src="x" onerror="bad()"></i><span style="color:expression(bad)">Text</span>');
		expect(runs(cue).map(run => run.text).join('')).toBe('SafeText');
		expect(JSON.stringify(runs(cue))).not.toMatch(/onclick|onerror|expression|bad\(/);
	});
	it('handles malformed nesting without printing formatting tags', () => {
		const cue = event('{\\an8}<b>A<i>B</b>C</i>');
		expect(runs(cue).map(run => run.text).join('')).toBe('ABC');
	});
	it('preserves literal HTML-looking text in a raw ASS document', () => {
		const [cue] = normalizeSubtitleText('[Events]\nFormat: Layer, Start, End, Style, Text\nDialogue: 0,0:00:01.00,0:00:03.00,Default,<i>Literal</i>', 'ass');
		expect(cue.lines).toEqual(['&lt;i&gt;Literal&lt;/i&gt;']);
		expect(cue.runLines).toBeUndefined();
	});
	it('retains literal tags and ASS italics together in raw ASS', () => {
		const cue = event('{\\i1}<i>Literal</i>{\\i0}', {Format: 'ass'});
		expect(runs(cue)[0]).toEqual({text: '<i>Literal</i>', style: {fontStyle: 'italic'}});
	});
});
