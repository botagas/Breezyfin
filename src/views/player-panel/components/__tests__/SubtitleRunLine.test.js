import {render, screen} from '@testing-library/react';
import SubtitleRunLine from '../SubtitleRunLine';

const runs = Array.from({length: 32}, (_, i) => ({
	text: 'word',
	style: {color: i % 2 ? 'red' : 'green', fontSize: '5vh', '--bf-player-subtitle-current-outline-size': '1px'}
}));
const line = (items, height = 720) => <SubtitleRunLine runs={items} stageGeometry={{width: 1280, height}} />;

it('retains the same spans and rules when only cue position or stage width changes', () => {
	const moving = x => <SubtitleRunLine runs={runs} stageGeometry={{width: 1280 + x, height: 720}}
		absolutePosition={{x, y: 22}} scriptGeometry={{playResY: 360}} />;
	const view = render(moving(0));
	const span = screen.getAllByText('word')[33];
	const sheet = document.styleSheets[document.styleSheets.length - 1];
	const rule = sheet.cssRules[0];
	view.rerender(moving(50));
	expect(screen.getAllByText('word')[33]).toBe(span);
	expect(document.styleSheets[document.styleSheets.length - 1].cssRules[0]).toBe(rule);
});

it('refreshes unscaled borders on layout resolution changes without changing font size', () => {
	const items = runs.map(run => ({...run, style: {...run.style, '--bf-player-subtitle-current-outline-size': '1vh'}}));
	const sized = layoutResY => <SubtitleRunLine runs={items} stageGeometry={{width: 1280, height: 720}}
		scriptGeometry={{scaledBorderAndShadow: false, playResY: 360, layoutResX: 640, layoutResY}} />;
	const view = render(sized(360));
	const span = screen.getAllByText('word')[33];
	const size = () => window.getComputedStyle(span).getPropertyValue('--bf-player-subtitle-current-outline-size');
	expect(size()).toBe('7.200px');
	view.rerender(sized(720));
	expect(size()).toBe('3.600px');
	expect(window.getComputedStyle(span).fontSize).toBe('36.000px');
});

it('drops obsolete outline rules and effect spans when the run styles change', () => {
	const count = document.styleSheets.length;
	const view = render(line(runs));
	view.rerender(line(runs.map(run => ({...run, style: {color: 'blue'}}))));
	expect(document.styleSheets[count].cssRules).toHaveLength(1);
	expect(screen.getAllByText('word')).toHaveLength(32);
	expect(screen.queryByText('word', {selector: '[data-ass-layer="effects"] span'})).toBeNull();
	view.rerender(line(runs.map(run => ({...run, karaoke: {active: true}}))));
	expect(document.styleSheets.length).toBe(count);
	expect(screen.getAllByText('word')[32].style.color).toBe('green');
});

it('shares nonadjacent styles across a dense line, resizes and releases the scoped sheet', () => {
	const initial = document.styleSheets.length;
	const view = render(line(runs));
	const spans = screen.getAllByText('word');
	expect(spans).toHaveLength(64);
	expect(document.styleSheets[initial].cssRules).toHaveLength(4);
	expect(spans[0].className).toBe(spans[2].className);
	expect(spans[0].className).not.toBe(spans[32].className);
	expect(window.getComputedStyle(spans[33]).fontSize).toBe('36.000px');
	view.rerender(line(runs, 360));
	expect(window.getComputedStyle(spans[33]).fontSize).toBe('18.000px');
	expect(document.styleSheets.length).toBe(initial + 1);
	view.unmount();
	expect(document.styleSheets.length).toBe(initial);
});

it('keeps karaoke inline and distinct effects layers when shared styles are unavailable', () => {
	const view = render(line(runs.map(run => ({...run, karaoke: {active: true}}))));
	expect(screen.getAllByText('word')[32].style.color).toBe('green');
	const insert = jest.spyOn(window.CSSStyleSheet.prototype, 'insertRule').mockImplementation(() => { throw Error('blocked'); });
	try {
		view.rerender(line(runs));
		expect(screen.getAllByText('word')[32].style.color).toBe('green');
		expect(screen.getAllByText('word')).toHaveLength(64);
	} finally {
		insert.mockRestore();
	}
});
