import {applyNativeAudioTrackSelection} from '../../../utils/trackMatching';

const METADATA_TIMEOUT_MS = 10000;
const TRACK_TIMEOUT_MS = 1800;
const RESTORE_TIMEOUT_MS = 5000;

export const ownsAudioPosition = (token) => Boolean(
	token?.runtimeContext?.audioTransition?.id ||
	(token?.engine !== 'hls.js' && token?.runtimeContext?.requiresInitialNativeAudioSelection)
);

export const prepareNativeAudio = ({sourceToken, requiresAudioSelection, targetSeconds, isCurrent, complete}) => {
	const {video, runtimeContext} = sourceToken;
	const mediaTracks = runtimeContext.mediaSourceData.MediaStreams?.filter((stream) => stream.Type === 'Audio') || [];
	const selectedTrackIndex = runtimeContext.selectedAudioTrack;
	const startedAt = Date.now();
	let metadataMs = null;
	let firstTrackMs = null;
	let selectionStatus = requiresAudioSelection ? 'native-unavailable' : 'not-required';
	let method = requiresAudioSelection ? null : 'not-required';
	let tracks = null;
	let timer;
	let finished = false;
	let restoring = false;
	let seekRequested = false;

	function observeTracks (list) {
		if (tracks === list) return;
		tracks?.removeEventListener?.('addtrack', advance);
		tracks?.removeEventListener?.('change', advance);
		tracks = list;
		tracks?.addEventListener?.('addtrack', advance);
		tracks?.addEventListener?.('change', advance);
	}
	function cancel () {
		finished = true;
		clearTimeout(timer);
		observeTracks(null);
		video.removeEventListener('loadedmetadata', advance);
		video.removeEventListener('seeked', advance);
	}
	function finish (ready, reason) {
		cancel();
		complete(ready, reason, [
			`Audio stream ${selectedTrackIndex}: ${selectionStatus}. Native tracks: ${video.audioTracks?.length ?? 'unavailable'}; source tracks: ${mediaTracks.length}.`,
			`elapsedMs=${Date.now() - startedAt} metadataMs=${metadataMs ?? 'pending'} firstTrackMs=${firstTrackMs ?? 'pending'}`,
			`target=${targetSeconds} position=${video.currentTime} seeking=${video.seeking} seekRequested=${seekRequested} method=${method}`,
			`readyState=${video.readyState} networkState=${video.networkState} bufferedRanges=${video.buffered?.length} errorCode=${video.error?.code ?? 0}`
		].join(' '));
	}
	function arm (delay, reason) {
		clearTimeout(timer);
		timer = setTimeout(() => {
			const deadline = timer;
			advance();
			if (!finished && deadline === timer) finish(false, reason);
		}, delay);
	}
	function advance (event) {
		if (finished) return;
		if (!isCurrent(sourceToken)) return cancel();
		if (!method) observeTracks(video.audioTracks);
		if (video.audioTracks?.length && firstTrackMs === null) firstTrackMs = Date.now() - startedAt;
		if (metadataMs === null) {
			if (event?.type !== 'loadedmetadata' && !(video.readyState >= 1)) return;
			metadataMs = Date.now() - startedAt;
			arm(TRACK_TIMEOUT_MS, 'native-track-discovery-timeout');
		}
		if (!method) {
			const result = applyNativeAudioTrackSelection({video, mediaTracks, selectedTrackIndex});
			selectionStatus = result.status;
			if (!result.applied) return;
			method = result.method;
			observeTracks(null);
		}
		if (!restoring) {
			restoring = true;
			arm(RESTORE_TIMEOUT_MS, 'position-restore-timeout');
		}
		// currentTime can reflect the requested position while the decoder is still seeking.
		if (video.seeking || (seekRequested && event?.type !== 'seeked')) return;
		if (Math.abs(video.currentTime - targetSeconds) <= 0.35) {
			return finish(true, seekRequested ? 'seeked' : method);
		}
		if (seekRequested) return;
		seekRequested = true;
		try {
			video.currentTime = targetSeconds;
		} catch {
			return finish(false, 'position-restore-failed');
		}
	}
	video.addEventListener('loadedmetadata', advance);
	video.addEventListener('seeked', advance);
	arm(METADATA_TIMEOUT_MS, 'native-metadata-timeout');
	advance();
	return cancel;
};
