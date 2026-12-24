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

export const getPlaybackBufferEnd = (video, position = video.currentTime) => {
	const ranges = video.buffered;
	for (let i = 0; i < (ranges?.length || 0); i++) {
		if (ranges.start(i) <= position && ranges.end(i) >= position) {
			return ranges.end(i);
		}
	}
	return position;
};

export const getDecodedFrames = video => video.webkitDecodedFrameCount ?? video.getVideoPlaybackQuality?.()?.totalVideoFrames;

export const describeStreamRequest = (token) => {
	const url = token?.sourceUrl || '';
	const video = /[?&]VideoCodec=([a-z0-9_,.-]{1,48})(?:&|$)/i.exec(url)?.[1] || 'unknown';
	const audio = /[?&]AudioCodec=([a-z0-9_,.-]{1,48})(?:&|$)/i.exec(url)?.[1] || 'unknown';
	return `requestedVideoCodec=${video} requestedAudioCodec=${audio} serverCopy=unverified`;
};

export const describePlaybackStall = (video, baseline, token) => {
	const position = video.currentTime;
	const bufferedAhead = getPlaybackBufferEnd(video) - position;
	const enabled = Array.from(video.audioTracks || [], (track, index) => track.enabled ? index : null)
		.filter((index) => index !== null);
	return [
		`position=${position} baseline=${baseline} seeking=${video.seeking} paused=${video.paused}`,
		`bufferedAhead=${bufferedAhead.toFixed(2)} readyState=${video.readyState} networkState=${video.networkState}`,
		`engine=${token?.engine} method=${token?.playMethod} ${describeStreamRequest(token)}`,
		`frames=${getDecodedFrames(video) ?? 'unknown'}`,
		`enabledAudio=${enabled.join(',') || 'none'} errorCode=${video.error?.code ?? 0}`
	].join(' ');
};
