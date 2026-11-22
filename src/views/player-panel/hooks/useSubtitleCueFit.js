import {useLayoutEffect, useRef} from 'react';
import {getAssCoordinatePlane, getAssCueContainment, getAssCueContainmentPolicy, getSubtitleControlsOffset, isSubtitleDialogueCue} from '../utils/subtitleRendererAssStage';

const updateCueFitDiagnostics = (node, enabled, containment, plane) => {
	if (!node) return;
	if (!enabled) {
		delete node.dataset.assFitScale;
		delete node.dataset.assFitReason;
		delete node.dataset.assPlane;
		return;
	}
	node.dataset.assFitScale = containment.scale.toFixed(3);
	node.dataset.assFitReason = containment.reason;
	node.dataset.assPlane = `${plane.playResX}x${plane.playResY}:${plane.scaleX.toFixed(3)}x${plane.scaleY.toFixed(3)}`;
};

const useSubtitleCueFit = ({cue, cueTextStyle, diagnosticsEnabled, stageGeometry, stageRef, textRef, signature, controlsVisible = false, controlsRef, controlsOffsetKey = ''}) => {
	const policy = getAssCueContainmentPolicy(cue);
	const avoidControls = controlsVisible && !policy.contain && isSubtitleDialogueCue(cue);
	const latest = useRef(null);
	latest.current = {cue, cueTextStyle, diagnosticsEnabled, stageGeometry, policy};
	const measurementKey = JSON.stringify([
		cue.startTicks, cue.endTicks, signature, policy.contain ? cue.runLines : null, cueTextStyle, diagnosticsEnabled,
		stageGeometry.width, stageGeometry.height, cue.horizontalAlign, cue.placement, policy, avoidControls, controlsOffsetKey
	]);
	useLayoutEffect(() => {
		const node = textRef.current;
		// Child layout effects can run before the stage ref attaches.
		const stage = stageRef.current || node?.closest('[data-subtitle-stage]');
		if (!node || !stage) return undefined;
		const {cue: current, cueTextStyle: style, diagnosticsEnabled: enabled, stageGeometry: geometry, policy: currentPolicy} = latest.current;
		const plane = getAssCoordinatePlane(current, geometry);
		const baseTransform = style.transform || '';
		node.style.transform = baseTransform;
		node.style.transformOrigin = style.transformOrigin || '';
		if (!currentPolicy.contain && !avoidControls) {
			updateCueFitDiagnostics(node, enabled, {scale: 1, reason: currentPolicy.reason}, plane);
			return undefined;
		}
		const anchorX = current.horizontalAlign === 'left' ? 0 : (current.horizontalAlign === 'right' ? 1 : 0.5);
		const anchorY = current.placement === 'top' ? 0 : (current.placement === 'middle' ? 0.5 : 1);
		let frame = 0;
		let disposed = false;
		let observedControls = null;
		let observer = null;
		const measure = () => {
			if (disposed) return;
			node.style.transform = baseTransform;
			frame = window.requestAnimationFrame(() => {
				if (disposed) return;
				const rect = node.getBoundingClientRect();
				if (avoidControls) {
					const controls = controlsRef?.current?.querySelector(current.placement === 'top' ? '[data-player-top-controls]' : '[data-player-bottom-controls]');
					if (controls && controls !== observedControls) {
						observer?.observe(controls);
						observedControls = controls;
					}
					const group = node.closest('[data-subtitle-collision-layer]');
					const groupRect = group?.getBoundingClientRect();
					// The collision box includes margins and is not changed by child translations.
					const cueRect = groupRect ? {
						top: groupRect.top + (Number.parseFloat(window.getComputedStyle(group.firstElementChild).marginTop) || 0),
						bottom: groupRect.bottom - (Number.parseFloat(window.getComputedStyle(group.lastElementChild).marginBottom) || 0)
					} : rect;
					const videoStage = stage.closest('[data-subtitle-stage="video"]') || stage;
					const offset = getSubtitleControlsOffset({cueRect, stageRect: videoStage.getBoundingClientRect(), controlsRect: controls?.getBoundingClientRect(), placement: current.placement});
					node.style.transform = offset ? `translateY(${offset.toFixed(3)}px)` : baseTransform;
					updateCueFitDiagnostics(node, enabled, {scale: 1, reason: offset ? 'controls-avoidance' : currentPolicy.reason}, plane);
					return;
				}
				let bounds = rect;
				const range = document.createRange();
				range.selectNodeContents(node);
				if (typeof range.getBoundingClientRect === 'function') {
					const content = range.getBoundingClientRect();
					if (content.width > 0 && content.height > 0) {
						const left = Math.min(rect.left, content.left);
						const top = Math.min(rect.top, content.top);
						const right = Math.max(rect.right, content.right);
						const bottom = Math.max(rect.bottom, content.bottom);
						bounds = {left, top, right, bottom, width: right - left, height: bottom - top};
					}
				}
				const containment = getAssCueContainment({
					cueRect: bounds, stageRect: stage.getBoundingClientRect(),
					anchorX: (rect.left + rect.width * anchorX - bounds.left) / bounds.width,
					anchorY: (rect.top + rect.height * anchorY - bounds.top) / bounds.height
				});
				node.style.transformOrigin = `${anchorX * 100}% ${anchorY * 100}%`;
				node.style.transform = `translate(${containment.offsetX.toFixed(3)}px, ${containment.offsetY.toFixed(3)}px) scale(${containment.scale.toFixed(6)})`;
				updateCueFitDiagnostics(node, enabled, containment, plane);
			});
		};
		const schedule = () => {
			window.cancelAnimationFrame(frame);
			measure();
		};
		schedule();
		observer = typeof window.ResizeObserver === 'function' ? new window.ResizeObserver(schedule) : null;
		observer?.observe(node);
		observer?.observe(stage);
		const observedGroup = avoidControls && node.closest('[data-subtitle-collision-layer]');
		if (observedGroup) observer?.observe(observedGroup);
		window.addEventListener('resize', schedule);
		document.fonts?.addEventListener?.('loadingdone', schedule);
		document.fonts?.ready?.then(() => {if (!disposed) schedule();});
		return () => {
			disposed = true;
			window.cancelAnimationFrame(frame);
			observer?.disconnect();
			window.removeEventListener('resize', schedule);
			document.fonts?.removeEventListener?.('loadingdone', schedule);
		};
	}, [measurementKey, stageRef, textRef, controlsRef, avoidControls]);
};

export default useSubtitleCueFit;
