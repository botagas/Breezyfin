const KNOWN_TAG = /^\\(?:fn|r|(?:alpha|iclip|clip|move|fade|fad|pos|org|fscx|fscy|frz|frx|fry|fr|fsp|fs|fax|fay|bord|xbord|ybord|xshad|yshad|shad|blur|pbo|an|be|kf|ko|kt|[1-4]?[ac]|[biusqpkt])(?=[^a-z]|$))/i;

export const scanAssTags = (value) => {
	const raw = String(value || '');
	const tags = [];
	let cursor = 0;
	while (cursor < raw.length) {
		if (raw[cursor] !== '\\') {cursor += 1; continue;}
		const start = cursor++;
		while (cursor < raw.length && raw[cursor] !== '\\' && raw[cursor] !== '(') cursor += 1;
		let complete = true;
		if (raw[cursor] === '(') {
			let depth = 1;
			cursor += 1;
			while (cursor < raw.length && depth > 0) {
				if (raw[cursor] === '(') depth += 1;
				if (raw[cursor] === ')') depth -= 1;
				cursor += 1;
			}
			complete = depth === 0;
		}
		const text = raw.slice(start, cursor);
		if (!KNOWN_TAG.test(text)) continue;
		const transform = /^\\t\s*\(/i.test(text);
		tags.push({text, transform, complete, start, end: cursor,
			...(transform && complete ? {payload: text.slice(text.indexOf('(') + 1, -1)} : {})});
	}
	return tags;
};

export const scanAssOverrideBlocks = (value, {assDocument = false} = {}) => {
	const raw = String(value || '');
	const blocks = [];
	let start = -1;
	for (let index = 0; index < raw.length; index += 1) {
		if (raw[index] === '{') start = index;
		if (raw[index] !== '}' || start < 0) continue;
		const tags = scanAssTags(raw.slice(start + 1, index));
		if (assDocument || tags.length > 0) {
			blocks.push({index: start, end: index + 1, tags,
				staticBlock: `{${tags.filter(tag => !tag.transform && tag.complete).map(tag => tag.text).join('')}}`});
		}
		start = -1;
	}
	return blocks;
};

export const splitAssTransformArguments = (value) => {
	const parts = [];
	let depth = 0;
	let start = 0;
	for (let index = 0; index < value.length; index += 1) {
		if (value[index] === '(') depth += 1;
		if (value[index] === ')') depth -= 1;
		if (value[index] === ',' && depth === 0) {
			parts.push(value.slice(start, index)); start = index + 1;
		}
	}
	parts.push(value.slice(start));
	return parts;
};
