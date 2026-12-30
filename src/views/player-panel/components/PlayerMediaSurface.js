import {useCallback, useEffect, useMemo, useState} from 'react';
import {applyImageFormatFallbackFromEvent} from '../../../utils/imageFormat';
import {useTransitionPreview} from '../hooks/useTransitionPreview';
import PlayerLoadingOverlay from './PlayerLoadingOverlay';
import PlayerSeekFeedback from './PlayerSeekFeedback';
import PlayerSubtitleOverlay from './PlayerSubtitleOverlay';
import {getSubtitleOffsetStyle} from '../utils/subtitleOverlaySettings';

import css from '../../PlayerPanel.module.less';

const TransitionPreview = ({url, crop, fallback}) => {
	const [status, setStatus] = useState('pending');
	const handleError = useCallback(() => setStatus('failed'), []);
	const handleLoad = useCallback(() => setStatus('ready'), []);
	if (status === 'failed') return crop ? fallback : null;
	return (
		<div hidden={!crop} className={css.transitionPreview} data-ready={status === 'ready'}>
			<img alt="" src={url} style={crop} onLoad={handleLoad} onError={handleError} />
		</div>
	);
};

const PlayerMediaSurface = ({
	item,
	videoRef,
	onLoadedData,
	onLoadedMetadata,
	onCanPlay,
	onTimeUpdate,
	onEnded,
	onError,
	onPlaying,
	onPause,
	onClick,
	error,
	loading,
	loadingStatusMessage,
	getTileUrl,
	getPreviewItem,
	previewScope,
	previewSeconds,
	backdropUrls = [],
	showBackdrop,
	seekFeedback,
	externalSubtitleLayerRef,
	controlsRef,
	showControls,
	activeSubtitle,
	subtitleAnimation,
	seekOffsetRef,
	drawingDocument,
	mediaSourceData,
	playbackSettings,
	diagnosticsEnabled = false,
	appendPlaybackDiagnostic
}) => {
	const [backdropIndex, setBackdropIndex] = useState(0);
	const backdropKey = useMemo(() => backdropUrls.join('|'), [backdropUrls]);
	useEffect(() => {
		setBackdropIndex(0);
	}, [backdropKey, item?.Id]);
    const offsetStyledSubtitles = playbackSettings?.subtitleOverlayOffsetStyled === true;
    const styledSubtitleOffsetStyle = offsetStyledSubtitles ? getSubtitleOffsetStyle(playbackSettings) : undefined;
	const backdropUrl = backdropUrls[backdropIndex] || '';
	const hasBackdrop = Boolean(backdropUrl);
	const handleBackdropError = useCallback((event) => {
		if (applyImageFormatFallbackFromEvent(event)) return;
		setBackdropIndex((currentIndex) => currentIndex + 1);
	}, []);
	const {sheet, crop, pending} = useTransitionPreview({
		item, source: mediaSourceData, getTileUrl, getPreviewItem, previewScope,
		seconds: showBackdrop && loading ? previewSeconds : null
	});
	const artwork = showBackdrop && hasBackdrop && !pending ? (
		<img
			key={`${item?.Id || 'unknown'}:${backdropUrl}`}
			src={backdropUrl}
			alt={item?.Name || 'Playback'}
			onError={handleBackdropError}
			loading="lazy"
			decoding="async"
			draggable={false}
		/>
	) : null;

	return (
		<>
			<video
				ref={videoRef}
				data-restoring-position={loading ? 'true' : undefined}
				className={`${css.video} ${error ? css.videoHidden : ''}`}
				onLoadedData={onLoadedData}
				onLoadedMetadata={onLoadedMetadata}
				onCanPlay={onCanPlay}
				onTimeUpdate={onTimeUpdate}
				onEnded={onEnded}
				onError={onError}
				onPlaying={onPlaying}
				onPause={onPause}
				onClick={onClick}
				playsInline
				preload="auto"
			/>
			{showBackdrop || sheet ? (
				<div hidden={!showBackdrop} className={`${css.errorBackdrop} ${hasBackdrop ? '' : css.errorBackdropFallback}`}>
					{sheet ? <TransitionPreview key={sheet.key} url={sheet.url} crop={crop} fallback={artwork} /> : null}
					{!crop && artwork}
					<div className={css.errorBackdropGradient} />
				</div>
			) : null}
			<PlayerLoadingOverlay loading={loading} label={loadingStatusMessage} />
			<PlayerSeekFeedback seekFeedback={seekFeedback} />
			<div
				ref={externalSubtitleLayerRef}
				className={css.externalSubtitleLayer}
				data-controls-visible={!loading && !error && showControls ? 'true' : 'false'}
                data-offset-styled={offsetStyledSubtitles ? 'true' : 'false'}
                style={styledSubtitleOffsetStyle}
				aria-hidden
			/>
			<PlayerSubtitleOverlay
				controlsRef={controlsRef}
				controlsVisible={showControls}
				activeSubtitle={activeSubtitle}
				animation={subtitleAnimation}
				seekOffsetRef={seekOffsetRef}
				drawingDocument={drawingDocument}
				diagnosticsEnabled={diagnosticsEnabled}
				appendPlaybackDiagnostic={appendPlaybackDiagnostic}
				mediaSource={mediaSourceData}
				settings={playbackSettings}
				videoElement={videoRef.current}
				visible={!loading && !error}
			/>
		</>
	);
};

export default PlayerMediaSurface;
