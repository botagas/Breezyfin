import {render, screen} from '@testing-library/react';
import PlayerSubtitleOverlay from '../PlayerSubtitleOverlay';
import {findActiveSubtitleCues, normalizeSubtitleEvents} from '../../utils/subtitleRenderer';

// Decorative SVG nodes have no accessible role. Snapshot their identities before rerender.
const drawingNodes = (view, tag = 'svg') => Array.from(view.container.getElementsByTagName(tag));

const metrics = {clientWidth: 1280, clientHeight: 720, videoWidth: 1280, videoHeight: 720};
const shape = (text, end = 4, layer = 1) => ({
	Format: 'ass', StartPositionTicks: 0, EndPositionTicks: end * 10000000,
	PlayResX: 640, PlayResY: 360, Layer: layer, Text: text
});
const moving = shape('{\\an5\\move(50,40,300,200)\\fad(1000,0)\\p1}m 0 0 l 20 0 20 20 c');
const overlay = (events, time, videoElement = metrics) => (
	<PlayerSubtitleOverlay cues={findActiveSubtitleCues(events, time).cues} videoElement={videoElement} />
);

it('retains the drawing and path across movement, fading, neighbor expiry, resize and backwards seek', () => {
	const events = normalizeSubtitleEvents([shape('{\\pos(20,30)\\p1}m 1 1 l 3 3', 1, 0), moving]);
	const view = render(overlay(events, 0.25));
	const drawings = drawingNodes(view);
	expect(drawings).toHaveLength(2);
	const svg = drawings[1];
	const path = svg.querySelector('path');
	const position = svg.closest('[data-align]');
	const before = position.style.cssText;
	const opacity = svg.parentElement.style.opacity;
	const initialWidth = svg.style.width;
	view.rerender(overlay(events, 2));
	expect(drawingNodes(view)[0]).toBe(svg);
	expect(svg.querySelector('path')).toBe(path);
	expect(position.style.cssText).not.toBe(before);
	expect(svg.parentElement.style.opacity).not.toBe(opacity);
	view.rerender(overlay(events, 0.25, {...metrics, clientWidth: 640, clientHeight: 360}));
	expect(drawingNodes(view)[1]).toBe(svg);
	expect(svg.style.width).not.toBe(initialWidth);
	view.rerender(overlay(events, 0.25));
	expect(position.style.cssText).toBe(before);
	expect(svg.querySelector('path')).toBe(path);
});

it('distinguishes identical simultaneous events and never reuses a replaced document', () => {
	const events = normalizeSubtitleEvents([moving, moving]);
	const view = render(overlay(events, 1));
	const original = drawingNodes(view);
	expect(original).toHaveLength(2);
	view.rerender(overlay(events, 2));
	const current = drawingNodes(view);
	original.forEach((svg, index) => expect(current[index]).toBe(svg));
	view.rerender(overlay(normalizeSubtitleEvents([moving, moving]), 2));
	original.forEach(svg => expect(svg.isConnected).toBe(false));
});

it('keeps clipped drawings and mixed labels in their authored wrappers', () => {
	const events = normalizeSubtitleEvents([shape('{\\clip(0,0,320,180)\\move(5,5,45,45)\\p1}m 1 1 l 10 10{\\p0}Label')]);
	const view = render(overlay(events, 1));
	const drawing = drawingNodes(view)[0];
	expect(drawing.closest('.subtitleClipLayer')).toBeTruthy();
	expect(screen.getByText('Label')).toBeTruthy();
	view.rerender(overlay(events, 2));
	expect(drawingNodes(view)[0]).toBe(drawing);
	expect(screen.getByText('Label')).toBeTruthy();
});

it('retains the drawing while an origin transform becomes active', () => {
	const events = normalizeSubtitleEvents([shape('{\\pos(20,40)\\org(60,40)\\t(1000,3000,\\frz90)\\p1}m 1 1 l 10 10')]);
	const view = render(overlay(events, 0.5));
	const svg = drawingNodes(view)[0];
	const layer = svg.closest('.subtitleTransformLayer');
	const initial = layer.style.transform;
	view.rerender(overlay(events, 2));
	expect(drawingNodes(view)[0]).toBe(svg);
	expect(layer.style.transform).not.toBe(initial);
});

it('reuses all surviving paths when a dense sibling group expires', () => {
	const events = normalizeSubtitleEvents([
		...Array.from({length: 50}, () => ({...moving, Layer: 0, EndPositionTicks: 10000000})),
		...Array(200).fill(moving)
	]);
	const view = render(overlay(events, 0.5));
	const paths = drawingNodes(view, 'path');
	expect(paths).toHaveLength(250);
	view.rerender(overlay(events, 1.5));
	const current = drawingNodes(view, 'path');
	expect(current).toHaveLength(200);
	expect(paths.slice(50).every((path, index) => path === current[index])).toBe(true);
	view.rerender(overlay(events, 5));
	expect(drawingNodes(view)).toHaveLength(0);
});
