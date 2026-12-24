import {useCallback, useEffect, useReducer, useRef, useState} from 'react';

import {getPlaybackErrorMessage, isFatalPlaybackError} from '../../../utils/errorMessages';
import {
	getPlaybackStartTimeoutMs,
	PLAYER_SUBTITLE_STARTUP_TIMEOUT_MS,
	getPlayerStartupState,
	isInterruptedPlaybackStartError
} from '../utils/playerStartupState';
import {isNativePlaybackSourceTokenCurrent} from '../utils/playbackRuntimeContext';
import {applyNativeAudioTrackSelection} from '../../../utils/trackMatching';
import {
	createInitialPlayerLifecycleState,
	playerLifecycleReducer
} from '../utils/playbackLifecycleReducer';
import {describePlaybackStall, describeStreamRequest} from '../utils/playerDiagnostics';
import {observeStartupTimeline} from '../utils/playerStartupTimeline';
import {observePlaybackReveal} from '../utils/playbackReveal';
import {guardNativeResume} from '../utils/nativeResume';
import {prepareNativeAudio} from './nativeAudioPreparation';

export const usePlayerStartupCoordinator = ({
	diagnosticsEnabled = false,
	pendingResumeRef,
	videoRef,
	nativeSourceTokenRef,
	playbackRuntimeContextRef,
	playbackGenerationRef,
	currentSubtitleTrack,
	subtitleRendererPolicy,
	subtitleRendererState,
	exitInProgressRef,
	playbackStartedRef,
	playbackOverrideRef,
	pendingOverrideClearRef,
	startupDeadlineTimerRef,
	reportPlaybackStartedOnce,
	startProgressReporting,
	syncPlayStartupBridge,
	appendPlaybackDiagnostic,
	setLoading,
	setLoadingStatusMessage,
	setPlaying,
	setToastMessage,
	showPlaybackError,
	attemptTranscodeFallback,
	isCurrentTranscoding,
	onSubtitleTimeout,
	onInitialAudioSelectionFallback,
	onAudioTransitionReady,
	onAudioTransitionFailed
}) => {
	const [sourceVersion, setSourceVersion] = useState(0);
	const [awaitingProgress, setAwaitingProgress] = useState(false);
	const [awaitingPicture, setAwaitingPicture] = useState(false);
	const revealRef = useRef(null);
	const clearReveal = useCallback(() => {
		revealRef.current?.cancel();
		revealRef.current = null;
		setAwaitingPicture(false);
	}, []);
	const playRequestedAtRef = useRef(0);
	const [lifecycle, dispatchLifecycle] = useReducer(
		playerLifecycleReducer,
		{generation: playbackGenerationRef.current},
		createInitialPlayerLifecycleState
	);
	const sourceTokenRef = useRef(null);
	const engineReadyRef = useRef(false);
	const progressBaselineRef = useRef(null);
	const releaseResumeRef = useRef(null);
	const timelineRef = useRef(null);
	const targetRef = useRef(null);
	const audioSelectionReadyRef = useRef(true);
	const audioSelectionCleanupRef = useRef(null);
	const pendingAudioPreparationRef = useRef(null);
	const startupGatesReadyRef = useRef(false);
	const startInFlightRef = useRef(false);
	const startAttemptRef = useRef(0);
	const timeoutHandledRef = useRef(false);
	const syncPlayReadyRequestedRef = useRef(false);
	const subtitleDeadlineRef = useRef({key: '', timer: null});
	const subtitleTimeoutCallbackRef = useRef(onSubtitleTimeout);
	const initialAudioFallbackCallbackRef = useRef(onInitialAudioSelectionFallback);
	subtitleTimeoutCallbackRef.current = onSubtitleTimeout;
	initialAudioFallbackCallbackRef.current = onInitialAudioSelectionFallback;
	const setStatus = useCallback((phase, sourceToken = sourceTokenRef.current) => {
		dispatchLifecycle({
			type: 'PHASE_UPDATED',
			generation: sourceToken?.generation ?? playbackGenerationRef.current,
			sourceGeneration: sourceToken?.sourceGeneration ?? null,
			phase
		});
	}, [playbackGenerationRef]);

	const stopTimeline = useCallback((reason, append) => {
		const timeline = timelineRef.current;
		if (!timeline) return;
		timelineRef.current = null;
		timeline.cancel();
		if (!reason) return;
		append?.({
			scope: 'startup', stage: 'native-timeline', status: reason === 'confirmed' ? 'ok' : 'failed',
			reason, message: timeline.describe()
		});
	}, []);

	useEffect(() => {
		if (!diagnosticsEnabled) stopTimeline();
	}, [diagnosticsEnabled, stopTimeline]);

	const clearStartupDeadline = useCallback(() => {
		releaseResumeRef.current?.(false);
		releaseResumeRef.current = null;
		stopTimeline();
		if (startupDeadlineTimerRef.current) {
			clearTimeout(startupDeadlineTimerRef.current);
			startupDeadlineTimerRef.current = null;
		}
	}, [startupDeadlineTimerRef, stopTimeline]);

	const clearSubtitleDeadline = useCallback(() => {
		if (subtitleDeadlineRef.current.timer) {
			clearTimeout(subtitleDeadlineRef.current.timer);
		}
		subtitleDeadlineRef.current = {key: '', timer: null};
	}, []);

	const clearAudioSelectionGate = useCallback(() => {
		pendingAudioPreparationRef.current = null;
		audioSelectionCleanupRef.current?.();
		audioSelectionCleanupRef.current = null;
	}, []);

	const isTokenCurrent = useCallback((sourceToken = sourceTokenRef.current) => (
		isNativePlaybackSourceTokenCurrent({
			sourceToken,
			activeSourceToken: nativeSourceTokenRef.current,
			activeRuntimeContext: playbackRuntimeContextRef.current,
			generation: playbackGenerationRef.current,
			exitInProgress: exitInProgressRef.current
		})
	), [
		exitInProgressRef,
		nativeSourceTokenRef,
		playbackGenerationRef,
		playbackRuntimeContextRef
	]);

	const invalidatePlaybackSource = useCallback(() => {
		if (pendingResumeRef) pendingResumeRef.current = null;
		setAwaitingProgress(false);
		clearReveal();
		const invalidatedToken = sourceTokenRef.current;
		if (invalidatedToken) {
			dispatchLifecycle({
				type: 'SOURCE_INVALIDATED',
				generation: invalidatedToken.generation,
				sourceGeneration: invalidatedToken.sourceGeneration
			});
		}
		startAttemptRef.current += 1;
		startInFlightRef.current = false;
		sourceTokenRef.current = null;
		engineReadyRef.current = false;
		audioSelectionReadyRef.current = true;
		startupGatesReadyRef.current = false;
		clearStartupDeadline();
		clearSubtitleDeadline();
		clearAudioSelectionGate();
		setSourceVersion((current) => current + 1);
	}, [clearAudioSelectionGate, clearReveal, clearStartupDeadline, clearSubtitleDeadline, pendingResumeRef]);

	const registerPlaybackSource = useCallback((sourceToken, {engineReady = true} = {}) => {
		if (!sourceToken || exitInProgressRef.current) return false;
		dispatchLifecycle({type: 'GENERATION_ALLOCATED', generation: sourceToken.generation});
		clearReveal();
		sourceTokenRef.current = sourceToken;
		engineReadyRef.current = engineReady === true;
		clearAudioSelectionGate();
		const requiresAudioSelection = sourceToken.runtimeContext?.requiresInitialNativeAudioSelection === true &&
			sourceToken.engine !== 'hls.js';
		const audioTransition = sourceToken.runtimeContext?.audioTransition || null;
		const runtimeResume = Number.isFinite(sourceToken.runtimeResumeSeconds);
		const requiresTransitionRestore = !runtimeResume && Boolean(audioTransition?.id) &&
			Number.isFinite(Number(audioTransition?.seekSeconds));
		audioSelectionReadyRef.current = !(requiresAudioSelection || requiresTransitionRestore || runtimeResume);
		dispatchLifecycle({
			type: 'SOURCE_ATTACHED',
			generation: sourceToken.generation,
			sourceGeneration: sourceToken.sourceGeneration,
			engineReady,
			audioSelectionReady: audioSelectionReadyRef.current,
			subtitleReady: false
		});
		startupGatesReadyRef.current = false;
		startAttemptRef.current += 1;
		startInFlightRef.current = false;
		timeoutHandledRef.current = false;
		syncPlayReadyRequestedRef.current = false;
		playbackStartedRef.current = false;
		clearStartupDeadline();
		clearSubtitleDeadline();
		progressBaselineRef.current = null;
		const context = sourceToken.runtimeContext;
		const targetSeconds = sourceToken.runtimeResumeSeconds ??
			(requiresTransitionRestore ? Number(audioTransition.seekSeconds) : context?.resumeSeconds);
		// A replacement element can report zero before metadata, even without a native audio gate.
		if (pendingResumeRef) pendingResumeRef.current = Number.isFinite(targetSeconds) && targetSeconds > 0 ? targetSeconds : null;
		setAwaitingProgress(false);
		if (!audioSelectionReadyRef.current) {
			const verifyResume = requiresAudioSelection && targetSeconds > 0;
			const prepare = () => prepareNativeAudio({
				sourceToken,
				requiresAudioSelection,
				targetSeconds,
				isCurrent: isTokenCurrent,
				complete: (ready, reason, message) => {
					appendPlaybackDiagnostic?.({
						scope: 'audio-track',
						stage: runtimeResume ? 'runtime-hls-restore' : (requiresTransitionRestore ? 'transition-source-restore' : 'initial-native-selection'),
						status: ready ? (requiresTransitionRestore ? 'ready' : 'applied') : 'failed',
						reason,
						message
					});
					if (!ready) {
						if (runtimeResume) {
							showPlaybackError('Could not resume the stalled stream. Retry or go back.', {detachMedia: true});
							return;
						}
						const fallback = requiresTransitionRestore
							? onAudioTransitionFailed?.(sourceToken, reason)
							: initialAudioFallbackCallbackRef.current?.({
								sourceToken, reason, resumeSeconds: targetSeconds, audioStreamIndex: context.selectedAudioTrack,
								subtitleStreamIndex: context.selectedSubtitleTrack
							});
						Promise.resolve(fallback).catch(() => undefined);
						return;
					}
					if (verifyResume) {
						targetRef.current = targetSeconds;
						progressBaselineRef.current = sourceToken.video.currentTime;
					}
					audioSelectionReadyRef.current = true;
					dispatchLifecycle({
						type: 'AUDIO_GATE_READY',
						generation: sourceToken.generation,
						sourceGeneration: sourceToken.sourceGeneration
					});
					setSourceVersion((current) => current + 1);
				}
			});
			// HLS.js owns bootstrap until its first fragment. Do not race it with a metadata timer.
			if (engineReady) audioSelectionCleanupRef.current = prepare();
			else pendingAudioPreparationRef.current = prepare;
		}
		setStatus(engineReady ? 'waiting-subtitles' : 'waiting-engine');
		setSourceVersion((current) => current + 1);
		appendPlaybackDiagnostic?.({
			scope: 'startup',
			stage: 'source-assigned',
			status: engineReady ? 'ready' : 'pending',
			reason: sourceToken.engine,
			message: `Playback source generation ${sourceToken.sourceGeneration || sourceToken.generation} is attached. ` +
				(diagnosticsEnabled && sourceToken.playMethod !== 'DirectPlay' ? describeStreamRequest(sourceToken) : '')
		});
		return true;
	}, [
		appendPlaybackDiagnostic,
		clearAudioSelectionGate,
		clearReveal,
		diagnosticsEnabled,
		pendingResumeRef,
		clearStartupDeadline,
		clearSubtitleDeadline,
		exitInProgressRef,
		isTokenCurrent,
		onAudioTransitionFailed,
		playbackStartedRef,
		showPlaybackError,
		setStatus
	]);

	const reportPlaybackEngineReady = useCallback((
		sourceToken = sourceTokenRef.current,
		signal = 'engine-ready'
	) => {
		if (!isTokenCurrent(sourceToken) || engineReadyRef.current) return false;
		engineReadyRef.current = true;
		if (pendingAudioPreparationRef.current) {
			audioSelectionCleanupRef.current = pendingAudioPreparationRef.current();
			pendingAudioPreparationRef.current = null;
		}
		dispatchLifecycle({
			type: 'ENGINE_READY',
			generation: sourceToken.generation,
			sourceGeneration: sourceToken.sourceGeneration
		});
		appendPlaybackDiagnostic?.({
			scope: 'startup',
			stage: 'engine-ready',
			status: 'ready',
			reason: signal,
			message: `Playback engine ${sourceToken.engine} is ready for source generation ${sourceToken.sourceGeneration || sourceToken.generation}.`
		});
		setSourceVersion((current) => current + 1);
		return true;
	}, [appendPlaybackDiagnostic, isTokenCurrent]);

	const commitPlaybackStarted = useCallback((signal = 'unknown', sourceToken = sourceTokenRef.current) => {
		if (
			!isTokenCurrent(sourceToken) ||
			!engineReadyRef.current ||
			!startInFlightRef.current ||
			playbackStartedRef.current
		) return false;
		const context = sourceToken.runtimeContext;
		if (progressBaselineRef.current !== null && signal === 'playing-event' &&
			!sourceToken.video.paused && !sourceToken.video.seeking) {
			setAwaitingProgress(true);
			appendPlaybackDiagnostic?.({
				scope: 'startup', stage: 'verifying-position', status: 'pending', reason: signal,
				message: `audio=${context.selectedAudioTrack} playElapsedMs=${Date.now() - playRequestedAtRef.current}`
			});
		}
		if (progressBaselineRef.current !== null && (
			signal !== 'timeline-progress' || sourceToken.video.seeking ||
			sourceToken.video.currentTime - progressBaselineRef.current < 0.25
		)) return false;
		if (context?.requiresInitialNativeAudioSelection && sourceToken.engine !== 'hls.js') {
			const result = applyNativeAudioTrackSelection({
				video: sourceToken.video,
				mediaTracks: context.mediaSourceData.MediaStreams.filter((stream) => stream.Type === 'Audio'),
				selectedTrackIndex: context.selectedAudioTrack
			});
			if (!result.applied) {
				setAwaitingProgress(false);
				startInFlightRef.current = false;
				clearStartupDeadline();
				sourceToken.video.pause();
				const reason = 'native-track-verification-failed';
				if (!onAudioTransitionFailed?.(sourceToken, reason)) {
					initialAudioFallbackCallbackRef.current?.({
						sourceToken, reason, resumeSeconds: context.resumeSeconds,
						audioStreamIndex: context.selectedAudioTrack,
						subtitleStreamIndex: context.selectedSubtitleTrack
					});
				}
				return false;
			}
		}
		playbackStartedRef.current = true;
		if (pendingResumeRef) pendingResumeRef.current = null;
		releaseResumeRef.current?.(true);
		releaseResumeRef.current = null;
		stopTimeline('confirmed', appendPlaybackDiagnostic);
		setAwaitingProgress(false);
		startInFlightRef.current = false;
		clearStartupDeadline();
		clearSubtitleDeadline();
		dispatchLifecycle({
			type: 'PLAY_CONFIRMED',
			generation: sourceToken.generation,
			sourceGeneration: sourceToken.sourceGeneration
		});
		if (revealRef.current) {
			setAwaitingPicture(true);
			revealRef.current.confirm();
		}
		setLoading(false);
		setPlaying(true);
		if (pendingOverrideClearRef.current) {
			playbackOverrideRef.current = null;
			pendingOverrideClearRef.current = false;
		}
		appendPlaybackDiagnostic?.({
			scope: 'startup',
			stage: 'confirmed',
			status: 'ready',
			reason: signal,
			message: `Playback startup confirmed by ${signal}. audio=${context.selectedAudioTrack} paused=${sourceToken.video.paused} playElapsedMs=${Date.now() - playRequestedAtRef.current} elapsedMs=${Date.now() - sourceToken.attachedAtEpochMs}`
		});
		reportPlaybackStartedOnce();
		startProgressReporting();
		onAudioTransitionReady?.(sourceToken, {started: true});
		return true;
	}, [
		appendPlaybackDiagnostic,
		clearStartupDeadline,
		clearSubtitleDeadline,
		isTokenCurrent,
		pendingOverrideClearRef,
		pendingResumeRef,
		playbackOverrideRef,
		playbackStartedRef,
		reportPlaybackStartedOnce,
		setLoading,
		setPlaying,
		startProgressReporting,
		stopTimeline,
		onAudioTransitionFailed,
		onAudioTransitionReady
	]);

	const attemptSafeTranscodeFallback = useCallback(async (reason) => {
		try {
			return await attemptTranscodeFallback(reason);
		} catch {
			appendPlaybackDiagnostic?.({
				scope: 'startup',
				stage: 'transcode-fallback',
				status: 'failed',
				reason: 'request-failed',
				message: 'The server transcoding retry could not be started.'
			});
			return false;
		}
	}, [appendPlaybackDiagnostic, attemptTranscodeFallback]);

	const handleStartupTimeout = useCallback(async (sourceToken, startAttempt, rollback = false) => {
		if (
			startAttemptRef.current !== startAttempt ||
			!startInFlightRef.current ||
			playbackStartedRef.current ||
			!isTokenCurrent(sourceToken)
		) return false;
		startupGatesReadyRef.current = false;
		startInFlightRef.current = false;
		const reason = rollback ? 'native-position-rollback' : 'startup-no-progress';
		stopTimeline(rollback ? reason : 'timeout', appendPlaybackDiagnostic);
		clearStartupDeadline();
		const nativeStall = progressBaselineRef.current !== null && sourceToken.runtimeContext.dynamicRange?.id === 'SDR';
		if (progressBaselineRef.current !== null) audioSelectionReadyRef.current = false;
		setStatus('timed-out');
		appendPlaybackDiagnostic?.({
			scope: 'startup',
			stage: rollback ? 'position-restore' : 'timeout',
			status: 'failed',
			reason,
			message: `playElapsedMs=${Date.now() - playRequestedAtRef.current} ` +
				describePlaybackStall(sourceToken.video, progressBaselineRef.current, sourceToken)
		});
		if (await onAudioTransitionFailed?.(sourceToken, nativeStall ? 'native-audio-stalled' : 'startup-no-progress')) return true;
		if (!isTokenCurrent(sourceToken) || startAttemptRef.current !== startAttempt) return false;
		if (!isCurrentTranscoding) {
			const didFallback = await attemptSafeTranscodeFallback(reason);
			if (didFallback || !isTokenCurrent(sourceToken)) return didFallback;
		}
		showPlaybackError(
			'The media did not begin loading or playing. Please retry or go back.',
			{detachMedia: true}
		);
		return false;
	}, [
		appendPlaybackDiagnostic,
		attemptSafeTranscodeFallback,
		clearStartupDeadline,
		isCurrentTranscoding,
		isTokenCurrent,
		playbackStartedRef,
		showPlaybackError,
		onAudioTransitionFailed,
		stopTimeline,
		setStatus
	]);

	const requestPlaybackStart = useCallback(async () => {
		const sourceToken = sourceTokenRef.current;
		if (
			!isTokenCurrent(sourceToken) ||
			!engineReadyRef.current ||
			!startupGatesReadyRef.current ||
			playbackStartedRef.current ||
			startInFlightRef.current
		) return false;
		const video = sourceToken.video || videoRef.current;
		if (!video) return false;
		// A paused replacement can be manually repositioned before its first Play.
		if (sourceToken.runtimeContext?.audioTransition?.startPaused && progressBaselineRef.current !== null) {
			if (video.seeking || video.currentTime !== progressBaselineRef.current) {
				progressBaselineRef.current = null;
			}
			if (pendingResumeRef) pendingResumeRef.current = progressBaselineRef.current === null ? null : targetRef.current;
		}
		startInFlightRef.current = true;
		const startAttempt = ++startAttemptRef.current;
		dispatchLifecycle({
			type: 'PLAY_REQUESTED',
			generation: sourceToken.generation,
			sourceGeneration: sourceToken.sourceGeneration
		});
		setLoading(true);
		setLoadingStatusMessage('Starting playback...');
		playRequestedAtRef.current = Date.now();
		appendPlaybackDiagnostic?.({
			scope: 'startup',
			stage: 'play-request',
			status: 'requested',
			reason: sourceToken.playMethod,
			message: 'Requesting playback without waiting for canplay.'
		});
		clearStartupDeadline();
		clearReveal();
		if (progressBaselineRef.current === null && !syncPlayStartupBridge?.shouldBlockAutomaticStart()) {
			const current = () => isTokenCurrent(sourceToken) && startAttemptRef.current === startAttempt;
			revealRef.current = observePlaybackReveal(video, () => {
				if (current()) clearReveal();
			}, () => {
				if (!current()) return;
				clearReveal();
				showPlaybackError('Playback did not advance. Retry or go back.', {detachMedia: true});
			}, (stage, reason) => {
				if (!diagnosticsEnabled || !current()) return;
				appendPlaybackDiagnostic?.({
					scope: 'startup', stage, status: 'ready', reason: reason || sourceToken.engine,
					message: `playElapsedMs=${Date.now() - playRequestedAtRef.current} position=${video.currentTime}`
				});
			});
		}
		if (diagnosticsEnabled && progressBaselineRef.current !== null) {
			timelineRef.current = observeStartupTimeline(video, targetRef.current, progressBaselineRef.current);
		}
		const recover = (rollback) => {
			clearReveal();
			handleStartupTimeout(sourceToken, startAttempt, rollback).catch(() => {
				if (!isTokenCurrent(sourceToken)) return;
				setStatus('failed');
				showPlaybackError(
					'The media did not begin loading or playing. Please retry or go back.',
					{detachMedia: true}
				);
			});
		};
		if (progressBaselineRef.current !== null && sourceToken.playMethod === 'DirectPlay' &&
			!syncPlayStartupBridge?.shouldBlockAutomaticStart()) {
			setAwaitingProgress(true);
			releaseResumeRef.current = guardNativeResume(video, targetRef.current, () => {
				if (sourceToken.runtimeContext.dynamicRange?.id === 'SDR') recover(true);
			});
		}
		startupDeadlineTimerRef.current = setTimeout(() => recover(false), getPlaybackStartTimeoutMs(sourceToken));

		try {
			await video.play();
			if (startAttemptRef.current !== startAttempt) return false;
			return commitPlaybackStarted('play-promise', sourceToken);
		} catch (playError) {
			if (
				!startInFlightRef.current ||
				startAttemptRef.current !== startAttempt ||
				playbackStartedRef.current ||
				!isTokenCurrent(sourceToken) ||
				isInterruptedPlaybackStartError(playError)
			) return false;
			clearReveal();
			clearStartupDeadline();
			startInFlightRef.current = false;
			setAwaitingProgress(false);
			const errorMessage = getPlaybackErrorMessage(playError, 'Playback failed to start');
			if (await onAudioTransitionFailed?.(sourceToken, errorMessage)) return false;
			if (isFatalPlaybackError(playError) && !isCurrentTranscoding) {
				const didFallback = await attemptSafeTranscodeFallback(errorMessage);
				if (didFallback || !isTokenCurrent(sourceToken)) return false;
			}
			if (isFatalPlaybackError(playError)) {
				setStatus('failed');
				showPlaybackError(errorMessage, {detachMedia: true});
			} else {
				setToastMessage('Playback failed to start. Press Play/Retry.');
			}
			return false;
		}
	}, [
		appendPlaybackDiagnostic,
		attemptSafeTranscodeFallback,
		clearStartupDeadline,
		clearReveal,
		commitPlaybackStarted,
		diagnosticsEnabled,
		handleStartupTimeout,
		pendingResumeRef,
		syncPlayStartupBridge,
		isCurrentTranscoding,
		isTokenCurrent,
		playbackStartedRef,
		setLoading,
		setLoadingStatusMessage,
		setToastMessage,
		setStatus,
		showPlaybackError,
		startupDeadlineTimerRef,
		videoRef,
		onAudioTransitionFailed
	]);

	const reportPlaybackEvidence = useCallback((signal, sourceToken = sourceTokenRef.current) => (
		commitPlaybackStarted(signal, sourceToken)
	), [commitPlaybackStarted]);

	const getSubtitleDeadlineKey = useCallback((sourceToken, selectedTrack) => {
		if (!sourceToken || !Number.isInteger(selectedTrack) || selectedTrack < 0) return '';
		return [
			sourceToken.generation,
			sourceToken.sourceGeneration,
			sourceToken.itemId,
			sourceToken.mediaSourceId,
			selectedTrack
		].join(':');
	}, []);

	const getSubtitleStartupContext = useCallback((sourceToken) => {
		const runtimeContext = Number.isFinite(sourceToken?.runtimeResumeSeconds) ? null : sourceToken?.runtimeContext;
		const selectedTrack = Number.isInteger(runtimeContext?.selectedSubtitleTrack)
			? runtimeContext.selectedSubtitleTrack
			: currentSubtitleTrack;
		const policy = runtimeContext?.subtitlePolicy || subtitleRendererPolicy;
		const expectedRendererKey = (
			runtimeContext?.itemId &&
			runtimeContext?.mediaSourceId &&
			Number.isInteger(selectedTrack) &&
			selectedTrack >= 0
		)
			? `${runtimeContext.itemId}:${runtimeContext.mediaSourceId}:${runtimeContext.generation}:${selectedTrack}`
			: '';
		const readyRendererKey = String(subtitleRendererState?.debug?.cacheKey || '');
		return {
			selectedTrack,
			policy,
			readyForSource: !expectedRendererKey || readyRendererKey === expectedRendererKey
		};
	}, [
		currentSubtitleTrack,
		subtitleRendererPolicy,
		subtitleRendererState?.debug?.cacheKey
	]);

	useEffect(() => {
		if (!syncPlayStartupBridge) return undefined;
		return syncPlayStartupBridge.registerStartupHandler(requestPlaybackStart);
	}, [requestPlaybackStart, syncPlayStartupBridge]);

	useEffect(() => {
		const sourceToken = sourceTokenRef.current;
		if (!isTokenCurrent(sourceToken) || playbackStartedRef.current || startInFlightRef.current) {
			return undefined;
		}
		const subtitleStartup = getSubtitleStartupContext(sourceToken);
		dispatchLifecycle({
			type: 'SUBTITLE_GATE_UPDATED',
			generation: sourceToken.generation,
			sourceGeneration: sourceToken.sourceGeneration,
			status: subtitleRendererState?.status || 'ready',
			readyForSource: subtitleStartup.readyForSource
		});
		const nextStatus = getPlayerStartupState({
			sourceAttached: true,
			engineReady: engineReadyRef.current,
			audioSelectionReady: audioSelectionReadyRef.current,
			currentSubtitleTrack: subtitleStartup.selectedTrack,
			subtitleRendererPolicy: subtitleStartup.policy,
			subtitleRendererStatus: subtitleRendererState?.status,
			subtitleRendererReadyForSource: subtitleStartup.readyForSource
		});
		startupGatesReadyRef.current = nextStatus === 'starting';
		setStatus(nextStatus);

		if (nextStatus === 'waiting-engine') {
			setLoading(true);
			setLoadingStatusMessage(
				sourceToken.serverBurnIn
					? 'Preparing server subtitle transcode...'
					: 'Preparing video stream...'
			);
			return undefined;
		}

		if (nextStatus === 'waiting-subtitles') {
			setLoading(true);
			setLoadingStatusMessage('Preparing subtitles...');
			return undefined;
		}

		if (nextStatus === 'waiting-audio') {
			setLoading(true);
			setLoadingStatusMessage('Preparing selected audio...');
			return undefined;
		}

		if (nextStatus !== 'starting') return undefined;
		if (syncPlayStartupBridge?.shouldBlockAutomaticStart()) {
			dispatchLifecycle({
				type: 'SYNCPLAY_WAITING',
				generation: sourceToken.generation,
				sourceGeneration: sourceToken.sourceGeneration
			});
			setStatus('waiting-syncplay');
			setLoading(true);
			setLoadingStatusMessage('Waiting for SyncPlay...');
			if (!syncPlayReadyRequestedRef.current) {
				syncPlayReadyRequestedRef.current = true;
				Promise.resolve(syncPlayStartupBridge.reportVideoReady()).then((ready) => {
					if (!isTokenCurrent(sourceToken)) return;
					if (!ready) {
						syncPlayReadyRequestedRef.current = false;
						return;
					}
					if (
						sourceToken.runtimeContext?.audioTransition?.id &&
						pendingOverrideClearRef.current
					) {
						playbackOverrideRef.current = null;
						pendingOverrideClearRef.current = false;
					}
					onAudioTransitionReady?.(sourceToken, {
						started: false,
						syncPlayReady: true
					});
				}).catch(() => {
					syncPlayReadyRequestedRef.current = false;
				});
			}
			return undefined;
		}
		if (!Number.isFinite(sourceToken.runtimeResumeSeconds) && sourceToken.runtimeContext?.audioTransition?.startPaused === true) {
			if (pendingResumeRef) pendingResumeRef.current = null;
			dispatchLifecycle({
				type: 'AUDIO_TRANSITION_READY',
				generation: sourceToken.generation,
				sourceGeneration: sourceToken.sourceGeneration,
				started: false
			});
			setStatus('started');
			setLoading(false);
			setPlaying(false);
			if (pendingOverrideClearRef.current) {
				playbackOverrideRef.current = null;
				pendingOverrideClearRef.current = false;
			}
			onAudioTransitionReady?.(sourceToken, {started: false});
			return undefined;
		}
		requestPlaybackStart();
		return undefined;
	}, [
		getSubtitleStartupContext,
		isTokenCurrent,
		onSubtitleTimeout,
		playbackStartedRef,
		playbackOverrideRef,
		pendingOverrideClearRef,
		pendingResumeRef,
		requestPlaybackStart,
		setLoading,
		setLoadingStatusMessage,
		setPlaying,
		sourceVersion,
		subtitleRendererState?.status,
		syncPlayStartupBridge,
		onAudioTransitionReady,
		setStatus
	]);

	useEffect(() => {
		const sourceToken = sourceTokenRef.current;
		const subtitleStartup = getSubtitleStartupContext(sourceToken);
		const subtitleGateState = getPlayerStartupState({
			sourceAttached: true,
			engineReady: true,
			currentSubtitleTrack: subtitleStartup.selectedTrack,
			subtitleRendererPolicy: subtitleStartup.policy,
			subtitleRendererStatus: subtitleRendererState?.status,
			subtitleRendererReadyForSource: subtitleStartup.readyForSource
		});
		if (
			!isTokenCurrent(sourceToken) ||
			subtitleGateState !== 'waiting-subtitles' ||
			playbackStartedRef.current ||
			timeoutHandledRef.current
		) {
			clearSubtitleDeadline();
			return undefined;
		}
		const deadlineKey = getSubtitleDeadlineKey(sourceToken, subtitleStartup.selectedTrack);
		if (
			subtitleDeadlineRef.current.key === deadlineKey &&
			subtitleDeadlineRef.current.timer
		) {
			return undefined;
		}
		clearSubtitleDeadline();
		const timeoutId = setTimeout(() => {
			if (subtitleDeadlineRef.current.key !== deadlineKey) return;
			subtitleDeadlineRef.current = {key: '', timer: null};
			if (
				!isTokenCurrent(sourceToken) ||
				playbackStartedRef.current ||
				timeoutHandledRef.current
			) return;
			timeoutHandledRef.current = true;
			setStatus('timed-out');
			Promise.resolve(subtitleTimeoutCallbackRef.current?.()).catch((error) => {
				console.warn('Failed to apply subtitle startup timeout fallback:', error);
			});
		}, PLAYER_SUBTITLE_STARTUP_TIMEOUT_MS);
		subtitleDeadlineRef.current = {key: deadlineKey, timer: timeoutId};
		return undefined;
	}, [
		clearSubtitleDeadline,
		getSubtitleDeadlineKey,
		getSubtitleStartupContext,
		isTokenCurrent,
		playbackStartedRef,
		sourceVersion,
		subtitleRendererState?.status,
		setStatus
	]);

	useEffect(() => () => {
		revealRef.current?.cancel();
		startAttemptRef.current += 1;
		clearStartupDeadline();
		clearSubtitleDeadline();
		clearAudioSelectionGate();
	}, [clearAudioSelectionGate, clearStartupDeadline, clearSubtitleDeadline]);

	return {
		status: lifecycle.phase,
		awaitingPicture,
		awaitingProgress,
		registerPlaybackSource,
		invalidatePlaybackSource,
		reportPlaybackEngineReady,
		reportPlaybackEvidence,
		requestPlaybackStart
	};
};
