import {holdStartupAudio} from './startupAudio';

// Engine startup and the webOS presentation clock can be several seconds apart.
export const observePlaybackReveal = (video, onReady, onTimeout, record) => {
	const releaseAudio = holdStartupAudio(video);
	let baseline = video.currentTime;
	let advanced = false;
	let playing = false;
	let confirmed = false;
	let timer;
	let disposed = false;
	const reset = () => {
		baseline = video.currentTime;
		advanced = false;
	};
	const onPlaying = () => {
		if (!playing) record('first-playing');
		playing = true;
	};
	const finish = (reason) => {
		if (disposed || !confirmed) return;
		cancel(true);
		record('visual-ready', reason);
		onReady();
	};
	const pause = () => {
		if (video.paused || video.ended) finish('paused');
	};
	const sample = () => {
		if (disposed || video.paused || video.seeking || video.currentTime < baseline) {
			reset();
			return;
		}
		if (video.currentTime > baseline && !advanced) {
			advanced = true;
			record('first-advance');
		}
		if (video.currentTime - baseline >= 0.25 && video.readyState >= 2) finish('progress');
	};
	const events = {playing: onPlaying, seeking: reset, seeked: reset, timeupdate: sample, pause, ended: pause};
	function cancel (ready = false) {
		if (disposed) return;
		disposed = true;
		clearTimeout(timer);
		for (const [type, handler] of Object.entries(events)) video.removeEventListener(type, handler);
		releaseAudio(ready);
	}
	for (const [type, handler] of Object.entries(events)) video.addEventListener(type, handler);
	return {
		cancel,
		confirm () {
			if (disposed) return;
			confirmed = true;
			// Leave ordinary stall recovery active. Never trigger a transport retry from the overlay.
			timer = setTimeout(() => {
				cancel();
				onTimeout();
			}, 30000);
			sample();
		}
	};
};
