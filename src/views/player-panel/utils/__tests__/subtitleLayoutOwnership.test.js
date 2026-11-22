import {normalizeSubtitleEvents, normalizeSubtitleText, parseSubtitleCueText} from '../subtitleRenderer';
import {buildAssSourceMargins} from '../subtitleRendererAss';
import {normalizeAssPlayRes} from '../subtitleRendererAssDimensions';
import {getSubtitleCueTextStyle} from '../subtitleOverlaySettings';
import {getAssCueContainmentPolicy} from '../subtitleRendererAssStage';

const makeAss = ({alignment = 1, header = 'PlayResX: 1920\nPlayResY: 1080', text = 'Synthetic notice\\NSecond line', margins = '0,0,0'} = {}) => `[Script Info]
${header}
WrapStyle: 0
[V4+ Styles]
Format: Name, Fontname, Fontsize, Alignment, MarginL, MarginR, MarginV
Style: Notice,Arial,35,${alignment},429,54,147
[Events]
Format: Layer, Start, End, Style, MarginL, MarginR, MarginV, Text
Dialogue: 0,0:00:01.00,0:00:04.00,Notice,${margins},${text}`;

const stage = {width: 1920, height: 1080};

describe('subtitle layout ownership', () => {
	it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])('preserves stage-relative ASS margins for alignment %s', (alignment) => {
		const [cue] = normalizeSubtitleText(makeAss({alignment}), 'ass');
		expect(cue.layoutMode).toBe('ass');
		expect(cue.horizontalAlign).toBe(['left', 'center', 'right'][(alignment - 1) % 3]);
		expect(cue.placement).toBe(alignment < 4 ? 'bottom' : (alignment < 7 ? 'middle' : 'top'));
		const style = getSubtitleCueTextStyle({}, cue, stage);
		expect(style).toEqual(expect.objectContaining({padding: 0, lineHeight: 'normal', marginLeft: '429.000px', marginRight: '54.000px'}));
		expect(style.marginBottom).toBe(alignment < 4 ? '147.000px' : undefined);
		expect(style.marginTop).toBe(alignment > 6 ? '147.000px' : undefined);
		expect(getAssCueContainmentPolicy(cue).contain).toBe(false);
		expect(cue.lines).toEqual(['Synthetic notice', 'Second line']);
	});

	it('uses nonzero event margins and falls back to style margins for zero', () => {
		const [cue] = normalizeSubtitleText(makeAss({margins: '120,0,80'}), 'ass');
		expect(getSubtitleCueTextStyle({}, cue, stage)).toEqual(expect.objectContaining({marginLeft: '120.000px', marginRight: '54.000px', marginBottom: '80.000px'}));
	});

	it('does not assign authored layout merely because an alignment override exists', () => {
		const [cue] = normalizeSubtitleEvents([{Text: '{\\an8}Caption', StartPositionTicks: 0, EndPositionTicks: 100}]);
		expect(cue.layoutMode).toBe('managed');
		expect(cue.placement).toBe('top');
	});

	it.each([{AssStyle: {fontSize: 20}}, {PlayResX: 640}, {AssMarginV: 0}])('recognizes structured ASS metadata: %j', (metadata) => {
		const [cue] = normalizeSubtitleEvents([{...metadata, Text: 'Caption', StartPositionTicks: 0, EndPositionTicks: 100}]);
		expect(cue.layoutMode).toBe('ass');
	});

	it.each([
		[undefined, undefined, 384, 288], [0, -1, 384, 288], ['bad', Infinity, 384, 288],
		[1920, 1080, 1920, 1080], [640, undefined, 640, 480], [undefined, 360, 480, 360],
		[1280, 0, 1280, 1024], [0, 1024, 1280, 1024], [5, undefined, 5, 3], [1, undefined, 1, 1]
	])('normalizes resolution (%s, %s)', (x, y, expectedX, expectedY) => {
		expect(normalizeAssPlayRes(x, y)).toEqual({playResX: expectedX, playResY: expectedY});
	});

	it('uses the inferred plane for positions and font sizes', () => {
		const [cue] = normalizeSubtitleText(makeAss({header: 'PlayResY: 360', text: '{\\pos(240,180)\\fs20}Positioned'}), 'ass');
		expect(cue.scriptGeometry.playResX).toBe(480);
		expect(cue.absolutePosition.xPercent).toBe(50);
		expect(cue.absolutePosition.yPercent).toBe(50);
		expect(getSubtitleCueTextStyle({}, cue, {width: 960, height: 720}).fontSize).toBe('40.000px');
	});
	it('uses paired resolution inference for direct parser and margin helper calls', () => {
		const parsed = parseSubtitleCueText('{\\pos(240,180)}Positioned', undefined, 360);
		expect(parsed.absolutePosition.xPercent).toBe(50);
		expect(parsed.absolutePosition.yPercent).toBe(50);
		const margins = buildAssSourceMargins({marginL: 120, playResY: 360});
		expect(margins.playResX).toBe(480);
		expect(margins.leftPercent).toBe(25);
	});
});
