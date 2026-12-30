import {probeCaptions} from './probe-captions.mjs';

const textCodecs = new Set(['subrip', 'srt', 'webvtt', 'vtt']);
export const canProbeSubtitle = stream => stream?.Type === 'Subtitle' && textCodecs.has(stream.Codec?.toLowerCase());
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
	const text = streams.filter(canProbeSubtitle);
	return {
		id: source.Id, container: source.Container, codec: video?.Codec,
		range: video?.VideoRangeType || video?.VideoRange || 'Unknown',
		audio: streams.filter(s => s.Type === 'Audio'), text,
		subtitle: text.find(s => ['en', 'eng'].includes(s.Language)) || text[0]
	};
}

// A static file probe only. No session reporting, transcoding, or automatic fallback.
export function videoProbe(view, onExit, {changed = () => {}, selectNative} = {}) {
	let active;
	const stop = reason => {
		const run = active;
		if (!run) return;
		active = undefined;
		run.controller.abort();
		clearTimeout(run.timer);
		run.video.pause();
		run.captions.clear();
		run.video.removeAttribute('src');
		run.video.load();
		run.video.remove();
		view.browse = 1;
		view.playing = view.captionVisible = 0;
		view.caption = view.playerTitle = view.playerStatus = '';
		onExit(reason);
	};
	function selectAudio(run, index) {
		run.audio = index;
		if (!Number.isInteger(index) || index < 0 || !selectNative || !run.info) return;
		const result = selectNative({video: run.video, mediaTracks: run.info.audio, selectedTrackIndex: index});
		run.audioStatus = result.applied ? 'applied' : 'unavailable';
		changed();
	}
	function seek(value) {
		if (!active || !Number.isFinite(value)) return false;
		const {video} = active;
		const end = video.duration > 0 ? video.duration : Infinity;
		const time = Math.max(0, Math.min(end, value));
		if (!video.readyState) active.position = time;
		else video.currentTime = time;
		return true;
	}
	function select(group, index) {
		if (!active) return false;
		if (!group) selectAudio(active, index);
		else {
			active.subtitle = index;
			if (!active.info) return true;
			const stream = active.info.text.find(s => s.Index === index);
			if (index !== -1 && !stream) return false;
			void active.captions.select(stream);
		}
		return true;
	}
	async function start(session, item, withSubtitles = false) {
		if (!session || active || !['Movie', 'Episode'].includes(item.type)) return false;
		const video = document.createElement('video');
		const run = {video, controller: new AbortController(), cues: 0, track: 0, start: performance.now()};
		const options = typeof withSubtitles === 'object' && withSubtitles ? withSubtitles : {};
		run.session = session;
		run.itemId = item.id;
		run.position = options.seconds || 0;
		run.audio = options.audio;
		run.subtitle = options.subtitle;
		run.captions = probeCaptions(view, run, changed);
		active = run;
		const signal = run.controller.signal;
		view.browse = 0;
		view.playing = 1;
		view.playerTitle = item.title;
		view.playerStatus = 'Opening original file';
		video.muted = true;
		video.playsInline = true;
		changed();
		document.body.prepend(video);
		const finish = reason => { if (active === run) stop(reason); };
		run.timer = setTimeout(() => finish('Playback timed out'), 15000);
		video.addEventListener('error', () => finish('Video error ' + video.error?.code), {signal});
		video.addEventListener('ended', () => finish('Ended'), {signal});
		video.addEventListener('loadedmetadata', () => {
			if (active !== run) return;
			if (run.position > 0) seek(run.position);
			selectAudio(run, run.audio);
			changed();
		}, {signal});
		video.addEventListener('pause', () => { if (active === run) changed(); }, {signal});
		video.addEventListener('playing', () => {
			if (active !== run) return;
			if (run.audioStatus === 'unavailable') selectAudio(run, run.audio);
			clearTimeout(run.timer);
			run.first ??= Math.round(performance.now() - run.start);
			changed();
		}, {signal});
		video.addEventListener('timeupdate', () => {
			if (active !== run) return;
			changed();
			view.playerStatus = Math.floor(video.currentTime) + ' s   /   Muted     OK: play or pause     Left / Right: seek     Back: exit';
		}, {signal});
		try {
			const data = await session.json('/Users/' + session.userId + '/Items/' + safeId(item.id), signal);
			if (active !== run) return false;
			const info = sourceInfo(data);
			run.info = info;
			run.range = info.range;
			const params = new URLSearchParams({static: 'true', mediaSourceId: info.id});
			video.src = session.mediaUrl('/Videos/' + safeId(item.id) + '/stream?' + params);
			if (Number.isInteger(run.subtitle)) {
				if (!select(1, run.subtitle)) { run.track = -1; changed(); }
			} else if (withSubtitles === true) void run.captions.select(info.subtitle);
			await video.play();
			return active === run;
		} catch {
			finish('Original file not playable');
			return false;
		}
	}
	return {
		start, stop, seek, select,
		get active() { return Boolean(active); },
		key(code) {
			if (!active) return;
			const {video} = active;
			if (code === 461 || code === 27) stop();
			else if (code === 13) {
				if (video.paused) video.play().catch(() => { if (active?.video === video) stop('Resume failed'); });
				else video.pause();
			} else if (video.readyState && (code === 37 || code === 39)) {
				seek(video.currentTime + (code === 37 ? -10 : 10));
			}
		},
		state() {
			if (!active) return null;
			const {video, range, first, cues, track} = active;
			return {range, first, cues, track, audioStatus: active.audioStatus, duration: video.duration, time: video.currentTime, paused: video.paused, muted: video.muted,
				width: video.videoWidth, height: video.videoHeight, ready: video.readyState};
		}
	};
}
