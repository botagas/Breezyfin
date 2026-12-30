import {useLayoutEffect, useRef, useState} from 'react';
import {useRuntimeSuspended} from '../../../hooks/useRuntimeSuspension';
import {startDrawingQueue} from '../utils/subtitleDrawingQueue';
import {buildAppAssetUrl} from '../utils/subtitle-renderers/assetUrls';

const createWorker = () => new window.Worker(buildAppAssetUrl('breezyfin-drawing-worker.js'));

const RETRY_IDLE_MS = 500;

export default function useDrawingQueue (canvasRef, events, video, failed, drawing, report) {
	const queue = useRef(null);
	// SubtitleDrawingBatch is keyed by document, not by frame or seek.
	const [phase, setPhase] = useState('initial');
	const suspended = useRuntimeSuspended();
	const enabled = !failed && !suspended && (phase === 'initial' || phase === 'retry');
	useLayoutEffect(() => {
		if (phase !== 'waiting' || drawing || failed || suspended) return;
		const timer = setTimeout(() => setPhase('retry'), RETRY_IDLE_MS);
		return () => clearTimeout(timer);
	}, [events, phase, drawing, failed, suspended]);

	useLayoutEffect(() => {
		const canvas = canvasRef.current;
		if (!enabled || !canvas || !events || typeof window.Worker !== 'function' ||
			typeof window.OffscreenCanvas !== 'function' || typeof window.OffscreenCanvas.prototype.transferToImageBitmap !== 'function') return;

		const present = bitmap => {
			if (canvas.width !== bitmap.width) canvas.width = bitmap.width;
			if (canvas.height !== bitmap.height) canvas.height = bitmap.height;
			const ctx = canvas.getContext('2d');
			ctx.setTransform(1, 0, 0, 1, 0, 0);
			ctx.globalAlpha = 1;
			ctx.clearRect(0, 0, canvas.width, canvas.height);
			ctx.drawImage(bitmap, 0, 0);
			canvas.dataset.drawingBackend = 'worker';
		};
		const recover = reason => {
			const retry = reason === 'frame-timeout' && phase === 'initial';
			setPhase(retry ? 'waiting' : 'disabled');
		};
		const controller = startDrawingQueue(events, createWorker, present, recover, report, phase === 'retry');
		if (!controller) return;
		queue.current = controller;
		video?.addEventListener?.('seeking', controller.invalidate);
		return () => {
			video?.removeEventListener?.('seeking', controller.invalidate);
			controller.dispose();
			queue.current = null;
		};
	}, [canvasRef, events, video, enabled, phase, report]);
	return enabled ? queue : null;
}
