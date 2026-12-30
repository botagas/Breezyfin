import {transport, timeline} from './transport.mjs';
import {videoProbe} from './probe.mjs';
import {trackMenu, trackName} from './detail-options.mjs';
import {playbackDefaults} from './lab-settings.mjs';

export function playbackPanel({sheet, paint, showVideo, restore, selectNative, clock = window}) {
	let detail, controls, session, episodes, position = 0, visible = true, status = '', timer;
	let policy = playbackDefaults();
	const media = {};
	const probe = videoProbe(media, reason => {
		showVideo(false);
		if (detail) {
			status = reason || '';
			reveal();
		}
	}, {changed: draw, selectNative});

	function cancel() {
		clock.clearTimeout(timer);
		timer = undefined;
	}
	function schedule() {
		cancel();
		timer = clock.setTimeout(() => {
			timer = undefined;
			if (!detail || sheet.name || !probe.active || probe.state().paused) return;
			visible = false;
			draw();
		}, 4200);
	}
	function reveal() {
		visible = true;
		cancel();
		draw();
	}
	function duration() {
		const length = probe.state()?.duration;
		return Number.isFinite(length) && length > 0 ? length : detail.duration;
	}
	function draw() {
		if (!detail) return;
		const state = probe.state(), started = Number.isFinite(state?.first);
		const running = started && !state.paused;
		if (started && Number.isFinite(state.time)) position = state.time;
		if (!running || sheet.name) { visible = true; cancel(); }
		else if (visible && policy.hide && timer === undefined) schedule();
		showVideo(started);
		const focus = controls.focus;
		const mode = !state ? 'Preview   /   No media playing' : !started ? 'Opening original file' :
			(state.paused ? 'Paused' : 'Original file') + '   /   Muted';
		const play = !state ? 'Play muted' : !started ? 'Opening' : running ? 'Pause' : 'Resume';
		const labels = ['Back', '-' + policy.step + ' s', play, '+' + policy.step + ' s', 'Audio', 'Subtitles', detail.series ? 'Episodes' : 'Info'];
		let hint = !state ? 'Play the original file without sending progress to Jellyfin.' : 'Original file   /   No transcoding';
		if (focus === 4 || focus === 5) hint = labels[focus] + '   /   ' + trackName(detail, focus - 4);
		if (focus === timeline) hint = 'Left and right seek by ' + policy.step + ' seconds. OK returns to the controls.';
		if (state?.audioStatus === 'unavailable') hint = 'The TV could not select this audio track.';
		if (state?.track === -1) hint = 'The selected text track could not be loaded.';
		paint({title: detail.title, mode, time: position, duration: duration(), hint: status || hint,
			focus, labels, visible, caption: media.caption || ''});
	}
	function close() {
		if (!detail) return;
		detail = session = controls = episodes = undefined;
		cancel();
		probe.stop();
		paint(null);
		restore();
	}
	function seek(value) {
		position = Math.max(0, Math.min(value, duration() || value));
		if (probe.active) probe.seek(position);
	}
	function select(group, index) {
		if (!probe.active) return;
		if (!probe.select(group, index)) {
			detail.selected[group] = -1;
			probe.select(group, -1);
			status = 'This stream is not available in the original file.';
		}
		reveal();
	}
	function activate(i) {
		status = '';
		if (!i) return close();
		if (i === 1 || i === 3) return seek(position + (i === 1 ? -policy.step : policy.step));
		if (i === 2) {
			if (probe.active) {
				if (Number.isFinite(probe.state().first)) probe.key(13);
			} else if (session && detail.id && ['Movie', 'Episode'].includes(detail.type)) {
				const [audio, subtitle] = detail.selected;
				void probe.start(session, detail, {audio, subtitle, seconds: position});
			} else status = session ? 'This item has no playable original file.' : 'Connect to Jellyfin to test playback.';
		} else if (i === 4 || i === 5) {
			trackMenu(sheet, detail, i - 4, select);
		} else if (detail.series) {
			const action = episodes;
			close();
			action();
		} else {
			sheet.open('mediaInfo', 'Media information', [
				{label: detail.title, hint: detail.meta},
				{label: 'Audio', value: trackName(detail, 0), hint: 'The test player stays muted.'},
				{label: 'Subtitles', value: trackName(detail, 1), hint: 'SRT and WebVTT only.'}
			]);
		}
	}
	return {
		open(item, next, owner, settings) {
			detail = item;
			episodes = next;
			session = owner;
			status = '';
			policy = {...playbackDefaults(), ...settings};
			position = policy.resume && detail.position < detail.duration ? detail.position : 0;
			controls = transport({
				activate, back: close, seconds: policy.step,
				move: delta => seek(position + delta), jump: ratio => seek(ratio * duration())
			});
			reveal();
		},
		close,
		reveal,
		key(code) {
			if (!detail) return false;
			if (visible || code === 27 || code === 461) controls.key(code);
			reveal();
			return true;
		},
		point(x, y, click) {
			if (!detail) return false;
			if (visible) controls.point(x, y, click);
			reveal();
			return true;
		},
		get active() { return Boolean(detail); },
		state() {
			const playback = probe.state();
			return detail ? {route: 'player', video: probe.active, visible, focus: controls.focus, position,
				paused: playback?.paused ?? true, muted: Boolean(playback?.muted), ready: playback?.ready || 0} : {};
		}
	};
}
