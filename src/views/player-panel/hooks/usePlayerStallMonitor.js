import {useEffect, useRef} from 'react';
import {describePlaybackStall, getDecodedFrames, getPlaybackBufferEnd} from '../utils/playerDiagnostics';

const STALL_MS = 12000;
const SAMPLE_MS = 3000;

export const usePlayerStallMonitor = ({
	active, sourcePipelineControlRef, playbackStartedRef, attemptTranscodeFallback,
	showPlaybackError, appendPlaybackDiagnostic
}) => {
	const callbacks = useRef(null);
	callbacks.current = {attemptTranscodeFallback, showPlaybackError, appendPlaybackDiagnostic};
	useEffect(() => {
		if (!active) return undefined;
		let sample;
		let recovering;
		let disposed = false;
		const check = async () => {
			const pipeline = sourcePipelineControlRef?.current;
			const token = pipeline?.getActiveSource();
			if (token && token === recovering) return;
			const video = token?.video;
			if (!video || !playbackStartedRef.current || !pipeline.isSourceTokenCurrent(token) ||
				video.paused || video.ended || video.seeking || video.error || video.playbackRate === 0) {
				sample = null;
				return;
			}
			const now = Date.now();
			const time = video.currentTime;
			const end = getPlaybackBufferEnd(video);
			const frames = getDecodedFrames(video);
			if (sample?.token !== token || time !== sample.time) {
				sample = {token, time, since: now, bufferedAt: now, end, initialEnd: end, frames};
				return;
			}
			if (end > sample.end) {
				sample.end = end;
				sample.bufferedAt = now;
			}
			if (now - sample.bufferedAt < STALL_MS) return;
			const message = [
				describePlaybackStall(video, time, token),
				`noProgressMs=${now - sample.since} bufferGrowth=${(end - sample.initialEnd).toFixed(2)}`,
				`frameDelta=${Number.isFinite(frames - sample.frames) ? frames - sample.frames : 'unknown'}`
			].join(' ');
			sample = null;
			const handlers = callbacks.current;
			const fail = () => handlers.showPlaybackError('Playback stalled. Retry or go back.', {detachMedia: true});
			const record = action => handlers.appendPlaybackDiagnostic?.({
				scope: 'runtime-fallback', stage: 'stall', status: 'failed', reason: 'no-progress',
				message: `${message} action=${action}`
			});
			if (token.engine === 'native-hls' || token.engine === 'hls.js') {
				let action;
				try {
					action = pipeline.recoverHlsStall(token);
				} catch {
					action = 'engine-recovery-failed';
				}
				if (action === 'stale') return;
				record(action);
				if (!['switch-to-hlsjs', 'restart-hlsjs-load'].includes(action)) fail();
				return;
			}
			if (token.playMethod === 'Transcode') {
				record('exhausted');
				fail();
				return;
			}
			record('direct-recovery');
			recovering = token;
			let handled = false;
			try {
				handled = await handlers.attemptTranscodeFallback('Playback stalled');
			} catch {
				// A rejected retry needs the same terminal UI as an unavailable retry.
			} finally {
				if (recovering === token) recovering = null;
			}
			const current = sourcePipelineControlRef.current;
			if (!handled && !disposed && current?.getActiveSource() === token && current.isSourceTokenCurrent(token) &&
				!video.paused && !video.ended && !video.seeking && video.currentTime === time) fail();
		};
		check();
		const interval = setInterval(check, SAMPLE_MS);
		return () => {
			disposed = true;
			clearInterval(interval);
		};
	}, [active, sourcePipelineControlRef, playbackStartedRef]);
};
