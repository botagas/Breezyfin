import {createPlaybackDiagnostic} from '../../../utils/playbackDiagnostics';

export const buildMediaSegmentsLoadDiagnostic = ({segments = [], error = null} = {}) => {
	if (error) {
		return createPlaybackDiagnostic({
			scope: 'media-segments',
			stage: 'load',
			status: 'failed',
			reason: 'request-failed',
			message: error?.message || 'Failed to load media segments.'
		});
	}
	return createPlaybackDiagnostic({
		scope: 'media-segments',
		stage: 'load',
		status: 'ok',
		reason: 'segments-loaded',
		message: `Loaded ${Array.isArray(segments) ? segments.length : 0} media segment(s).`
	});
};

export const describePlaybackStall = (video, baseline) => {
	const position = video.currentTime;
	const ranges = video.buffered;
	let bufferedAhead = 0;
	for (let i = 0; i < (ranges?.length || 0); i++) {
		if (ranges.start(i) <= position && ranges.end(i) >= position) {
			bufferedAhead = ranges.end(i) - position;
			break;
		}
	}
	const enabled = Array.from(video.audioTracks || [], (track, index) => track.enabled ? index : null)
		.filter((index) => index !== null);
	return [
		`position=${position} baseline=${baseline} seeking=${video.seeking} paused=${video.paused}`,
		`bufferedAhead=${bufferedAhead.toFixed(2)} readyState=${video.readyState} networkState=${video.networkState}`,
		`frames=${video.webkitDecodedFrameCount ?? video.getVideoPlaybackQuality?.().totalVideoFrames ?? 'unknown'}`,
		`enabledAudio=${enabled.join(',') || 'none'} errorCode=${video.error?.code ?? 0}`
	].join(' ');
};
