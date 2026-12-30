import {useLayoutEffect, useMemo, useRef, useState} from 'react';
import {JELLYFIN_TICKS_PER_SECOND} from '../../../constants/time';
import {findActiveSubtitleEvents} from '../utils/subtitleRenderer';
import {decorateActiveAssCue} from '../utils/subtitleRendererAss';
import {splitDrawingFrame} from '../utils/subtitleDrawingCanvas';

const INTERRUPTS = ['pause', 'waiting', 'seeking', 'ended', 'emptied', 'ratechange', 'error'];
const MIDPOINT_MS = 100;
const DEADLINE_MS = 145;

const animating = (cue, time) => {
	const ms = (time - cue.startTicks / JELLYFIN_TICKS_PER_SECOND) * 1000;
	const duration = (cue.endTicks - cue.startTicks) / JELLYFIN_TICKS_PER_SECOND * 1000;
	const moving = op => ms >= op.startMs && ms < (op.endMs ?? duration);
	return (cue.move && moving(cue.move)) ||
		(cue.fade && (ms < cue.fade.fadeInMs || ms >= duration - cue.fade.fadeOutMs)) ||
		cue.transforms?.some(op => op.kind === 'transform' && moving(op)) ||
		cue.runLines?.some(line => line.some(run => run.karaoke?.active));
};

const playing = video => !video.paused && !video.seeking && !video.ended &&
	video.readyState >= 3 && video.playbackRate > 0;

export default function useSubtitleAnimation (active, animation, video, seekOffsetRef, drawingDocument) {
	const [sample, setSample] = useState(null);
	const anchor = useRef(null);
	const events = animation?.events;
	const key = animation?.subtitleKey;
	const current = animation && sample?.animation === animation ? sample.active : active;
	const frame = useMemo(() => {
		if (!current) return null;
		const drawing = drawingDocument ? splitDrawingFrame(current) : null;
		const cues = (drawing?.rest ?? current.events).map(event => decorateActiveAssCue(event, current.currentTicks));
		return {drawing, cues};
	}, [current, drawingDocument]);

	useLayoutEffect(() => {
		if (!events || !video) return;
		const reset = () => {
			clearTimeout(anchor.current?.timer);
			anchor.current = null;
			setSample(null);
		};
		// Record arrival before React evaluates the native frame. Never chain estimates.
		const capture = () => {
			if (!playing(video)) return reset();
			const previous = anchor.current;
			clearTimeout(previous?.timer);
			const time = video.currentTime;
			const rate = video.playbackRate;
			const delta = (time - previous?.time) / rate;
			anchor.current = {time, rate, at: performance.now(), advancing: delta >= 0.16 && delta <= 0.35};
		};
		video.addEventListener('timeupdate', capture, true);
		for (const type of INTERRUPTS) video.addEventListener(type, reset);
		return () => {
			video.removeEventListener('timeupdate', capture, true);
			for (const type of INTERRUPTS) video.removeEventListener(type, reset);
			reset();
		};
	}, [video, events, key]);

	useLayoutEffect(() => {
		const tick = anchor.current;
		if (!animation || !tick?.advancing || !frame || current !== active) return;
		const moving = cue => animating(cue, animation.currentTime);
		if (!frame.cues.some(moving) && !frame.drawing?.drawings.some(moving)) return;
		const matches = () => video.currentTime === tick.time &&
			tick.time + (seekOffsetRef?.current ?? 0) === animation.currentTime;
		const age = performance.now() - tick.at;
		if (age >= DEADLINE_MS || !matches()) return;
		tick.timer = setTimeout(() => {
			const elapsed = performance.now() - tick.at;
			if (elapsed >= DEADLINE_MS || !playing(video) || !matches() || tick !== anchor.current) return;
			const time = animation.currentTime + tick.rate * elapsed / 1000;
			setSample({animation, active: findActiveSubtitleEvents(events, time)});
		}, Math.max(0, MIDPOINT_MS - age));
		return () => clearTimeout(tick.timer);
	}, [active, animation, current, frame, events, video, seekOffsetRef]);

	return frame;
}
