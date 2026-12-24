import {getDecodedFrames} from './playerDiagnostics';

const rangeAt = (ranges, position) => {
	for (let i = 0; i < (ranges?.length || 0); i++) {
		if (ranges.start(i) <= position && ranges.end(i) >= position) {
			return `${ranges.start(i)}..${ranges.end(i)}`;
		}
	}
	return 'none';
};

// Capture before the normal timeupdate handler can confirm startup and detach us.
export const observeStartupTimeline = (video, target, baseline) => {
	const started = Date.now();
	const frames = getDecodedFrames(video);
	const playing = [];
	let playingCount = 0;
	let firstUpdate;
	let firstAdvance;
	let lastAdvance;
	let previous = baseline;
	let min = baseline;
	let max = baseline;
	let backward = 0;
	let forward = 0;

	const sample = () => {
		const position = video.currentTime;
		if (!Number.isFinite(position)) return 'unknown';
		const now = Date.now();
		const point = `${position.toFixed(3)}@${now - started}ms`;
		min = Math.min(min, position);
		max = Math.max(max, position);
		backward = Math.max(backward, previous - position);
		if (position > previous && !video.seeking) {
			forward += position - previous;
			lastAdvance = now;
			if (!firstAdvance) firstAdvance = point;
		}
		previous = position;
		return point;
	};
	const onPlaying = () => {
		playingCount++;
		const point = sample();
		if (playing.length < 4) playing.push(point);
	};
	const onUpdate = () => {
		const point = sample();
		if (!firstUpdate) firstUpdate = point;
	};
	video.addEventListener('playing', onPlaying, true);
	video.addEventListener('timeupdate', onUpdate, true);
	return {
		cancel() {
			video.removeEventListener('playing', onPlaying, true);
			video.removeEventListener('timeupdate', onUpdate, true);
		},
		describe() {
			const end = sample();
			const finalFrames = getDecodedFrames(video);
			const delta = Number.isFinite(frames) && Number.isFinite(finalFrames) && finalFrames >= frames
				? finalFrames - frames : 'unknown';
			return [
				`target=${target} seeked=${baseline} end=${end}`,
				`playing=${playingCount}[${playing.join(',')}] firstUpdate=${firstUpdate || 'none'}`,
				`firstAdvance=${firstAdvance || 'none'} lastAdvanceAgeMs=${lastAdvance == null ? 'none' : Date.now() - lastAdvance}`,
				`min=${min} max=${max} maxBackward=${backward.toFixed(3)} forward=${forward.toFixed(3)}`,
				`actualBuffer=${rangeAt(video.buffered, previous)} targetBuffer=${rangeAt(video.buffered, target)} frameDelta=${delta}`
			].join(' ');
		}
	};
};
