import {scanAssOverrideBlocks, scanAssTags, splitAssTransformArguments} from './subtitleRendererAssSyntax';
import {JELLYFIN_TICKS_PER_SECOND} from '../../../constants/time';
import {
	DEFAULT_ASS_PLAY_RES_Y,
	buildAssScaledValue
} from './subtitleRendererAssDimensions';
import {buildAssSourceFontSize} from './subtitleRendererAssFontSize';

const SUPPORTED_ASS_TRANSFORM_TAGS = new Set([
	'1a',
	'1c',
	'2a',
	'2c',
	'3a',
	'3c',
	'4a',
	'4c',
	'a',
	'alpha',
	'be',
	'blur',
	'bord',
	'c',
	'fax',
	'fay',
	'fr',
	'frx',
	'fry',
	'frz',
	'fs',
	'fscx',
	'fscy',
	'fsp',
	'shad',
	'xbord',
	'xshad',
	'ybord',
	'yshad'
]);
const ASS_TRANSFORM_SCALAR_DEFAULTS = {
	scaleX: 100,
	scaleY: 100,
	rotationX: 0,
	rotationY: 0,
	rotationZ: 0,
	skewX: 0,
	skewY: 0
};
const ASS_TRANSFORM_SCALED_KEYS = [
	'outline',
	'shadow',
	'shadowX',
	'shadowY',
	'blur',
	'letterSpacing'
];
const ASS_TRANSFORM_COLOR_KEYS = [
	'textColor',
	'secondaryColor',
	'outlineColor',
	'shadowColor'
];
const ASS_TRANSFORM_STEP_KEYS = [
	'fontFamily',
	'bold',
	'italic',
	'underline',
	'strikeOut',
	'borderStyle'
];

const normalizeAssNumber = (value) => {
	const raw = String(value ?? '').trim();
	if (!raw) return null;
	const numberValue = Number(raw);
	return Number.isFinite(numberValue) ? numberValue : null;
};

const parseAssTransformPayload = (payload) => {
	const raw = String(payload || '');
	const parts = splitAssTransformArguments(raw);
	const numbers = parts.map((part) => normalizeAssNumber(part));
	let tagSource = raw;
	let startMs = 0;
	let endMs = null;
	let accel = 1;
	if (numbers.length >= 4 && numbers.slice(0, 3).every((value) => value !== null)) {
		startMs = Math.max(0, numbers[0]);
		endMs = Math.max(0, numbers[1]);
		accel = Math.max(0.01, numbers[2]);
		tagSource = parts.slice(3).join(',');
	} else if (numbers.length >= 3 && numbers.slice(0, 2).every((value) => value !== null)) {
		startMs = Math.max(0, numbers[0]);
		endMs = Math.max(0, numbers[1]);
		tagSource = parts.slice(2).join(',');
	} else if (numbers.length >= 2 && numbers[0] !== null) {
		accel = Math.max(0.01, numbers[0]);
		tagSource = parts.slice(1).join(',');
	}
	return {
		startMs,
		endMs,
		accel,
		tagSource
	};
};

const TAG_STATE_KEYS = {
	b: ['bold'], i: ['italic'], u: ['underline'], s: ['strikeOut'],
	fn: ['fontFamily', 'verticalText'], fs: ['fontSize', 'fontSizeValue'],
	fscx: ['scaleX'], fscy: ['scaleY'], fsp: ['letterSpacing'],
	fr: ['rotationZ'], frz: ['rotationZ'], frx: ['rotationX'], fry: ['rotationY'],
	fax: ['skewX'], fay: ['skewY'], bord: ['outline'], xbord: ['outline'], ybord: ['outline'],
	shad: ['shadow'], xshad: ['shadowX'], yshad: ['shadowY'], blur: ['blur'], be: ['blur'],
	c: ['textColor'], '1c': ['textColor'], '2c': ['secondaryColor'], '3c': ['outlineColor'], '4c': ['shadowColor'],
	a: ['textColor'], '1a': ['textColor'], '2a': ['secondaryColor'], '3a': ['outlineColor'], '4a': ['shadowColor'],
	alpha: ['textColor', 'secondaryColor', 'outlineColor', 'shadowColor']
};

export const parseAssTransforms = ({
	raw, blocks = scanAssOverrideBlocks(raw), playResY, sourceStyle, sourceStyles,
	buildAssStyleState, getAssStyle, applyAssOverrideBlockToState
} = {}) => {
	const baseState = buildAssStyleState(sourceStyle, playResY);
	const resolveStyleState = name => {
		if (!(sourceStyles instanceof Map)) return null;
		const style = getAssStyle(sourceStyles, name);
		return style ? buildAssStyleState(style, playResY) : null;
	};
	let state = {...baseState};
	const operations = [];
	const compileTag = (tag, animated) => {
		const name = /^\\fn/i.test(tag.text) ? 'fn' : (/^\\r/i.test(tag.text) ? 'r' : tag.text.match(/^\\([1-4][ac]|[a-z]+)/i)?.[1]?.toLowerCase());
		if (!name || (animated && !SUPPORTED_ASS_TRANSFORM_TAGS.has(name))) return null;
		const reset = /^\\r/i.test(tag.text);
		if (!reset && !TAG_STATE_KEYS[name]) return null;
		const target = applyAssOverrideBlockToState('{'+tag.text+'}', state, playResY, baseState, resolveStyleState);
		const keys = reset ? Object.keys(target) : TAG_STATE_KEYS[name];
		const values = Object.fromEntries(keys.filter(key => target[key] !== undefined).map(key => [key, target[key]]));
		if (!animated) state = target;
		if (!reset && Object.keys(values).length === 0) return null;
		const colorChannel = /^(?:[1-4]?a|alpha)$/.test(name) ? 'alpha' : (/^[1-4]?c$/.test(name) ? 'rgb' : null);
		return {values, reset, colorChannel};
	};
	for (const block of blocks) {
		for (const tag of block.tags) {
			if (!tag.complete) continue;
			if (!tag.transform) {
				const update = compileTag(tag, false);
				if (update) operations.push({kind: 'static', updates: [update]});
				continue;
			}
			const timing = parseAssTransformPayload(tag.payload);
			const targets = scanAssTags(timing.tagSource);
			const updates = targets.filter(target => target.complete && !target.transform).map(target => compileTag(target, true)).filter(Boolean);
			const unsupportedTags = [...timing.tagSource.matchAll(/\\([a-z0-9]+)/ig)]
				.map(match => match[1].toLowerCase()).filter(name => !SUPPORTED_ASS_TRANSFORM_TAGS.has(name));
			operations.push({kind: 'transform', ...timing, tagSource: undefined, playResY, updates, unsupportedTags});
		}
	}
	if (!operations.some(operation => operation.kind === 'transform')) return [];
	operations[0].initialState = baseState;
	return operations;
};

const parseCssColor = (value) => {
	const match = String(value || '').trim().match(/^rgba?\(\s*([0-9]+)\s*,\s*([0-9]+)\s*,\s*([0-9]+)(?:\s*,\s*([0-9.]+))?\s*\)$/i);
	if (!match) return null;
	const red = Number(match[1]);
	const green = Number(match[2]);
	const blue = Number(match[3]);
	const alpha = match[4] !== undefined ? Number(match[4]) : 1;
	if (![red, green, blue, alpha].every(Number.isFinite)) return null;
	return {
		red: Math.max(0, Math.min(255, red)),
		green: Math.max(0, Math.min(255, green)),
		blue: Math.max(0, Math.min(255, blue)),
		alpha: Math.max(0, Math.min(1, alpha))
	};
};

const formatCssColor = ({red, green, blue, alpha}) => {
	const roundedRed = Math.round(red);
	const roundedGreen = Math.round(green);
	const roundedBlue = Math.round(blue);
	if (alpha < 1) {
		return `rgba(${roundedRed}, ${roundedGreen}, ${roundedBlue}, ${alpha.toFixed(3)})`;
	}
	return `rgb(${roundedRed}, ${roundedGreen}, ${roundedBlue})`;
};

const interpolateNumber = (fromValue, toValue, progress) => {
	const fromNumber = Number(fromValue);
	const toNumber = Number(toValue);
	if (!Number.isFinite(toNumber)) return Number.isFinite(fromNumber) ? fromNumber : null;
	const safeFrom = Number.isFinite(fromNumber) ? fromNumber : 0;
	return safeFrom + ((toNumber - safeFrom) * progress);
};

const interpolateCssColorValue = (fromValue, toValue, progress) => {
	const fromColor = parseCssColor(fromValue);
	const toColor = parseCssColor(toValue);
	if (!toColor) return progress >= 1 ? toValue : fromValue;
	const safeFrom = fromColor || toColor;
	return formatCssColor({
		red: interpolateNumber(safeFrom.red, toColor.red, progress),
		green: interpolateNumber(safeFrom.green, toColor.green, progress),
		blue: interpolateNumber(safeFrom.blue, toColor.blue, progress),
		alpha: interpolateNumber(safeFrom.alpha, toColor.alpha, progress)
	});
};

const interpolateScaledStateValue = (fromValue, toValue, progress, playResY) => {
	const toSize = Number(toValue?.size);
	if (!Number.isFinite(toSize)) return fromValue || null;
	const fromSize = Number.isFinite(Number(fromValue?.size)) ? Number(fromValue.size) : 0;
	return buildAssScaledValue(interpolateNumber(fromSize, toSize, progress), playResY);
};

const interpolateAssStyleState = (fromState = {}, targetState = {}, progress = 0, playResY = DEFAULT_ASS_PLAY_RES_Y) => {
	const nextState = {...fromState};
	if (Number.isFinite(Number(targetState.fontSizeValue))) {
		const fromFontSize = Number.isFinite(Number(fromState.fontSizeValue))
			? Number(fromState.fontSizeValue)
			: Number(targetState.fontSizeValue);
		const fontSize = buildAssSourceFontSize(
			interpolateNumber(fromFontSize, targetState.fontSizeValue, progress),
			playResY
		);
		if (fontSize) {
			nextState.fontSize = `${fontSize.fontSizeVh.toFixed(3)}vh`;
			nextState.fontSizeValue = fontSize.size;
		}
	}
	Object.entries(ASS_TRANSFORM_SCALAR_DEFAULTS).forEach(([key, fallback]) => {
		if (Number.isFinite(Number(targetState[key]))) {
			nextState[key] = interpolateNumber(fromState[key] ?? fallback, targetState[key], progress);
		}
	});
	ASS_TRANSFORM_SCALED_KEYS.forEach((key) => {
		if (targetState[key]) {
			nextState[key] = interpolateScaledStateValue(fromState[key], targetState[key], progress, playResY);
		}
	});
	ASS_TRANSFORM_COLOR_KEYS.forEach((key) => {
		if (targetState[key]) {
			nextState[key] = interpolateCssColorValue(fromState[key], targetState[key], progress);
		}
	});
	if (progress >= 1) {
		ASS_TRANSFORM_STEP_KEYS.forEach((key) => {
			if (targetState[key] !== undefined) nextState[key] = targetState[key];
		});
	}
	return nextState;
};

const applyCompiledUpdate = (state, update, progress, playResY, animated = true) => {
	const target = {...update.values};
	if (update.colorChannel) {
		for (const key of ASS_TRANSFORM_COLOR_KEYS) {
			const from = parseCssColor(state[key]);
			const to = parseCssColor(target[key]);
			if (!from || !to) continue;
			target[key] = formatCssColor(update.colorChannel === 'alpha' ? {...from, alpha: to.alpha} : {...to, alpha: from.alpha});
		}
	}
	const initial = update.reset ? {} : state;
	return animated ? interpolateAssStyleState(initial, target, progress, playResY) : {...initial, ...target};
};

export const getAssTransformProgress = (operation, elapsedMs, event) => {
	if (operation.kind !== 'transform') return 1;
	if (elapsedMs < operation.startMs) return null;
	const endMs = operation.endMs ?? (event.endTicks - event.startTicks) / JELLYFIN_TICKS_PER_SECOND * 1000;
	if (endMs <= operation.startMs) return 1;
	const progress = Math.min(1, (elapsedMs - operation.startMs) / (endMs - operation.startMs));
	return Math.pow(progress, operation.accel || 1);
};

export const applyAssTransformsAtTicks = (event, currentTicks, {getAssStyleObjectFromState} = {}) => {
	const operations = event?.transforms || [];
	if (!operations.length || typeof getAssStyleObjectFromState !== 'function') return null;
	const elapsedMs = (currentTicks - event.startTicks) / JELLYFIN_TICKS_PER_SECOND * 1000;
	let state = {...operations[0].initialState};
	for (const operation of operations) {
		const progress = getAssTransformProgress(operation, elapsedMs, event);
		if (progress === null) continue;
		for (const update of operation.updates) {
			state = applyCompiledUpdate(state, update, progress, operation.playResY, operation.kind === 'transform');
		}
	}
	return getAssStyleObjectFromState(state);
};
