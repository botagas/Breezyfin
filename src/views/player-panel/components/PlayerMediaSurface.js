import {useCallback, useEffect, useMemo, useState} from 'react';
import {applyImageFormatFallbackFromEvent} from '../../../utils/imageFormat';
import {getTransitionPreview} from '../utils/transitionPreview';
import PlayerLoadingOverlay from './PlayerLoadingOverlay';
import PlayerSeekFeedback from './PlayerSeekFeedback';
import PlayerSubtitleOverlay from './PlayerSubtitleOverlay';
import {getSubtitleOffsetStyle} from '../utils/subtitleOverlaySettings';

import css from '../../PlayerPanel.module.less';

const TransitionPreview = ({url, crop, fallback}) => {
	const [status, setStatus] = useState('pending');
	const handleError = useCallback(() => setStatus('failed'), []);
	const handleLoad = useCallback(() => setStatus('ready'), []);
	if (status === 'failed') return fallback;
	return (
		<div className={css.transitionPreview} data-ready={status === 'ready'}>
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
	previewSeconds,
	backdropUrls = [],
	showBackdrop,
	seekFeedback,
	externalSubtitleLayerRef,
	controlsRef,
	showControls,
	subtitleCues,
	mediaSourceData,
	playbackSettings,
	diagnosticsEnabled = false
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
	const preview = useMemo(() => (
		loading && mediaSourceData?.__itemId === item?.Id && mediaSourceData?.Id
			? getTransitionPreview(mediaSourceData, previewSeconds)
			: null
	), [item?.Id, loading, mediaSourceData, previewSeconds]);
	const tileUrl = preview && getTileUrl?.(item.Id, mediaSourceData.Id, preview.width, preview.index);
	const awaitingSource = loading && previewSeconds > 0 && !mediaSourceData?.Id;
	const artwork = hasBackdrop && !awaitingSource ? (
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
			{showBackdrop ? (
				<div className={`${css.errorBackdrop} ${hasBackdrop ? '' : css.errorBackdropFallback}`}>
					{tileUrl ? (
						<TransitionPreview
							key={`${item.Id}:${mediaSourceData.Id}:${preview.width}:${preview.index}`}
							url={tileUrl}
							crop={preview.style}
							fallback={artwork}
						/>
					) : artwork}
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
				cues={subtitleCues}
				diagnosticsEnabled={diagnosticsEnabled}
				mediaSource={mediaSourceData}
				settings={playbackSettings}
				videoElement={videoRef.current}
				visible={!loading && !error}
			/>
		</>
	);
};

export default PlayerMediaSurface;
