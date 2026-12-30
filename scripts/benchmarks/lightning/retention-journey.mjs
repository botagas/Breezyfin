import {callbackFps} from '../measure.mjs';
import {guardedRoute, press, tap} from './comparison.mjs';

const now = () => performance.now();
const later = ms => new Promise(resolve => setTimeout(resolve, ms));
const next = () => new Promise(resolve => window.requestAnimationFrame(resolve));
const settled = (s, route) => s.route === route && s.focused === -1 && s.index === 0 && !s.more && !s.details &&
	s.drawn && !s.pending && !s.pages?.pending && !s.art.pending && s.art.ready === s.art.wanted;

function checkpoint(lab, s) {
	const {memUsed} = lab.memory();
	const labels = lab.labelStats();
	const {pages} = s.pages || {};
	const {entries, requests, bytes, keys, evictions} = s.art;
	const bitmap = lab.bitmapStats();
	const {schedule} = lab.movieStats();
	if (labels.peakCount > 192 || labels.peakBytes > 4194304 || entries > 84 || bytes > 8388608) {
		throw Error('Retention budget exceeded');
	}
	if (labels.fallback && (labels.entries || labels.bytes || labels.active)) throw Error('Fallback left protected labels');
	if (!bitmap || bitmap.waiting > 6 || bitmap.peakBytes > 8388608 || bitmap.sources !== entries ||
		bitmap.prepared !== bitmap.transferred + bitmap.discarded + bitmap.waiting) throw Error('Invalid bitmap ownership');
	return {labels, pages, entries, requests, bytes, keys, evictions, bitmap, schedule, memUsed};
}

// Sample the first callback with focus separately from the end of the input interval.
async function scroll(lab, check, depth, pace) {
	const steps = [], gaps = [];
	await next();
	const start = now();
	let step, frame, last = start, turn;
	function tick() {
		const time = now();
		gaps.push(time - last);
		last = time;
		if (step && step.ready === undefined) {
			const s = lab.state();
			if (s.route === 'movies' && s.focused === -1 && s.index === step.index) {
				step.focus ??= time - start - step.at;
				if (s.drawn) step.ready = time - start - step.at;
			}
		}
		frame = window.requestAnimationFrame(tick);
	}
	const onGrid = index => {
		const s = check();
		if (s.route !== 'movies' || s.index !== index || s.focused !== -1 || s.details ||
			s.pages?.failed || s.scroll !== s.target) throw Error('Unexpected Movies position');
		return s;
	};
	try {
		frame = window.requestAnimationFrame(tick);
		for (let i = 1; i <= 2 * depth; i++) {
			const down = i <= depth;
			const index = (down ? i : 2 * depth - i) * 3;
			onGrid(index + (down ? -3 : 3));
			const from = now();
			step = {index, at: from - start};
			steps.push(step);
			press(document, down ? 40 : 38);
			await later(Math.max(0, pace - (now() - from)));
			const s = onGrid(index);
			step.late = !s.drawn;
			step.elapsed = now() - from;
			if (i === depth) turn = checkpoint(lab, s);
		}
		const elapsed = now() - start;
		return {steps, turn, gaps, elapsed, fps: callbackFps(gaps, [[0, elapsed]])};
	} finally {
		window.cancelAnimationFrame(frame);
	}
}

// Inspector-only. Never start a second pass without rechecking the operator and the catalog.
export async function retentionJourney({home, expected, enabled, depth = 36, pace = 120} = {}) {
	if (![home, expected].every(Number.isInteger) || typeof enabled !== 'boolean' ||
		![36, 96].includes(depth) || ![120, 160].includes(pace)) throw Error('Invalid retention route');
	return guardedRoute(async running => {
		const lab = window.lightningLab;
		function check() {
			const s = lab?.state();
			if (!running() || !document.hasFocus() || document.hidden || window.innerWidth !== 1920 ||
				window.innerHeight !== 1080 || s?.source !== 'TestUser' || s.phase !== 'connected' ||
				s.renderer !== 'lightning-shell' || s.video || s.textureErrors || s.art?.failures ||
				s.style !== 'lens' || s.mode !== 'adaptive' || !s.preload || s.art?.maxEntries !== 84) {
				throw Error('Inactive retention route');
			}
			return s;
		}
		async function until(test) {
			const start = now();
			while (!test(check())) {
				if (now() - start > 10000) throw Error('Retention route timed out');
				await later(50);
			}
		}
		const initial = check();
		const previous = lab.labelStats().enabled;
		const options = lab.movieStats();
		if (!settled(initial, 'home') || initial.row !== 0 || !lab.matchesOrder(home) ||
			!options.slots || !options.defer || !options.layout || !lab.bitmapStats() ||
			!lab.setLabelRetention(enabled)) throw Error('Start on matching Home with default Movies options');
		tap(1711, 65);
		await until(s => s.popup === 'libraries');
		await later(180);
		if (check().popup !== 'libraries') throw Error('Libraries closed');
		tap(1458, 232);
		await until(s => {
			if (s.route === 'movies' && s.index !== 0) throw Error('Start on Movies card zero');
			return settled(s, 'movies');
		});
		await later(640);
		const grid = check();
		if (!settled(grid, 'movies') || !lab.matchesMovies(expected) || grid.shader !== 'navLens' ||
			!(grid.pages?.total >= 3 * depth + 4)) throw Error('Check Movies order and size');
		const before = checkpoint(lab, grid);
		const run = await scroll(lab, check, depth, pace);
		await until(s => settled(s, 'movies'));
		await later(350);
		const final = check();
		if (!settled(final, 'movies') || !lab.matchesMovies(expected)) throw Error('Movies order changed');
		const end = checkpoint(lab, final);
		if (end.schedule?.pending || (end.schedule && end.schedule.held !== end.schedule.flushed + end.schedule.dropped)) {
			throw Error('Poster queue did not drain');
		}
		tap(522, 64);
		await until(s => settled(s, 'home'));
		await later(450);
		const after = checkpoint(lab, check());
		if (after.labels.active || after.labels.entries || after.labels.bytes ||
			!lab.matchesOrder(home) || !lab.setLabelRetention(previous)) throw Error('Home not restored');
		if (end.labels.fallback) throw Error('Label fallback: ' + end.labels.fallback);
		if (end.labels.enabled !== enabled || end.labels.active !== enabled) throw Error('Label setting changed');
		if (enabled && !end.labels.peakCount) throw Error('No eligible labels');
		if (!enabled && end.labels.peakCount) throw Error('Unexpected protected labels');
		return {enabled, depth, pace, before, end, after, ...run};
	});
}
