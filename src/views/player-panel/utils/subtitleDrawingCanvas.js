import {getAssCoordinatePlane} from './subtitleRendererAssStage';
import {getDrawingMotion, supportsDrawingMotion} from './subtitleDrawingMotion';
import {getCueOpacityAtTicks} from './subtitleRendererAss';

const MIN_BATCH = 32;
const MAX_PATHS = 256;
const eligibleDrawings = new WeakMap();

export const isWorkerDrawing = event => {
	if (!event.drawing) return false;
	if (!eligibleDrawings.has(event)) {
		const position = event.absolutePosition;
		eligibleDrawings.set(event, event.layoutMode === 'ass' && !event.move &&
			Number.isFinite(position?.xPercent) && Number.isFinite(position?.yPercent) &&
			supportsDrawingMotion(event));
	}
	return eligibleDrawings.get(event);
};

// Only isolate a complete authored position layer. Mixed layers need SVG ordering.
export const splitDrawingFrame = ({events, currentTicks}) => {
	if (events.length < MIN_BATCH) return null;
	const drawings = [];
	const rest = [];
	for (const event of events) {
		if (!event.drawing) {
			if (event.absolutePosition || event.move) return null;
			rest.push(event);
			continue;
		}
		if (!isWorkerDrawing(event)) return null;
		drawings.push(event);
	}
	return drawings.length >= MIN_BATCH ? {drawings, rest, currentTicks} : null;
};
const TRANSFORM = /^(?:scaleX\(([\d.]+)\) ?)?(?:scaleY\(([\d.]+)\) ?)?(?:rotate\((-?[\d.]+)deg\))?$/;

export const getDrawingDocument = events => {
	if (typeof window === 'undefined' || typeof window.Path2D !== 'function') return null;
	let count = 0;
	for (const cue of events) {
		if (cue.drawing && ++count === MIN_BATCH) return {key: cue.cueId, events};
	}
	return null;
};

const getParticle = cue => {
	if (cue.drawing?.paths?.length !== 1 || cue.origin || cue.clip || cue.lines?.length || cue.runLines?.length) return null;
	const path = cue.drawing.paths[0];
	if (cue.drawingMotion) {
		const {scaleX, scaleY, angle} = cue.drawingMotion;
		return {cue, path, fill: path.fill, opacity: cue.opacity, scaleX, scaleY, angle};
	}
	const active = cue.activeSourceStyle;
	const base = cue.sourceStyle;
	const fill = path.fill === 'currentColor' ? active?.color || base?.color : path.fill;
	const opacity = cue.opacity ?? 1;
	// CSS group opacity composites the stroke and fill together, unlike globalAlpha.
	if (!fill || active?.background || base?.background || (path.strokeWidth && (opacity !== 1 || path.stroke === 'none'))) return null;
	const transform = TRANSFORM.exec(active?.transform || base?.transform || '');
	if (!transform) return null;
	return {
		cue, path, fill, opacity,
		scaleX: Number(transform[1] ?? 1),
		scaleY: Number(transform[2] ?? 1),
		angle: Number(transform[3] ?? 0) * Math.PI / 180
	};
};

// A single contiguous run keeps the same paint order as its SVG siblings.
export const findDrawingBatch = cues => {
	let best = null;
	let particles = [];
	if (cues.length < MIN_BATCH) return null;
	for (let i = 0; i < cues.length; i++) {
		const particle = getParticle(cues[i]);
		if (!particle) {
			particles = [];
			continue;
		}
		particles.push(particle);
		if (particles.length >= MIN_BATCH && (!best || particles.length > best.particles.length)) {
			best = {start: i + 1 - particles.length, particles};
		}
	}
	return best;
};

const getPath = (paths, d) => {
	let geometry = paths.get(d);
	if (!geometry) {
		geometry = new globalThis.Path2D(d);
		if (paths.size >= MAX_PATHS) paths.delete(paths.keys().next().value);
		paths.set(d, geometry);
	}
	return geometry;
};

export const prepareDrawingPaths = (paths, drawings) => {
	for (const event of drawings) {
		if (paths.size >= MAX_PATHS) break;
		getPath(paths, event.drawing.paths[0].d);
	}
};

const drawParticle = (ctx, paths, particle, stage, plane, pixelX, pixelY, previous) => {
	const {cue, path, scaleX, scaleY, angle, opacity, fill} = particle;
	const box = cue.drawing.viewBox;
	const width = Math.max(1, box.width * plane.scaleX);
	const height = Math.max(1, box.height * plane.scaleY);
	// SVG's default viewBox fit is xMidYMid meet, followed by CSS center transforms.
	const scale = Math.min(width / box.width, height / box.height);
	const pos = cue.absolutePosition;
	const x = Number.isFinite(pos.x) ? plane.offsetX + pos.x * plane.scaleX : pos.xPercent * stage.width / 100;
	const y = Number.isFinite(pos.y) ? plane.offsetY + pos.y * plane.scaleY : pos.yPercent * stage.height / 100;
	const cx = x + (cue.horizontalAlign === 'left' ? width / 2 : cue.horizontalAlign === 'right' ? -width / 2 : 0);
	const cy = y + (cue.placement === 'top' ? height / 2 : cue.placement === 'bottom' ? -height / 2 : 0);
	// Compose the previous center, rotation, viewBox scale and baseline in paint order.
	const cos = Math.cos(angle) * scale;
	const sin = Math.sin(angle) * scale;
	const a = pixelX * scaleX * cos;
	const b = pixelY * scaleY * sin;
	const c = -pixelX * scaleX * sin;
	const d = pixelY * scaleY * cos;
	const dx = -box.x - box.width / 2;
	const dy = path.baselineOffset - box.y - box.height / 2;
	ctx.setTransform(a, b, c, d, pixelX * cx + a * dx + c * dy, pixelY * cy + b * dx + d * dy);
	const geometry = getPath(paths, path.d);
	if (opacity !== previous?.opacity) ctx.globalAlpha = opacity;
	if (fill !== previous?.fill) ctx.fillStyle = fill;
	ctx.fill(geometry, 'evenodd');
	if (path.strokeWidth > 0) {
		ctx.strokeStyle = path.stroke;
		ctx.lineWidth = path.strokeWidth;
		ctx.lineJoin = 'round';
		ctx.lineCap = 'round';
		ctx.stroke(geometry);
	}
};

export const paintDrawingBatch = (canvas, paths, particles, stage, frame, pixelRatio = globalThis.devicePixelRatio) => {
	const density = Math.min(pixelRatio || 1, 1920 / stage.width, 1080 / stage.height);
	const width = Math.max(1, Math.round(stage.width * density));
	const height = Math.max(1, Math.round(stage.height * density));
	if (canvas.width !== width) canvas.width = width;
	if (canvas.height !== height) canvas.height = height;
	const ctx = canvas.getContext('2d');
	if (!ctx || ctx.isContextLost?.()) throw new Error('Canvas 2D unavailable');
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.clearRect(0, 0, width, height);
	// Positioned drawings use PlayRes coordinates, not the LayoutRes text scale.
	let plane;
	let previous;
	for (const item of frame?.drawings ?? particles) {
		let particle = item;
		if (frame) {
			particle = getDrawingMotion(item, frame.currentTicks);
			particle.cue = item;
			particle.path = item.drawing.paths[0];
			particle.fill = particle.path.fill;
			particle.opacity = getCueOpacityAtTicks(item, frame.currentTicks) ?? 1;
		}
		const script = particle.cue.scriptGeometry;
		if (!plane || !script || script.playResX !== plane.playResX || script.playResY !== plane.playResY) {
			plane = getAssCoordinatePlane(particle.cue, stage);
		}
		drawParticle(ctx, paths, particle, stage, plane, width / stage.width, height / stage.height, previous);
		previous = particle;
	}
};
