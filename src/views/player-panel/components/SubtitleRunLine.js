import {memo, useId, useLayoutEffect, useMemo, useState} from 'react';
import {getSubtitleCueRunEffects, getSubtitleCueRunStyle, getSubtitleRunMetrics} from '../utils/subtitleOverlaySettings';
import css from '../../PlayerPanel.module.less';

const prepareLine = (runs, metrics) => {
	const share = runs.length >= 12 && !runs.some(run => run.karaoke);
	const styles = new Map();
	const prepared = runs.map(run => {
		const key = share ? JSON.stringify(run.style) : null;
		let entry = share && styles.get(key);
		if (!entry) {
			const effects = getSubtitleCueRunEffects(run);
			const content = getSubtitleCueRunStyle(run, metrics);
			entry = {
				index: styles.size, effects, content,
				outline: {...content, background: 'transparent',
					color: effects.outline ? 'var(--bf-player-subtitle-current-border-color)' : 'transparent'}
			};
			if (share) styles.set(key, entry);
		}
		return {text: run.text, entry};
	});
	const hasEffects = prepared.some(({entry: {effects}}) => effects.outline || effects.shadow);
	const rules = share && styles.size <= runs.length / 2 ? Array.from(styles.values()) : null;
	return {prepared, hasEffects, rules};
};

const addRule = (sheet, name, style) => {
	// Only generated selectors enter the CSS parser. Never interpolate subtitle values.
	const index = sheet.insertRule(`[data-ass-layer] .${name} {}`, sheet.cssRules.length);
	const declaration = sheet.cssRules[index].style;
	for (const [key, value] of Object.entries(style)) {
		if (value == null) continue;
		const property = key.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
		declaration.setProperty(property, String(value));
	}
};

const RunLayers = memo(function RunLayers({runs, stageHeight, playResY, layoutScaleY}) {
	const {prepared, hasEffects, rules} = useMemo(() => prepareLine(runs, {
		stageHeight, playResY, layoutScaleY
	}), [runs, stageHeight, playResY, layoutScaleY]);
	const prefix = 'bfLyric' + useId().replace(/:/g, '') + '-';
	const [inline, setInline] = useState(false);
	const shared = rules && !inline;
	useLayoutEffect(() => {
		if (!shared) return;
		const node = document.createElement('style');
		try {
			document.head.appendChild(node);
			for (const entry of rules) {
				addRule(node.sheet, prefix + entry.index, entry.content);
				if (hasEffects) addRule(node.sheet, prefix + entry.index + 'e', entry.outline);
			}
		} catch {
			node.remove();
			setInline(true);
		}
		return () => node.remove();
	}, [shared, rules, prefix, hasEffects]);

	const layer = effectsLayer => (
		<div aria-hidden={effectsLayer || undefined}
			className={`${css.subtitleRunLineLayer} ${effectsLayer ? css.subtitleRunEffects : css.subtitleRunContent}`}
			data-ass-layer={effectsLayer ? 'effects' : 'content'}
		>
			{prepared.map(({entry, text}, index) => {
				const name = shared ? ' ' + prefix + entry.index + (effectsLayer ? 'e' : '') : '';
				return (
					<span key={index}
						className={css.subtitleRun + (effectsLayer ? ' ' + css.subtitleRunEffect : '') + name}
						data-ass-effects={entry.effects.authored ? 'true' : undefined}
						data-ass-outline={entry.effects.outline ? 'true' : undefined}
						data-ass-shadow={entry.effects.shadow ? 'true' : undefined}
						style={shared ? undefined : effectsLayer ? entry.outline : entry.content}
					>{text}</span>
				);
			})}
		</div>
	);
	return <div className={css.subtitleRunLine}>{hasEffects ? layer(true) : null}{layer(false)}</div>;
});

// Position and fade updates belong to the parent, not the line's stylesheet.
export default function SubtitleRunLine ({runs, stageGeometry, ...cue}) {
	return <RunLayers runs={runs} {...getSubtitleRunMetrics(stageGeometry, cue)} />;
}
