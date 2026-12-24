import {useCallback} from 'react';
import Spotlight from '@enact/spotlight';

import {JELLYFIN_TICKS_PER_SECOND} from '../../../constants/time';
import {cancelVideoMountAdmission} from '../utils/playerVideoLoaderHelpers';

export const usePlayerCoreControls = ({
	pendingResumeRef,
	skipOverlayFocusAllowedRef,
	item,
	lastProgressRef,
	videoRef,
	playbackSessionRef,
	startupDeadlineTimerRef,
	videoMountRetryTimerRef,
	detachPlaybackSource,
	stopProgressReporting,
	reportPlaybackStopped,
	skipFocusRetryTimerRef,
	skipButtonRef,
	skipOverlayRef,
	playPauseButtonRef
}) => {
	const clearStartupDeadline = useCallback(() => {
		if (startupDeadlineTimerRef.current) {
			clearTimeout(startupDeadlineTimerRef.current);
			startupDeadlineTimerRef.current = null;
		}
	}, [startupDeadlineTimerRef]);

	const focusSkipOverlayAction = useCallback(() => {
		if (skipFocusRetryTimerRef.current) {
			clearTimeout(skipFocusRetryTimerRef.current);
			skipFocusRetryTimerRef.current = null;
		}

		let attempts = 0;
		const maxAttempts = 10;
		const tryFocus = () => {
			if (skipOverlayFocusAllowedRef && !skipOverlayFocusAllowedRef.current) return;
			Spotlight.focus('skip-overlay-action');
			const target = skipButtonRef.current?.nodeRef?.current || skipButtonRef.current;
			if (target?.focus) {
				target.focus({preventScroll: true});
			}
			const active = document.activeElement;
			const focused = !!(active && skipOverlayRef.current && skipOverlayRef.current.contains(active));
			if (!focused && attempts < maxAttempts) {
				attempts += 1;
				skipFocusRetryTimerRef.current = setTimeout(tryFocus, 40);
			} else {
				skipFocusRetryTimerRef.current = null;
			}
		};
		tryFocus();
	}, [skipButtonRef, skipFocusRetryTimerRef, skipOverlayRef, skipOverlayFocusAllowedRef]);

	const focusPlayerWakeAction = useCallback(({preferSkip = false} = {}) => {
		if (preferSkip) {
			focusSkipOverlayAction();
			return;
		}
		if (skipFocusRetryTimerRef.current) {
			clearTimeout(skipFocusRetryTimerRef.current);
			skipFocusRetryTimerRef.current = null;
		}

		let attempts = 0;
		const maxAttempts = 10;
		const tryFocus = () => {
			Spotlight.focus('player-primary-playback-action');
			const target = playPauseButtonRef.current?.nodeRef?.current || playPauseButtonRef.current;
			target?.focus?.({preventScroll: true});
			const focused = target && (
				document.activeElement === target || target.contains?.(document.activeElement)
			);
			if (!focused && attempts < maxAttempts) {
				attempts += 1;
				skipFocusRetryTimerRef.current = setTimeout(tryFocus, 40);
			} else {
				skipFocusRetryTimerRef.current = null;
			}
		};
		tryFocus();
	}, [focusSkipOverlayAction, playPauseButtonRef, skipFocusRetryTimerRef]);

	const handleStop = useCallback(async ({positionSeconds, waitForReport = false} = {}) => {
		cancelVideoMountAdmission(videoMountRetryTimerRef);
		stopProgressReporting();
		clearStartupDeadline();
		// Back and effect cleanup can both stop the same source. Snapshot it before detach.
		let stopReport;
		if (item && playbackSessionRef.current) {
			const time = positionSeconds ?? pendingResumeRef?.current ?? videoRef.current?.currentTime ?? lastProgressRef.current.time;
			const positionTicks = Math.floor(Math.max(0, Number(time) || 0) * JELLYFIN_TICKS_PER_SECOND);
			stopReport = reportPlaybackStopped({positionTicks});
			playbackSessionRef.current = null;
		}
		detachPlaybackSource?.({
			clearRuntimeContext: true,
			resetVideo: true,
			reason: 'player-stop'
		});
		if (waitForReport) await stopReport;
	}, [
		clearStartupDeadline,
		detachPlaybackSource,
		pendingResumeRef,
		item,
		lastProgressRef,
		playbackSessionRef,
		reportPlaybackStopped,
		stopProgressReporting,
		videoMountRetryTimerRef,
		videoRef
	]);

	return {
		clearStartupDeadline,
		focusPlayerWakeAction,
		focusSkipOverlayAction,
		handleStop
	};
};
