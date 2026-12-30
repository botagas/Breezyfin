import {useLayoutEffect, useMemo, useRef, useState} from 'react';
import {findDrawingBatch, paintDrawingBatch} from '../utils/subtitleDrawingCanvas';
import {decorateActiveAssCue} from '../utils/subtitleRendererAss';
import useDrawingQueue from '../hooks/useDrawingQueue';
import css from '../../PlayerPanel.module.less';

const SubtitleDrawingBatch = ({cues, stage, renderPositioned, cueArgs, frame, events, video, report}) => {
	const ref = useRef(null);
	const paths = useRef(null);
	const painted = useRef(false);
	const [failed, setFailed] = useState(false);
	const batch = useMemo(() => failed || frame ? null : findDrawingBatch(cues), [failed, frame, cues]);
	const queue = useDrawingQueue(ref, events, video, failed, Boolean(frame || batch), report);

	useLayoutEffect(() => {
		const canvas = ref.current;
		if (!canvas) return;
		const onLost = () => setFailed(true);
		canvas.addEventListener('contextlost', onLost);
		paths.current = new Map();
		return () => {
			canvas.removeEventListener('contextlost', onLost);
			canvas.width = 0;
			paths.current = null;
		};
	}, [failed]);

	useLayoutEffect(() => {
		const canvas = ref.current;
		queue?.current?.setStage(stage);
		if (!canvas || (!frame && !batch && !painted.current)) return;
		try {
			if (queue?.current?.draw(frame, stage)) {
				painted.current = true;
				return;
			}
			paintDrawingBatch(canvas, paths.current, batch?.particles || [], stage, frame);
			canvas.dataset.drawingBackend = 'main';
			painted.current = Boolean(frame || batch);
		} catch {
			setFailed(true);
		}
	}, [batch, frame, stage, queue]);

	const renderCue = (cue, index) => renderPositioned(cue, index, ...cueArgs);
	if (failed) {
		return frame
			? frame.drawings.map((event, index) => renderCue(decorateActiveAssCue(event, frame.currentTicks), index))
			: cues.map(renderCue);
	}
	const elements = [];
	const start = batch?.start ?? cues.length;
	for (let i = 0; i < start; i++) elements.push(renderCue(cues[i], i));
	elements.push(
		<canvas key="canvas" className={css.subtitleDrawingCanvas} ref={ref} width={0} height={0}
			data-drawing-count={frame?.drawings.length ?? batch?.particles.length ?? 0} />
	);
	for (let i = start + (batch?.particles.length ?? 0); i < cues.length; i++) elements.push(renderCue(cues[i], i));
	return elements;
};

export default SubtitleDrawingBatch;
