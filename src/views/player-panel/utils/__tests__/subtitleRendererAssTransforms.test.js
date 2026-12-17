import {findActiveSubtitleCues, normalizeSubtitleText} from '../subtitleRenderer';
const documentFor = tags => `[Script Info]\nPlayResX: 640\nPlayResY: 360\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, Alignment\nStyle: Default,Arial,20,&H00FFFFFF,2\n[Events]\nFormat: Layer, Start, End, Style, Text\nDialogue: 0,0:00:00.00,0:00:02.00,Default,{${tags}}Synthetic`;
const prepare = tags => normalizeSubtitleText(documentFor(tags), 'ass');
const at = (events, seconds) => findActiveSubtitleCues(events, seconds).cues[0].activeSourceStyle;
const scaleAt = (events, seconds) => at(events, seconds).transform?.match(/scaleX\(([^)]+)\)/)?.[1] || '1.000';

describe('ordered compiled ASS transforms', () => {
	it('keeps consecutive same-property transforms separate at boundaries and midpoints', () => {
		const events = prepare('\\fscx30\\t(0,80,\\fscx56)\\t(80,600,\\fscx20)');
		expect(events[0].transforms.filter(op => op.kind === 'transform')).toHaveLength(2);
		for (const [time, scale] of [[0, '0.300'], [0.04,'0.430'],[0.08,'0.560'],[0.34,'0.380'],[0.6,'0.200']]) {
			expect(at(events,time).transform).toContain(`scaleX(${scale})`);
		}
	});
	it('composes overlapping transforms in source order, matching libass interpolation', () => {
		const events = prepare('\\fscx100\\t(0,1000,\\fscx200)\\t(0,1000,\\fscx300)');
		expect(at(events,0.5).transform).toContain('scaleX(2.250)');
	});
	it('does not reset unrelated properties when another animation starts', () => {
		const events = prepare('\\fscx100\\bord1\\t(0,1000,\\fscx200)\\t(500,1000,\\bord5)');
		const style = at(events,0.75);
		expect(style.transform).toContain('scaleX(1.750)');
		expect(style['--bf-player-subtitle-current-outline-size']).toBe('0.833vh');
	});
	it('preserves static tag ordering after a transform and repeated assignments', () => {
		const events = prepare('\\fscx100\\t(0,1000,\\fscx200)\\fscx100');
		expect(scaleAt(events,0.5)).toBe('1.000');
	});
	it('supports omitted timing, acceleration, instantaneous transforms, and repeatable seeks', () => {
		const events = prepare('\\fscx100\\t(2,\\fscx200)');
		expect(at(events,1).transform).toContain('scaleX(1.250)');
		expect(scaleAt(events,0)).toBe('1.000');
		expect(at(events,1).transform).toContain('scaleX(1.250)');
		const instant = prepare('\\fscx100\\t(100,100,\\fscx200)');
		expect(scaleAt(instant,0.099)).toBe('1.000');
		expect(at(instant,0.1).transform).toContain('scaleX(2.000)');
	});
	it('does not let nested unsupported parameters absorb the next animation', () => {
		const events = prepare('\\bord1\\t(0,1000,\\clip(0,0,10,10)\\bord5)\\t(0,1000,\\blur2)');
		const style = at(events,0.5);
		expect(style['--bf-player-subtitle-current-outline-size']).toBe('0.833vh');
		expect(style['--bf-player-subtitle-current-shadow-blur']).toBe('0.278vh');
		expect(events[0].clip).toBeUndefined();
	});
	it('preserves animated color channels while independently animating alpha', () => {
		const events = prepare('\\t(0,1000,\\c&H0000FF&)\\t(0,1000,\\1a&HFF&)');
		expect(at(events,0.5).color).toBe('rgba(255, 128, 128, 0.500)');
	});
});
