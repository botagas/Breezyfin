import {findActiveSubtitleCues, normalizeSubtitleEvents} from '../subtitleRenderer';
import {findDrawingBatch} from '../subtitleDrawingCanvas';

const shape = (tags = '', suffix = '') => ({
	Format: 'ass', StartPositionTicks: 0, EndPositionTicks: 20000000,
	PlayResX: 640, PlayResY: 360,
	Text: '{\\an5\\move(10,20,110,120)\\fad(200,100)\\1c&HFFFFFF&\\fscx30\\fscy40' +
		'\\t(0,800,2,\\fscx75\\fscy60\\blur2)\\t(400,1300,\\fscx20\\frz90)' +
		tags + '\\p1}m 0 0 l 12 0 12 12 c' + suffix
});

it('matches the CSS evaluator through accelerated and overlapping transforms, fades and backward seeks', () => {
	const events = normalizeSubtitleEvents(Array(40).fill(shape()));
	for (const time of [0, 0.1, 0.4, 0.65, 0.8, 1.3, 1.98, 2, 0.65]) {
		const {cues} = findActiveSubtitleCues(events, time);
		const numeric = findDrawingBatch(cues);
		const reference = findDrawingBatch(cues.map(cue => ({...cue, drawingMotion: null})));
		expect(numeric.particles).toHaveLength(40);
		const {scaleX, scaleY, angle, opacity, fill} = reference.particles[0];
		expect(numeric.particles[0]).toMatchObject({scaleX, scaleY, angle, opacity, fill});
		expect(cues[0].drawingMotion).toEqual({scaleX, scaleY, angle});
		expect(cues[0].activeSourceStyle).toBe(cues[0].activeSourceStyle);
	}
});

it('does not need CSS to draw a compatible batch, but retains SVG styling for sparse frames', () => {
	const cues = findActiveSubtitleCues(normalizeSubtitleEvents(Array(40).fill(shape())), 0.4).cues;
	const style = jest.spyOn(cues[0], 'activeSourceStyle', 'get');
	expect(findDrawingBatch(cues).particles[0].scaleX).toBe(0.412);
	expect(style).not.toHaveBeenCalled();
	expect(findDrawingBatch(cues.slice(0, 1))).toBeNull();
	expect(cues[0].activeSourceStyle.transform).toContain('scaleX(');
});

it.each([
	shape('\\org(40,40)'), shape('\\clip(0,0,10,10)'), shape('\\bord2'),
	shape('\\frx45'), shape('\\fax0.2'), shape('', '{\\p0}Label')
])('keeps complex drawings on the full evaluator %#', event => {
	const [cue] = findActiveSubtitleCues(normalizeSubtitleEvents([event]), 0.6).cues;
	expect(cue.drawingMotion).toBeUndefined();
	expect(cue.activeSourceStyle).toBeDefined();
});

it('keeps long overlaps, inclusive ends, layer order, and reverse seeks with the timeline index', () => {
	const events = normalizeSubtitleEvents([
		{Text: 'Long', StartPositionTicks: 0, EndPositionTicks: 120000000, Layer: 2},
		...Array.from({length: 100}, (_, i) => ({
			Text: 'Short', StartPositionTicks: i * 1000000, EndPositionTicks: (i + 1) * 1000000, Layer: 1
		}))
	]);
	const unindexed = events.slice();
	for (const t of [0, 5, 10, 11, 12, 12.1, 3.25]) {
		expect(findActiveSubtitleCues(events, t)).toEqual(findActiveSubtitleCues(unindexed, t));
	}
	expect(findActiveSubtitleCues(events, 10).cues.map(cue => cue.lines[0])).toEqual(['Short', 'Long']);
});
