import {act, render, screen} from '@testing-library/react';
import PlayerSubtitleOverlay from '../PlayerSubtitleOverlay';
import {getSubtitleControlsLift, isSubtitleDialogueCue} from '../../utils/subtitleRendererAssStage';

const metrics = {clientWidth: 1920, clientHeight: 1080, videoWidth: 1920, videoHeight: 1080};
const rect = (top, bottom) => ({left: 0, right: 1920, width: 1920, top, bottom, height: bottom - top});
const dialogue = {
	layoutMode: 'ass', format: 'ass', placement: 'bottom', horizontalAlign: 'center',
	lines: ['Dialogue'], sourceMargins: {vertical: 55, playResX: 1920, playResY: 1080}
};

describe('dialogue controls avoidance', () => {
	let frames;
	let id;
	let controls;
	let controlsRef;
	let bar;
	let controlsTop;
	let groupShift;
	const flush = () => act(() => {
		const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback());
	});
	beforeEach(() => {
		frames = new Map(); id = 0; controlsTop = 820; groupShift = 0;
		controls = document.createElement('div'); bar = document.createElement('div');
		bar.dataset.playerBottomControls = 'true'; controls.appendChild(bar); document.body.appendChild(controls);
		controlsRef = {current: controls};
		jest.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {frames.set(++id,callback); return id;});
		jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(frame => frames.delete(frame));
		jest.spyOn(window.Element.prototype, 'getBoundingClientRect').mockImplementation(function () {
			if (this === bar) return rect(controlsTop,1080);
			if (this.hasAttribute('data-subtitle-stage')) return rect(0,1080);
			if (this.hasAttribute('data-subtitle-collision-layer')) return rect(910 + groupShift,1080 + groupShift);
			return rect(910 + groupShift,1025 + groupShift);
		});
	});
	afterEach(() => {controls.remove(); jest.restoreAllMocks();});
	const renderOverlay = (extra = {}) => <PlayerSubtitleOverlay cues={[dialogue]} videoElement={metrics} controlsRef={controlsRef} diagnosticsEnabled {...extra} />;

	it('temporarily lifts authored dialogue and restores its original margin on hide', () => {
		const view = render(renderOverlay({controlsVisible: true})); flush();
		const box = screen.getByText('Dialogue').closest('.subtitleText');
		expect(box.style.marginBottom).toBe('55.000px');
		expect(box.style.transform).toBe('translateY(-226.600px)');
		expect(box.dataset.assFitReason).toBe('controls-avoidance');
		view.rerender(renderOverlay({controlsVisible: false}));
		expect(box.style.transform).toBe('');
		expect(box.dataset.assFitReason).toBe('authored-margins');
		expect(frames.size).toBe(0);
		view.rerender(renderOverlay({controlsVisible: true})); flush();
		expect(box.style.transform).toBe('translateY(-226.600px)');
	});
	it('lifts a dialogue stack uniformly without collapsing its ordering', () => {
		render(renderOverlay({controlsVisible: true, cues: [{...dialogue,lines:['First']},{...dialogue,lines:['Second']}]})); flush();
		expect(screen.getByText('First').closest('.subtitleText').style.transform).toBe('translateY(-226.600px)');
		expect(screen.getByText('Second').closest('.subtitleText').style.transform).toBe('translateY(-226.600px)');
	});
	it.each([
		{absolutePosition:{xPercent:50,yPercent:90}}, {drawing:{paths:[{d:'M0 0 L10 0 L10 10',fill:'currentColor'}],viewBox:{value:'0 0 10 10',width:10,height:10}}},
		{move:{}},{origin:{}},{clip:{x1:0,y1:0,x2:10,y2:10}}, {sourceStyle:{transform:'rotate(15deg)'}},
		{transforms:[{kind:'transform'}]}, {runLines:[[{text:'Lyric',karaoke:{durationMs:100},style:{}}]]}, {placement:'top'}, {placement:'middle'}
	])('does not lift protected geometry: %j', (metadata) => {
		const cue = {...dialogue,...metadata};
		expect(isSubtitleDialogueCue(cue)).toBe(false);
		render(renderOverlay({controlsVisible:true,cues:[cue]}));
		expect(frames.size).toBe(0);
	});
	it('does not move authored dialogue without a visible, measurable controls bar', () => {
		controlsRef.current = null;
		const view = render(renderOverlay({controlsVisible:true})); flush();
		expect(screen.getByText('Dialogue').closest('.subtitleText').style.transform).toBe('');
		view.rerender(renderOverlay({controlsVisible:false}));
		expect(frames.size).toBe(0);
	});
	it('remeasures controls size without accumulating lift and cancels work on unmount', () => {
		const view = render(renderOverlay({controlsVisible:true})); flush();
		controlsTop = 750;
		act(() => window.dispatchEvent(new Event('resize'))); flush();
		expect(screen.getByText('Dialogue').closest('.subtitleText').style.transform).toBe('translateY(-296.600px)');
		act(() => window.dispatchEvent(new Event('resize')));
		view.unmount();
		expect(frames.size).toBe(0);
	});
	it('accounts for updated whole-layer offsets without changing saved margins', () => {
		const view = render(renderOverlay({controlsVisible:true})); flush();
		groupShift = -80;
		view.rerender(renderOverlay({controlsVisible:true,settings:{subtitleOverlayOffsetStyled:true,subtitleOverlayOffsetYPx:80}})); flush();
		expect(screen.getByText('Dialogue').closest('.subtitleText').style.transform).toBe('translateY(-146.600px)');
		expect(screen.getByText('Dialogue').closest('.subtitleText').style.marginBottom).toBe('55.000px');
	});
	it('uses no lift when letterboxing already clears the controls', () => {
		expect(getSubtitleControlsLift({cueRect:rect(650,740),stageRect:rect(140,940),controlsRect:rect(820,1080)})).toBe(0);
	});
	it('caps lift at the visible video stage and rejects unavailable measurements', () => {
		expect(getSubtitleControlsLift({cueRect:rect(150,950),stageRect:rect(140,940),controlsRect:rect(500,1080)})).toBe(-10);
		expect(getSubtitleControlsLift()).toBe(0);
	});
});
