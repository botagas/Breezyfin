const ALLOWED_SUBTITLE_TAGS = new Set(['BR', 'B', 'STRONG', 'I', 'EM', 'U', 'FONT', 'SPAN']);
const BLOCKED_SUBTITLE_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED']);
const SAFE_SUBTITLE_COLOR_NAMES = new Set([
	'black',
	'blue',
	'cyan',
	'gray',
	'green',
	'grey',
	'magenta',
	'orange',
	'red',
	'white',
	'yellow'
]);
export const escapeSubtitleHtml = (value) => String(value || '')
	.replace(/&/g, '&amp;')
	.replace(/</g, '&lt;')
	.replace(/>/g, '&gt;')
	.replace(/"/g, '&quot;')
	.replace(/'/g, '&#39;');

const decodeEscapedSubtitleFormattingTags = (value) => String(value || '')
	.replace(/&lt;(\/?)(b|strong|i|em|u)&gt;/gi, '<$1$2>')
	.replace(/&lt;br\s*\/?&gt;/gi, '<br>')
	.replace(/&lt;(font|span)\s+([^&]*)&gt;/gi, '<$1 $2>')
	.replace(/&lt;\/(font|span)&gt;/gi, '</$1>');

const unwrapNode = (node) => {
	const parent = node.parentNode;
	if (!parent) return;
	while (node.firstChild) {
		parent.insertBefore(node.firstChild, node);
	}
	parent.removeChild(node);
};

const normalizeSubtitleCssColor = (value) => {
	const color = String(value || '').trim();
	if (!color) return '';
	if (/^#[0-9a-f]{3}(?:[0-9a-f]{1})?$/i.test(color)) return color;
	if (/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(color)) return color;
	const rgbMatch = color.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/i);
	if (rgbMatch) {
		const [, red, green, blue, alpha] = rgbMatch;
		const parts = [red, green, blue].map((part) => Number(part));
		if (parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
			return alpha !== undefined
				? `rgba(${parts[0]}, ${parts[1]}, ${parts[2]}, ${Number(alpha)})`
				: `rgb(${parts[0]}, ${parts[1]}, ${parts[2]})`;
		}
	}
	const named = color.toLowerCase();
	return SAFE_SUBTITLE_COLOR_NAMES.has(named) ? named : '';
};

const getSafeSubtitleColorFromStyle = (value) => {
	const match = String(value || '').match(/(?:^|;)\s*color\s*:\s*([^;]+)/i);
	return normalizeSubtitleCssColor(match?.[1]);
};

const applySafeSubtitleAttributes = (node) => {
	let safeColor = '';
	if (node.tagName === 'FONT') {
		safeColor = normalizeSubtitleCssColor(node.getAttribute('color'));
	}
	if (node.tagName === 'SPAN') {
		safeColor = getSafeSubtitleColorFromStyle(node.getAttribute('style'));
	}
	Array.from(node.attributes || []).forEach((attribute) => {
		node.removeAttribute(attribute.name);
	});
	if (safeColor) {
		node.setAttribute('style', `color: ${safeColor}`);
	}
	return Boolean(safeColor);
};

const sanitizeNode = (node) => {
	const nodeTypes = window.Node;
	Array.from(node.childNodes || []).forEach((child) => {
		if (child.nodeType === nodeTypes.COMMENT_NODE) {
			child.remove();
			return;
		}
		if (child.nodeType !== nodeTypes.ELEMENT_NODE) return;
		if (BLOCKED_SUBTITLE_TAGS.has(child.tagName)) {
			child.remove();
			return;
		}
		if (!ALLOWED_SUBTITLE_TAGS.has(child.tagName)) {
			sanitizeNode(child);
			unwrapNode(child);
			return;
		}
		const hasSafeFormattingAttribute = applySafeSubtitleAttributes(child);
		sanitizeNode(child);
		if ((child.tagName === 'FONT' || child.tagName === 'SPAN') && !hasSafeFormattingAttribute) {
			unwrapNode(child);
		}
	});
};

export const sanitizeSubtitleHtml = (value) => {
	const raw = String(value || '');
	if (!raw) return '';
	if (typeof document === 'undefined' || typeof window === 'undefined' || typeof window.Node === 'undefined') {
		return escapeSubtitleHtml(raw).replace(/\n/g, '<br />');
	}
	const template = document.createElement('template');
	template.innerHTML = decodeEscapedSubtitleFormattingTags(raw).replace(/\n/g, '<br />');
	sanitizeNode(template.content);
	return template.innerHTML;
};

export const buildSubtitleMarkupRuns = (runLines = []) => {
	if (typeof document === 'undefined') return runLines;
	const runs = runLines.flat();
	// Text markers preserve ASS run identity while the DOM resolves nested caption markup.
	const marker = (index) => `\uE000${index}\uE001`;
	let runIndex = 0;
	const html = runLines.map((line) => line.map((run) => (
		marker(runIndex++) + String(run.text).replace(/[\uE000\uE001]/g, '')
	)).join('')).join('<br>');
	const template = document.createElement('template');
	template.innerHTML = sanitizeSubtitleHtml(html);
	const lines = [[]];
	let currentRun = runs[0] || {};
	const append = (text, htmlStyle) => {
		text.split('\n').forEach((part, partIndex) => {
			if (partIndex) lines.push([]);
			if (part) lines[lines.length - 1].push({...currentRun, text: part, style: {...currentRun.style, ...htmlStyle}});
		});
	};
	const visit = (node, inherited = {}) => {
		if (node.nodeType === 3) {
			const parts = node.textContent.split(/(\uE000\d+\uE001)/);
			parts.forEach((part) => {
				const match = part.match(/^\uE000(\d+)\uE001$/);
				if (match) currentRun = runs[Number(match[1])] || {};
				else append(part, inherited);
			});
			return;
		}
		if (node.nodeName === 'BR') {
			lines.push([]);
			return;
		}
		const style = {...inherited};
		if (['I', 'EM'].includes(node.nodeName)) style.fontStyle = 'italic';
		if (['B', 'STRONG'].includes(node.nodeName)) style.fontWeight = 700;
		if (node.nodeName === 'U') style.textDecoration = 'underline';
		if (node.style?.color) style.color = node.style.color;
		Array.from(node.childNodes).forEach((child) => visit(child, style));
	};
	visit(template.content);
	return lines;
};
