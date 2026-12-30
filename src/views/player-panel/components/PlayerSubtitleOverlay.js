import SubtitleRunLine from './SubtitleRunLine';
import useSubtitleCueFit from '../hooks/useSubtitleCueFit';
import useSubtitleAnimation from '../hooks/useSubtitleAnimation';
import SubtitleDrawingBatch from './SubtitleDrawingBatch';
import {memo, useMemo, useRef} from 'react';
import css from '../../PlayerPanel.module.less';
import {
	getSubtitleClipLayerStyle,
	getSubtitleAbsolutePositionStyle,
	getSubtitleCueTextStyle,
	getSubtitleDrawingSvgStyle,
	getSubtitleCueTransformLayerStyle,
	getSubtitleOverlayAttributes,
	getSubtitleOverlayStyle,
	getSubtitleTextStyle,
	groupSubtitleCuesByPlacement,
	groupSubtitleCuesByLayer,
	isAbsoluteSubtitleCue,
	isDrawingSubtitleCue,
	partitionSubtitleCues,
	SUBTITLE_ALIGN_KEYS,
	SUBTITLE_REGION_KEYS
} from '../utils/subtitleOverlaySettings';
import {
	formatAssPlane,
	getAssCoordinatePlane,
	getSubtitleVideoMetrics,
	getSubtitleVideoStageGeometry
} from '../utils/subtitleRendererAssStage';

const getCueKey = (cue, cueIndex) => cue.cueId ?? 'fallback-' + cueIndex;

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

const SubtitleDrawing = memo(function SubtitleDrawing({drawing, width, height}) {
	return (
		<svg
			className={css.subtitleDrawingSvg}
			focusable="false"
			viewBox={drawing.viewBox.value}
			style={{width, height}}
		>
			<g>
				{drawing.paths.map((path, pathIndex) => (
					<path
						d={path.d}
						fill={path.fill || 'currentColor'}
						fillRule="evenodd"
						key={pathIndex}
						stroke={path.stroke || 'none'}
						strokeLinecap="round"
						strokeLinejoin="round"
						strokeWidth={Number(path.strokeWidth) || 0}
						transform={getDrawingPathTransform(path)}
					/>
				))}
			</g>
		</svg>
	);
});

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
			{drawing ? <SubtitleDrawing drawing={drawing} {...getSubtitleDrawingSvgStyle(cue, stageGeometry)} /> : null}
			{runLines ? (
				runLines.map((runs, lineIndex) => (
					<SubtitleRunLine key={lineIndex}
						runs={runs} stageGeometry={stageGeometry} scriptGeometry={cue.scriptGeometry}
						sourceFontSize={cue.sourceFontSize} sourceMargins={cue.sourceMargins}
						absolutePosition={cue.absolutePosition} clip={cue.clip} drawing={cue.drawing} />
				))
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
) => {
	// Authored drawings never participate in text fitting or controls avoidance.
	if (isDrawingSubtitleCue(cue) && !cue.lines?.length && !cue.runLines?.length) {
		return (
			<div
				className={className}
				key={getCueKey(cue, cueIndex)}
				style={getSubtitleCueTextStyle(textStyle, cue, stageGeometry)}
				data-ass-fit-scale={diagnosticsEnabled ? '1.000' : undefined}
				data-ass-fit-reason={diagnosticsEnabled ? (cue.clip ? 'authored-clip' : 'authored-drawing') : undefined}
				data-ass-plane={diagnosticsEnabled ? formatAssPlane(getAssCoordinatePlane(cue, stageGeometry)) : undefined}
			>
				<SubtitleDrawing drawing={cue.drawing} {...getSubtitleDrawingSvgStyle(cue, stageGeometry)} />
			</div>
		);
	}
	return (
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
};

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
	const animatedOrigin = cue.origin && cue.transforms?.length;
	return animatedOrigin || transformLayerStyle.transform ? (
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

const renderSubtitleCueGroup = (cues, textStyle, stageGeometry, stageRef, diagnosticsEnabled, controlsOptions, drawingDocument, frame, report) => {
	const {clippedCues, absoluteCues, regionCues} = cues;
	if (!clippedCues.length && !absoluteCues.length && !regionCues.length && !drawingDocument) return null;
	const cuesByPlacement = groupSubtitleCuesByPlacement(regionCues);
	const cueArgs = [textStyle, stageGeometry, stageRef, diagnosticsEnabled, controlsOptions];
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
			{drawingDocument ? (
				<SubtitleDrawingBatch key={drawingDocument.key} events={drawingDocument.events}
					report={report}
					video={drawingDocument.video} cues={absoluteCues} stage={stageGeometry} frame={frame}
					renderPositioned={renderAbsoluteCue} cueArgs={cueArgs} />
			) : absoluteCues.map((cue, index) => renderAbsoluteCue(cue, index, ...cueArgs))}
			{SUBTITLE_REGION_KEYS.map((region) => (
				SUBTITLE_ALIGN_KEYS.some((align) => cuesByPlacement[region][align].length > 0) ? (
					<div className={css.subtitleRegion} data-region={region} data-layout={regionCues[0]?.layoutMode} key={region}>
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

const renderSubtitleCues = (cues, drawingDocument, frame, report, ...args) => (
	<>
		{renderSubtitleCueGroup(cues.managed, ...args)}
		{renderSubtitleCueGroup(cues.authored, ...args, drawingDocument, frame, report)}
	</>
);

const PlayerSubtitleOverlay = ({
	controlsRef,
	controlsVisible = false,
	cues: suppliedCues = [],
	activeSubtitle,
	animation,
	seekOffsetRef,
	drawingDocument = null,
	diagnosticsEnabled = false,
	appendPlaybackDiagnostic,
	mediaSource = null,
	settings = {},
	videoElement = null,
	visible = true
}) => {
	const stageRef = useRef(null);
	const styledStageRef = useRef(null);
	const frame = useSubtitleAnimation(visible ? activeSubtitle : null, visible ? animation : null,
		videoElement, seekOffsetRef, drawingDocument?.key);
	const cues = frame?.cues ?? suppliedCues;
	const active = visible && Array.isArray(cues) && (cues.length > 0 || Boolean(drawingDocument));
	const {viewportWidth, viewportHeight, videoWidth, videoHeight} = active
		? getSubtitleVideoMetrics({videoElement, mediaSource}) : {};
	const stageGeometry = useMemo(() => getSubtitleVideoStageGeometry({
		viewportWidth, viewportHeight, videoWidth, videoHeight
	}), [viewportWidth, viewportHeight, videoWidth, videoHeight]);
	const groups = useMemo(() => active ? partitionSubtitleCues(cues) : null, [active, cues]);
	if (!groups) return null;
	const overlayAttributes = getSubtitleOverlayAttributes(settings, controlsVisible);
	const overlayStyle = getSubtitleOverlayStyle(settings);
	const controlsOptions = {
		controlsRef, controlsVisible,
		controlsOffsetKey: `${overlayStyle['--bf-player-subtitle-offset-x']}|${overlayStyle['--bf-player-subtitle-offset-y']}|${settings.subtitleOverlayOffsetStyled === true}`
	};
	const textStyle = getSubtitleTextStyle(settings);
	const {plain, styled, hasStyled} = groups;
	return (
		<div
			className={css.subtitleOverlay}
			{...overlayAttributes}
			style={overlayStyle}
			aria-hidden
		>
			<div className={css.subtitleStage} data-subtitle-stage="video" ref={stageRef} style={stageGeometry.style}>
				{renderSubtitleCues(plain, null, null, null, textStyle, stageGeometry, stageRef, diagnosticsEnabled, controlsOptions)}
				{hasStyled || drawingDocument ? (
					<div className={css.subtitleStyledLayer} data-subtitle-stage="styled" ref={styledStageRef} data-offset-styled={settings.subtitleOverlayOffsetStyled === true ? 'true' : 'false'}>
						{renderSubtitleCues(styled, drawingDocument, frame?.drawing, diagnosticsEnabled ? appendPlaybackDiagnostic : null,
							textStyle, stageGeometry, styledStageRef, diagnosticsEnabled, controlsOptions)}
					</div>
				) : null}
			</div>
		</div>
	);
};

export default PlayerSubtitleOverlay;
