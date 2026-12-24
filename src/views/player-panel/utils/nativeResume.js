import {holdStartupAudio} from './startupAudio';

const ROLLBACK_SECONDS = 4;
const MIN_ADVANCE_SECONDS = 0.1;

// webOS may echo the requested time through seeked and playing, then start
// presenting the preceding keyframe. Require movement there, not a single dip.
export const guardNativeResume = (video, target, onRollback) => {
	const releaseAudio = holdStartupAudio(video);
	let low = null;
	let finished = false;
	const sample = () => {
		const position = video.currentTime;
		if (finished || video.paused || video.seeking || !Number.isFinite(position) ||
			position <= 0 || target - position < ROLLBACK_SECONDS) {
			low = null;
			return;
		}
		if (low === null || position < low) low = position;
		if (position - low >= MIN_ADVANCE_SECONDS) {
			finished = true;
			onRollback();
		}
	};
	video.addEventListener('timeupdate', sample, true);
	return (confirmed) => {
		video.removeEventListener('timeupdate', sample, true);
		releaseAudio(confirmed);
	};
};
