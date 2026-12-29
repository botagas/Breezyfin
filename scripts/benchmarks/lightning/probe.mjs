const textCodecs = new Set(['subrip', 'srt', 'webvtt', 'vtt']);
const safeId = id => encodeURIComponent(id);

export async function inspectMovie(session, name, signal) {
	const params = new URLSearchParams({searchTerm: name, recursive: 'true', includeItemTypes: 'Movie', limit: '15'});
	const {Items} = await session.json('/Users/' + session.userId + '/Items?' + params, signal);
	const movie = Items.find(item => item.Name.toLowerCase() === name.toLowerCase());
	if (!movie) throw Error('Movie not found');
	return movie;
}

export function sourceInfo(item) {
	const source = item.MediaSources?.[0];
	if (!source?.Id || source.IsRemote || source.Protocol !== 'File') throw Error('A local file is required');
	const streams = source.MediaStreams || item.MediaStreams || [];
	const video = streams.find(s => s.Type === 'Video');
	const text = streams.filter(s => s.Type === 'Subtitle' && textCodecs.has(s.Codec?.toLowerCase()));
	return {
		id: source.Id, container: source.Container, codec: video?.Codec,
		range: video?.VideoRangeType || video?.VideoRange || 'Unknown',
		subtitle: text.find(s => ['en', 'eng'].includes(s.Language)) || text[0]
	};
}

// A static file probe only. No session reporting, transcoding, or automatic fallback.
export function videoProbe(view, onExit) {
	let active;
	const stop = reason => {
		const run = active;
		if (!run) return;
		active = undefined;
		run.controller.abort();
		clearTimeout(run.timer);
		run.video.pause();
		run.video.replaceChildren();
		run.video.removeAttribute('src');
		run.video.load();
		run.video.remove();
		if (run.trackUrl) URL.revokeObjectURL(run.trackUrl);
		view.browse = 1;
		view.playing = view.captionVisible = 0;
		view.caption = view.playerTitle = view.playerStatus = '';
		onExit(reason);
	};
	async function subtitles(run, session, id, info) {
		const subtitle = info.subtitle;
		if (!Number.isInteger(subtitle?.Index)) return;
		const signal = run.controller.signal;
		try {
			const path = '/Videos/' + safeId(id) + '/' + safeId(info.id) + '/Subtitles/' + subtitle.Index + '/Stream.vtt';
			const blob = await session.blob(path, signal);
			if (active !== run || blob.size > 2000000) return;
			const element = document.createElement('track');
			element.kind = 'subtitles';
			run.trackUrl = URL.createObjectURL(new Blob([blob], {type: 'text/vtt'}));
			element.src = run.trackUrl;
			run.video.appendChild(element);
			element.track.mode = 'hidden';
			element.track.addEventListener('cuechange', () => {
				if (active !== run) return;
				const cues = Array.from(element.track.activeCues || []);
				view.caption = cues.map(cue => cue.getCueAsHTML().textContent).join(' ').slice(0, 180);
				view.captionVisible = view.caption ? 1 : 0;
				if (view.caption) run.cues++;
			}, {signal});
			element.addEventListener('load', () => { run.track = element.track.cues?.length || 0; }, {signal});
		} catch {
			run.track = -1;
		}
	}
	async function start(session, item, withSubtitles = false) {
		if (!session || active || !['Movie', 'Episode'].includes(item.type)) return false;
		const video = document.createElement('video');
		const run = {video, controller: new AbortController(), cues: 0, track: 0, start: performance.now()};
		active = run;
		const signal = run.controller.signal;
		view.browse = 0;
		view.playing = 1;
		view.playerTitle = item.title;
		view.playerStatus = 'Opening original file';
		video.muted = true;
		video.playsInline = true;
		document.body.prepend(video);
		const finish = reason => { if (active === run) stop(reason); };
		run.timer = setTimeout(() => finish('Playback timed out'), 15000);
		video.addEventListener('error', () => finish('Video error ' + video.error?.code), {signal});
		video.addEventListener('ended', () => finish('Ended'), {signal});
		video.addEventListener('playing', () => {
			clearTimeout(run.timer);
			run.first ??= Math.round(performance.now() - run.start);
		}, {signal});
		video.addEventListener('timeupdate', () => {
			view.playerStatus = Math.floor(video.currentTime) + ' s   /   Muted     OK: play or pause     Left / Right: seek     Back: exit';
		}, {signal});
		try {
			const data = await session.json('/Users/' + session.userId + '/Items/' + safeId(item.id), signal);
			if (active !== run) return false;
			const info = sourceInfo(data);
			run.range = info.range;
			const params = new URLSearchParams({static: 'true', mediaSourceId: info.id});
			video.src = session.mediaUrl('/Videos/' + safeId(item.id) + '/stream?' + params);
			if (withSubtitles) void subtitles(run, session, item.id, info);
			await video.play();
			return active === run;
		} catch {
			finish('Original file not playable');
			return false;
		}
	}
	return {
		start, stop,
		get active() { return Boolean(active); },
		key(code) {
			if (!active) return;
			const {video} = active;
			if (code === 461 || code === 27) stop();
			else if (code === 13) {
				if (video.paused) video.play().catch(() => { if (active?.video === video) stop('Resume failed'); });
				else video.pause();
			} else if (video.readyState && (code === 37 || code === 39)) {
				video.currentTime = Math.max(0, video.currentTime + (code === 37 ? -10 : 10));
			}
		},
		state() {
			if (!active) return null;
			const {video, range, first, cues, track} = active;
			return {range, first, cues, track, time: video.currentTime, paused: video.paused, muted: video.muted,
				width: video.videoWidth, height: video.videoHeight, ready: video.readyState};
		}
	};
}
