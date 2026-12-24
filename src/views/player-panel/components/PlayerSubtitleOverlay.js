import useSubtitleCueFit from '../hooks/useSubtitleCueFit';
import {useRef} from 'react';
import css from '../../PlayerPanel.module.less';
import {
	getSubtitleClipLayerStyle,
	getSubtitleAbsolutePositionStyle,
	getSubtitleCueTextStyle,
	getSubtitleCueRunEffects,
	getSubtitleCueRunStyle,
	getSubtitleDrawingSvgStyle,
	getSubtitleCueTransformLayerStyle,
	getSubtitleOverlayAttributes,
	getSubtitleOverlayStyle,
	getSubtitleTextStyle,
	groupSubtitleCuesByPlacement,
	groupSubtitleCuesByLayer,
	isAbsoluteSubtitleCue,
	isClippedSubtitleCue,
	isDrawingSubtitleCue,
	isStyledSubtitleCue,
	SUBTITLE_ALIGN_KEYS,
	SUBTITLE_REGION_KEYS
} from '../utils/subtitleOverlaySettings';
import {
	getSubtitleVideoMetrics,
	getSubtitleVideoStageGeometry
} from '../utils/subtitleRendererAssStage';

const getCueKey = (cue, cueIndex) => ([
	cue.placement || 'bottom',
	cue.horizontalAlign || 'center',
	Number.isFinite(cue.absolutePosition?.xPercent) ? cue.absolutePosition.xPercent.toFixed(2) : 'x',
	Number.isFinite(cue.absolutePosition?.yPercent) ? cue.absolutePosition.yPercent.toFixed(2) : 'y',
	Number.isFinite(cue.startTicks) ? cue.startTicks : 'start',
	Number.isFinite(cue.endTicks) ? cue.endTicks : 'end',
	cueIndex
].join('-'));

const getDrawingPathTransform = (path = {}) => {
	const baselineOffset = Number(path.baselineOffset);
	return Number.isFinite(baselineOffset) && baselineOffset !== 0
		? `translate(0 ${baselineOffset.toFixed(3)})`
		: undefined;
};

const getCueTextSignature = (cue = {}) => {
	if (Array.isArray(cue.runLines)) {
		return cue.runLines.map((runs) => runs.map((run) => run.text).join('')).join('\n');
	}
	return Array.isArray(cue.lines) ? cue.lines.join('\n') : String(cue.text || '');
};

const renderSubtitleRun = ({
	cue,
	cueKey,
	effectsLayer,
	lineIndex,
	run,
	runIndex,
	stageGeometry
}) => {
	const effects = getSubtitleCueRunEffects(run);
	const runStyle = getSubtitleCueRunStyle(run, stageGeometry, cue);
	const style = effectsLayer ? {
		...runStyle,
		background: 'transparent',
		color: effects.outline
			? 'var(--bf-player-subtitle-current-border-color)'
			: 'transparent'
	} : runStyle;
	return (
		<span
			className={`${css.subtitleRun}${effectsLayer ? ` ${css.subtitleRunEffect}` : ''}`}
			data-ass-effects={effects.authored ? 'true' : undefined}
			data-ass-outline={effects.outline ? 'true' : undefined}
			data-ass-shadow={effects.shadow ? 'true' : undefined}
			key={`${cueKey}-${effectsLayer ? 'effects' : 'content'}-${lineIndex}-${runIndex}`}
			style={style}
		>
			{run.text}
		</span>
	);
};

const renderSubtitleRunLine = ({cue, cueKey, lineIndex, runs, stageGeometry}) => {
	const hasEffects = runs.some((run) => {
		const effects = getSubtitleCueRunEffects(run);
		return effects.outline || effects.shadow;
	});
	return (
		<div className={css.subtitleRunLine} key={`${cueKey}-${lineIndex}`}>
			{hasEffects ? (
				<div
					aria-hidden
					className={`${css.subtitleRunLineLayer} ${css.subtitleRunEffects}`}
					data-ass-layer="effects"
				>
					{runs.map((run, runIndex) => renderSubtitleRun({
						cue,
						cueKey,
						effectsLayer: true,
						lineIndex,
						run,
						runIndex,
						stageGeometry
					}))}
				</div>
			) : null}
			<div
				className={`${css.subtitleRunLineLayer} ${css.subtitleRunContent}`}
				data-ass-layer="content"
			>
				{runs.map((run, runIndex) => renderSubtitleRun({
					cue,
					cueKey,
					effectsLayer: false,
					lineIndex,
					run,
					runIndex,
					stageGeometry
				}))}
			</div>
		</div>
	);
};

const SubtitleCue = ({
	controlsOptions,
	className,
	cue,
	cueIndex,
	diagnosticsEnabled,
	stageGeometry,
	stageRef,
	textStyle
}) => {
	const cueKey = getCueKey(cue, cueIndex);
	const cueTextStyle = getSubtitleCueTextStyle(textStyle, cue, stageGeometry);
	const runLines = Array.isArray(cue.runLines) ? cue.runLines : null;
	const drawing = isDrawingSubtitleCue(cue) ? cue.drawing : null;
	const textRef = useRef(null);
	useSubtitleCueFit({cue, cueTextStyle, diagnosticsEnabled, stageGeometry, stageRef, textRef, signature: getCueTextSignature(cue), ...controlsOptions});

	return (
		<div
			className={className}
			key={cueKey}
			ref={textRef}
			style={cueTextStyle}
		>
			{drawing ? (
				<svg
					className={css.subtitleDrawingSvg}
					focusable="false"
					viewBox={drawing.viewBox.value}
					style={getSubtitleDrawingSvgStyle(cue, stageGeometry)}
				>
					<g>
						{drawing.paths.map((path, pathIndex) => (
							<path
								d={path.d}
								fill={path.fill || 'currentColor'}
								fillRule="evenodd"
								key={`${cueKey}-drawing-${pathIndex}`}
								stroke={path.stroke || 'none'}
								strokeLinecap="round"
								strokeLinejoin="round"
								strokeWidth={Number(path.strokeWidth) || 0}
								transform={getDrawingPathTransform(path)}
							/>
						))}
					</g>
				</svg>
			) : null}
			{runLines ? (
				runLines.map((runs, lineIndex) => renderSubtitleRunLine({
					cue,
					cueKey,
					lineIndex,
					runs,
					stageGeometry
				}))
			) : (
				(cue.lines || []).map((line, lineIndex) => (
					<div
						key={`${cueKey}-${lineIndex}`}
						// eslint-disable-next-line react/no-danger
						dangerouslySetInnerHTML={{__html: line}}
					/>
				))
			)}
		</div>
	);
};

const renderCue = (
	cue,
	cueIndex,
	textStyle,
	stageGeometry,
	stageRef,
	diagnosticsEnabled,
	controlsOptions,
	className = css.subtitleText
) => (
	<SubtitleCue
		className={className}
		controlsOptions={controlsOptions}
		cue={cue}
		cueIndex={cueIndex}
		diagnosticsEnabled={diagnosticsEnabled}
		key={getCueKey(cue, cueIndex)}
		stageGeometry={stageGeometry}
		stageRef={stageRef}
		textStyle={textStyle}
	/>
);

const renderAbsoluteCue = (cue, cueIndex, textStyle, stageGeometry, stageRef, diagnosticsEnabled, controlsOptions) => {
	const cueKey = getCueKey(cue, cueIndex);
	const align = SUBTITLE_ALIGN_KEYS.includes(cue.horizontalAlign) ? cue.horizontalAlign : 'center';
	const region = SUBTITLE_REGION_KEYS.includes(cue.placement) ? cue.placement : 'middle';
	const absoluteCue = (
		<div
			className={css.subtitleAbsoluteCue}
			data-align={align}
			data-region={region}
			key={cueKey}
			style={getSubtitleAbsolutePositionStyle(cue, stageGeometry)}
		>
			{renderCue(cue, cueIndex, textStyle, stageGeometry, stageRef, diagnosticsEnabled, controlsOptions)}
		</div>
	);
	const transformLayerStyle = getSubtitleCueTransformLayerStyle(cue, stageGeometry);
	return Object.keys(transformLayerStyle).length > 0 ? (
		<div
			className={css.subtitleTransformLayer}
			key={`${cueKey}-transform`}
			style={transformLayerStyle}
		>
			{absoluteCue}
		</div>
	) : absoluteCue;
};

const renderRegionCue = (cue, cueIndex, textStyle, stageGeometry, stageRef, diagnosticsEnabled, controlsOptions) => {
	const cueKey = getCueKey(cue, cueIndex);
	const align = SUBTITLE_ALIGN_KEYS.includes(cue.horizontalAlign) ? cue.horizontalAlign : 'center';
	const region = SUBTITLE_REGION_KEYS.includes(cue.placement) ? cue.placement : 'bottom';
	return (
		<div className={css.subtitleRegion} data-region={region} data-layout={cue.layoutMode} key={`${cueKey}-region`}>
			<div className={css.subtitleAlignGroup} data-align={align}>
				{renderCue(cue, cueIndex, textStyle, stageGeometry, stageRef, diagnosticsEnabled, controlsOptions)}
			</div>
		</div>
	);
};

const renderClippedCue = (cue, cueIndex, textStyle, stageGeometry, stageRef, diagnosticsEnabled, controlsOptions) => {
	const cueKey = getCueKey(cue, cueIndex);
	return (
		<div
			className={css.subtitleClipLayer}
			key={`${cueKey}-clip`}
			style={getSubtitleClipLayerStyle(cue, stageGeometry)}
		>
			{isAbsoluteSubtitleCue(cue)
				? renderAbsoluteCue(cue, cueIndex, textStyle, stageGeometry, stageRef, diagnosticsEnabled, controlsOptions)
				: renderRegionCue(cue, cueIndex, textStyle, stageGeometry, stageRef, diagnosticsEnabled, controlsOptions)}
		</div>
	);
};

const renderSubtitleCueGroup = (cues, textStyle, stageGeometry, stageRef, diagnosticsEnabled, controlsOptions) => {
	const clippedCues = cues.filter(isClippedSubtitleCue);
	const absoluteCues = cues.filter((cue) => isAbsoluteSubtitleCue(cue) && !isClippedSubtitleCue(cue));
	const cuesByPlacement = groupSubtitleCuesByPlacement(cues);
	return (
		<>
			{clippedCues.map((cue, cueIndex) => renderClippedCue(
				cue,
				cueIndex,
				textStyle,
				stageGeometry,
				stageRef,
				diagnosticsEnabled,
				controlsOptions
			))}
			{absoluteCues.map((cue, cueIndex) => renderAbsoluteCue(
				cue,
				cueIndex,
				textStyle,
				stageGeometry,
				stageRef,
				diagnosticsEnabled,
				controlsOptions
			))}
			{SUBTITLE_REGION_KEYS.map((region) => (
				SUBTITLE_ALIGN_KEYS.some((align) => cuesByPlacement[region][align].length > 0) ? (
					<div className={css.subtitleRegion} data-region={region} data-layout={cues[0]?.layoutMode} key={region}>
						{SUBTITLE_ALIGN_KEYS.map((align) => (
							cuesByPlacement[region][align].length > 0 ? (
								<div className={css.subtitleAlignGroup} data-align={align} key={`${region}-${align}`}>
									{groupSubtitleCuesByLayer(cuesByPlacement[region][align]).map((layerGroup) => (
										<div
											className={css.subtitleCollisionLayer}
											data-subtitle-collision-layer="true"
											key={`${region}-${align}-layer-${layerGroup.layer}`}
											style={{zIndex: layerGroup.layer}}
										>
											{layerGroup.cues.map((cue, cueIndex) => (
												renderCue(
													cue,
													cueIndex,
													textStyle,
													stageGeometry,
													stageRef,
													diagnosticsEnabled,
													controlsOptions
												)
											))}
										</div>
									))}
								</div>
							) : null
						))}
					</div>
				) : null
			))}
		</>
	);
};

const renderSubtitleCues = (cues, ...args) => (
	<>
		{renderSubtitleCueGroup(cues.filter((cue) => cue.layoutMode !== 'ass'), ...args)}
		{renderSubtitleCueGroup(cues.filter((cue) => cue.layoutMode === 'ass'), ...args)}
	</>
);

const PlayerSubtitleOverlay = ({
	controlsRef,
	controlsVisible = false,
	cues = [],
	diagnosticsEnabled = false,
	mediaSource = null,
	settings = {},
	videoElement = null,
	visible = true
}) => {
	const stageRef = useRef(null);
	const styledStageRef = useRef(null);
	if (!visible || !Array.isArray(cues) || cues.length === 0) return null;
	const overlayAttributes = getSubtitleOverlayAttributes(settings, controlsVisible);
	const overlayStyle = getSubtitleOverlayStyle(settings);
	const controlsOptions = {
		controlsRef, controlsVisible,
		controlsOffsetKey: `${overlayStyle['--bf-player-subtitle-offset-x']}|${overlayStyle['--bf-player-subtitle-offset-y']}|${settings.subtitleOverlayOffsetStyled === true}`
	};
	const textStyle = getSubtitleTextStyle(settings);
	const stageGeometry = getSubtitleVideoStageGeometry(
		getSubtitleVideoMetrics({videoElement, mediaSource})
	);
	const styledCues = cues.filter(isStyledSubtitleCue);
	const plainCues = cues.filter((cue) => !isStyledSubtitleCue(cue));
	return (
		<div
			className={css.subtitleOverlay}
			{...overlayAttributes}
			style={overlayStyle}
			aria-hidden
		>
			<div className={css.subtitleStage} data-subtitle-stage="video" ref={stageRef} style={stageGeometry.style}>
				{renderSubtitleCues(plainCues, textStyle, stageGeometry, stageRef, diagnosticsEnabled, controlsOptions)}
				{styledCues.length > 0 ? (
					<div className={css.subtitleStyledLayer} data-subtitle-stage="styled" ref={styledStageRef} data-offset-styled={settings.subtitleOverlayOffsetStyled === true ? 'true' : 'false'}>
						{renderSubtitleCues(styledCues, textStyle, stageGeometry, styledStageRef, diagnosticsEnabled, controlsOptions)}
					</div>
				) : null}
			</div>
		</div>
	);
};

export default PlayerSubtitleOverlay;
