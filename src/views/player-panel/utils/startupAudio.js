// Only the video element belongs to this attempt. Never change TV volume.
export const holdStartupAudio = (video) => {
	const muted = video.muted;
	let released = false;
	video.muted = true;
	return (ready = false) => {
		if (released) return;
		released = true;
		if (!ready && !video.paused && !video.ended) video.pause();
		video.muted = muted;
	};
};
