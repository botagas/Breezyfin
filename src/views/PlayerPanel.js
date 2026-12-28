import {getSkipPromptPresentation} from './player-panel/utils/skipPromptPresentation';
import {useCallback, useEffect, useRef, useState} from 'react';
import {Panel} from '../components/BreezyPanels';
import jellyfinService from '../services/jellyfinService';
import {
	getPlayerBackdropCandidates,
	getPlayerTrackLabel,
	getSkipSegmentLabel
} from './player-panel/utils/playerPanelHelpers';
import {usePanelBackHandler} from '../hooks/usePanelBackHandler';
import {usePlayerKeyboardShortcuts} from './player-panel/hooks/usePlayerKeyboardShortcuts';
import {usePlayerLifecycleEffects} from './player-panel/hooks/usePlayerLifecycleEffects';
import {useTrackPreferences} from '../hooks/useTrackPreferences';
import {getTrackPreferenceScopeId} from '../utils/trackPreferences';
import {useToastMessage} from '../hooks/useToastMessage';
import {PLAYER_PANEL_TOAST_CONFIG} from '../constants/toast';
import {usePlayerRecoveryHandlers} from './player-panel/hooks/usePlayerRecoveryHandlers';
import {usePlayerVideoLoader} from './player-panel/hooks/usePlayerVideoLoader';
import {usePlayerSkipOverlayState} from './player-panel/hooks/usePlayerSkipOverlayState';
import {usePlayerSeekAndTrackSwitching} from './player-panel/hooks/usePlayerSeekAndTrackSwitching';
import {usePlayerPlaybackCommands} from './player-panel/hooks/usePlayerPlaybackCommands';
import {usePlayerDisclosures} from './player-panel/hooks/usePlayerDisclosures';
import {usePlayerEpisodeProgress} from './player-panel/hooks/usePlayerEpisodeProgress';
import {usePlayerEpisodeAndSurfaceHandlers} from './player-panel/hooks/usePlayerEpisodeAndSurfaceHandlers';
import {usePlayerCoreControls} from './player-panel/hooks/usePlayerCoreControls';
import {usePlayerBackNavigation} from './player-panel/hooks/usePlayerBackNavigation';
import {usePlayerMediaEventHandlers} from './player-panel/hooks/usePlayerMediaEventHandlers';
import {usePlayerVisibilitySync} from './player-panel/hooks/usePlayerVisibilitySync';
import {usePlayerPlaybackContext} from './player-panel/hooks/usePlayerPlaybackContext';
import {usePlayerTrackPopupHandlers} from './player-panel/hooks/usePlayerTrackPopupHandlers';
import {usePlayerSubtitleRenderer} from './player-panel/hooks/usePlayerSubtitleRenderer';
import {usePlayerStartupCoordinator} from './player-panel/hooks/usePlayerStartupCoordinator';
import {usePlayerSourcePipeline} from './player-panel/hooks/usePlayerSourcePipeline';
import {usePlayerAudioTransition} from './player-panel/hooks/usePlayerAudioTransition';
import {usePlayerPlaybackReporter} from './player-panel/hooks/usePlayerPlaybackReporter';
import {usePlayerInteractionReveal} from './player-panel/hooks/usePlayerInteractionReveal';
import {usePlayerPlaybackDecision} from './player-panel/hooks/usePlayerPlaybackDecision';
import {usePlayerPausedScreensaver} from './player-panel/hooks/usePlayerPausedScreensaver';
import {usePlayerRuntimeDiagnostics} from './player-panel/hooks/usePlayerRuntimeDiagnostics';
import {usePlayerGroupSessions} from './player-panel/hooks/usePlayerGroupSessions';
import {buildPlaybackOverride, resolveVideoSeekSeconds} from './player-panel/utils/playbackOverride';
import {createSyncPlayStartupBridge} from './player-panel/utils/syncPlayStartupBridge';
import {createPlaybackRuntimeContext} from './player-panel/utils/playbackRuntimeContext';
import {needsNativeAudioSelection} from './player-panel/utils/playerVideoLoaderHelpers';
import {createPlaybackGenerationAllocator} from './player-panel/utils/playbackGeneration';
import {createPlaybackRecoveryLedger, PLAYBACK_RECOVERY_KEYS} from './player-panel/utils/playbackRecoveryLedger';
import {useBreezyfinSettingsSync} from '../hooks/useBreezyfinSettingsSync';
import {readBreezyfinSettings} from '../utils/settingsStorage';
import {normalizeScreensaverTimeoutMinutes} from '../utils/screensaver';
import PlayerPanelContent from './player-panel/components/PlayerPanelContent';
import {
	HLS_PLAYER_CONFIG,
	MAX_HLS_MEDIA_RECOVERY_ATTEMPTS,
	MAX_HLS_NETWORK_RECOVERY_ATTEMPTS,
	MAX_PLAY_SESSION_REBUILD_ATTEMPTS
} from './player-panel/constants';

const getPreviewItem = itemId => jellyfinService.getItem(itemId, {includeTrickplay: true});

const PlayerPanel = ({
	item,
	playbackOptions,
	onBack,
	onPlay,
	isActive = false,
	diagnosticsEnabled = false,
	requestedControlsVisible,
	onControlsVisibilityChange,
	registerBackHandler,
	...rest
}) => {
	const [extendedDebugOverlayEnabled, setExtendedDebugOverlayEnabled] = useState(
		() => readBreezyfinSettings().showExtendedPlayerDebugOverlay === true
	);
	const [debugOverlayVisible, setDebugOverlayVisible] = useState(
		() => readBreezyfinSettings().showExtendedPlayerDebugOverlay === true
	);
	const [pausedScreensaverTimeoutMinutes, setPausedScreensaverTimeoutMinutes] = useState(
		() => normalizeScreensaverTimeoutMinutes(readBreezyfinSettings().screensaverTimeoutMinutes)
	);
	const videoRef = useRef(null);
	const externalSubtitleLayerRef = useRef(null);
	const hlsRef = useRef(null);
	const progressIntervalRef = useRef(null);
	const seekOffsetRef = useRef(0); // Track offset for transcoded stream seeking
	const playbackSettingsRef = useRef({}); // Persist user playback settings between re-requests
	const playbackSessionRef = useRef(null);
	const currentAudioTrackRef = useRef(null);
	const currentSubtitleTrackRef = useRef(null);
	const currentTimeRef = useRef(0);
	const startupDeadlineTimerRef = useRef(null);
	const videoMountRetryTimerRef = useRef(null);
	const transcodeFallbackAttemptedRef = useRef(false);
	const dynamicRangeFallbackAttemptedRef = useRef(false);
	const reloadAttemptedRef = useRef(false);
	const lastProgressRef = useRef({ time: 0, timestamp: 0 });
	const loadVideoRef = useRef(null);
	const loadRequestIdRef = useRef(0);
	const exitInProgressRef = useRef(false);
	const playbackGenerationRef = useRef(0);
	const playbackStartedRef = useRef(false);
	const playbackRuntimeContextRef = useRef(null);
	const nativeSourceTokenRef = useRef(null);
	const startupCoordinatorControlRef = useRef(null);
	const pendingResumeRef = useRef(null);
	const sourcePipelineControlRef = useRef(null);
	const syncPlayStartupBridgeRef = useRef(null);
	if (!syncPlayStartupBridgeRef.current) {
		syncPlayStartupBridgeRef.current = createSyncPlayStartupBridge();
	}
	const syncPlayStartupBridge = syncPlayStartupBridgeRef.current;
	const playbackOverrideRef = useRef(null);
	const nativeHlsFallbackCleanupRef = useRef(null);
	const skipButtonRef = useRef(null);
	const playPauseButtonRef = useRef(null);
	const skipOverlayRef = useRef(null);
	const controlsRef = useRef(null);
	const lastInteractionRef = useRef(0);
	const pausedScreensaverActiveRef = useRef(false);
	const pendingOverrideClearRef = useRef(false);

	useEffect(() => {
		lastInteractionRef.current = Date.now();
	}, []);
	const seekFeedbackTimerRef = useRef(null);
	const nextEpisodePromptStartTicksRef = useRef(null);
	const wasSkipOverlayVisibleRef = useRef(false);
	const skipOverlayFocusAllowedRef = useRef(false);
	const skipPromptWasBlockedRef = useRef(true);
	const skipFocusRetryTimerRef = useRef(null);
	const subtitleCompatibilityFallbackAttemptedRef = useRef(false);
	const subtitleBurnInFallbackHandlerRef = useRef(null);
	const hlsNetworkRecoveryAttemptsRef = useRef(0);
	const hlsMediaRecoveryAttemptsRef = useRef(0);
	const playSessionRebuildAttemptsRef = useRef(0);
	const playbackFailureLockedRef = useRef(false);
	const {
		toastMessage,
		toastSeverity,
		toastVisible,
		toastMessages,
		setToastMessage,
		dismissToast
	} = useToastMessage(PLAYER_PANEL_TOAST_CONFIG);
	const {
		loadTrackPreferences,
		pickPreferredAudio,
		pickPreferredSubtitle,
		saveAudioSelection,
		saveSubtitleSelection
	} = useTrackPreferences(getTrackPreferenceScopeId(item));

	const [engineLoading, setLoading] = useState(true);
	const [loadingStatusMessage, setLoadingStatusMessage] = useState('Loading...');
	const [error, setError] = useState(null);
	const [playing, setPlaying] = useState(false);
	const [currentTime, setCurrentTime] = useState(0);
	const [duration, setDuration] = useState(0);
	const [showControls, setShowControls] = useState(true);
	const [volume, setVolume] = useState(100);
	const [muted, setMuted] = useState(false);

	const [audioTracks, setAudioTracks] = useState([]);
	const [subtitleTracks, setSubtitleTracks] = useState([]);
	const [currentAudioTrack, setCurrentAudioTrack] = useState(null);
	const [currentSubtitleTrack, setCurrentSubtitleTrack] = useState(null);
	const {
		selector,
		showAudioPopup,
		showSubtitlePopup,
		openAudioPopup,
		closeAudioPopup,
		openSubtitlePopup,
		closeSubtitlePopup
	} = usePlayerDisclosures();
	const [mediaSourceData, setMediaSourceData] = useState(null);
	const [playbackGeneration, setPlaybackGeneration] = useState(0);
	const playbackRecoveryLedgerRef = useRef(null);
	if (!playbackRecoveryLedgerRef.current) {
		playbackRecoveryLedgerRef.current = createPlaybackRecoveryLedger({
			getCurrentGeneration: () => playbackGenerationRef.current
		});
	}
	const playbackGenerationAllocatorRef = useRef(null);
	if (!playbackGenerationAllocatorRef.current) {
		playbackGenerationAllocatorRef.current = createPlaybackGenerationAllocator({
			generationRef: playbackGenerationRef,
			publishGeneration: setPlaybackGeneration
		});
	}
	const playbackGenerationAllocator = playbackGenerationAllocatorRef.current;
	const playbackRecoveryLedger = playbackRecoveryLedgerRef.current;
	const [inlineAudioSwitchActive, setInlineAudioSwitchActiveState] = useState(false);
	const inlineAudioSwitchActiveRef = useRef(false);
	const setInlineAudioSwitchActive = useCallback((active) => {
		const nextActive = active === true;
		inlineAudioSwitchActiveRef.current = nextActive;
		setInlineAudioSwitchActiveState(nextActive);
	}, []);
	const {
		append: appendPlayerDiagnostic,
		diagnostics: runtimeDiagnostics
	} = usePlayerRuntimeDiagnostics({enabled: diagnosticsEnabled, itemId: item?.Id});
	const [mediaSegments, setMediaSegments] = useState([]);
	const [currentSkipSegment, setCurrentSkipSegment] = useState(null);
	const [skipCountdown, setSkipCountdown] = useState(null);
	const [skipOverlayVisible, setSkipOverlayVisible] = useState(false);
	const [dismissedSkipSegmentId, setDismissedSkipSegmentId] = useState(null);
	const [showNextEpisodePrompt, setShowNextEpisodePrompt] = useState(false);
	const [nextEpisodePromptDismissed, setNextEpisodePromptDismissed] = useState(false);
	const [seekFeedback, setSeekFeedback] = useState('');
	const isCurrentTranscoding = mediaSourceData?.__selectedPlayMethod === 'Transcode';
	const playerDiagnosticsEnabled = diagnosticsEnabled && extendedDebugOverlayEnabled;
	const playerDebugOverlayActive = playerDiagnosticsEnabled && debugOverlayVisible;
	const requestSubtitleBurnInFallback = useCallback((payload) => {
		const handler = subtitleBurnInFallbackHandlerRef.current;
		if (typeof handler !== 'function') return false;
		return handler(payload);
	}, []);

	const promptSettingsRef = useRef({});
	const syncPlayerSettings = useCallback((settings) => {
		promptSettingsRef.current = settings;
		playbackSettingsRef.current = {
			...playbackSettingsRef.current,
			...(settings || {})
		};
		setExtendedDebugOverlayEnabled(settings?.showExtendedPlayerDebugOverlay === true);
		setPausedScreensaverTimeoutMinutes(
			normalizeScreensaverTimeoutMinutes(settings?.screensaverTimeoutMinutes)
		);
	}, []);
	useBreezyfinSettingsSync(syncPlayerSettings);

	useEffect(() => {
		setDebugOverlayVisible(playerDiagnosticsEnabled);
	}, [playerDiagnosticsEnabled]);

	useEffect(() => {
		currentTimeRef.current = currentTime;
	}, [currentTime]);

	usePlayerVisibilitySync({
		requestedControlsVisible,
		onControlsVisibilityChange,
		showControls,
		setShowControls
	});

	usePlayerInteractionReveal({
		enabled: isActive,
		disabled: engineLoading || Boolean(error),
		showControls,
		setShowControls,
		lastInteractionRef,
		blockedRef: pausedScreensaverActiveRef
	});

	const {
		buildPlaybackOptions,
		getPlaybackSessionContext
	} = usePlayerPlaybackContext({
		playbackSettingsRef,
		playbackSessionRef,
		currentAudioTrack,
		currentSubtitleTrack,
		audioTracks,
		subtitleTracks,
		playbackOptions,
		currentAudioTrackRef,
		currentSubtitleTrackRef
	});
	const {
		reportPlaybackStartedOnce,
		reportPlaybackProgressNow,
		reportPlaybackSessionStopped,
		reportPlaybackStopped,
		startProgressReporting,
		stopProgressReporting
	} = usePlayerPlaybackReporter({
		pendingResumeRef,
		item,
		videoRef,
		progressIntervalRef,
		playbackGenerationRef,
		playbackSessionRef,
		getPlaybackSessionContext
	});

	const {
		hasNextEpisode,
		hasPreviousEpisode,
		nextEpisodeData,
		getNextEpisode,
		getPreviousEpisode
	} = usePlayerEpisodeProgress({
		item
	});
	const handlePlaybackSourceAttached = useCallback((sourceToken, options) => (
		startupCoordinatorControlRef.current?.registerPlaybackSource?.(sourceToken, options) ?? false
	), []);
	const handlePlaybackSourceInvalidated = useCallback(() => {
		startupCoordinatorControlRef.current?.invalidatePlaybackSource?.();
	}, []);
	const handlePlaybackEngineReady = useCallback((sourceToken, signal) => (
		startupCoordinatorControlRef.current?.reportPlaybackEngineReady?.(sourceToken, signal) ?? false
	), []);
	const detachPlaybackSource = useCallback((options) => (
		sourcePipelineControlRef.current?.detachSource?.(options) ?? false
	), []);

	const {
		clearStartupDeadline,
		focusPlayerWakeAction,
		focusSkipOverlayAction,
		handleStop
	} = usePlayerCoreControls({
		pendingResumeRef,
		lastProgressRef,
		skipOverlayFocusAllowedRef,
		item,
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
	});
	const {
		playbackDecisionPrompt,
		requestPlaybackDecision,
		handleSubtitleBurnInFallback,
		handleConfirmPlaybackDecision,
		handleAlternatePlaybackDecision,
		handleDeclinePlaybackDecision,
		handlePlaybackDecisionBack,
		handlePlaybackDecisionPromptHide
	} = usePlayerPlaybackDecision({
		itemId: item?.Id,
		mediaSourceId: mediaSourceData?.Id,
		playbackOptions,
		currentAudioTrack,
		currentSubtitleTrack,
		audioTracks,
		videoRef,
		currentTimeRef,
		playbackOverrideRef,
		setToastMessage,
		setLoading,
		setLoadingStatusMessage,
		handleStop,
		loadVideoRef,
		setCurrentAudioTrack,
		setCurrentSubtitleTrack,
		saveAudioSelection,
		exitInProgressRef,
		loadRequestIdRef,
		playbackGenerationRef,
		playbackGenerationAllocator,
		onBack
	});
	subtitleBurnInFallbackHandlerRef.current = handleSubtitleBurnInFallback;

	const {
		beginRecoveryTransaction,
		isRecoveryTransactionCurrent,
		completeRecoveryTransaction,
		resetRecoveryGuards,
		attemptPlaybackSessionRebuild,
		showPlaybackError,
		attemptTranscodeFallback,
		isSubtitleCompatibilityError,
		attemptSubtitleCompatibilityFallback,
		handleHlsRuntimeError,
		handleHlsBootstrapTimeout
	} = usePlayerRecoveryHandlers({
		pendingResumeRef,
		syncPlayStartupBridge,
		itemId: item?.Id,
		maxHlsNetworkRecoveryAttempts: MAX_HLS_NETWORK_RECOVERY_ATTEMPTS,
		maxHlsMediaRecoveryAttempts: MAX_HLS_MEDIA_RECOVERY_ATTEMPTS,
		maxPlaySessionRebuildAttempts: MAX_PLAY_SESSION_REBUILD_ATTEMPTS,
		clearStartupDeadline,
		playbackOptions,
		setToastMessage,
		setError,
		setShowControls,
		setLoading,
		setLoadingStatusMessage,
		setPlaying,
		handleStop,
		currentAudioTrackRef,
		currentSubtitleTrackRef,
		playbackFailureLockedRef,
		hlsNetworkRecoveryAttemptsRef,
		hlsMediaRecoveryAttemptsRef,
		hlsRef,
		reloadAttemptedRef,
		playSessionRebuildAttemptsRef,
		videoRef,
		seekOffsetRef,
		playbackOverrideRef,
		loadVideoRef,
		loadRequestIdRef,
		mediaSourceData,
		appendPlaybackDiagnostic: appendPlayerDiagnostic,
		playbackSettingsRef,
		transcodeFallbackAttemptedRef,
		dynamicRangeFallbackAttemptedRef,
		subtitleCompatibilityFallbackAttemptedRef,
		setCurrentSubtitleTrack,
		requestSubtitleBurnInFallback,
		requestPlaybackDecision,
		exitInProgressRef,
		playbackStartedRef,
		playbackGenerationRef,
		playbackGenerationAllocator,
		playbackRecoveryLedger,
		playbackRuntimeContextRef,
		nativeSourceTokenRef,
		detachPlaybackSource
	});

	const sourcePipeline = usePlayerSourcePipeline({
		videoRef,
		hlsRef,
		nativeHlsFallbackCleanupRef,
		nativeSourceTokenRef,
		playbackRuntimeContextRef,
		playbackGenerationRef,
		exitInProgressRef,
		hlsConfig: HLS_PLAYER_CONFIG,
		playbackRecoveryLedger,
		diagnosticsEnabled,
		appendPlaybackDiagnostic: appendPlayerDiagnostic,
		onPlaybackSourceAttached: handlePlaybackSourceAttached,
		onPlaybackSourceInvalidated: handlePlaybackSourceInvalidated,
		onPlaybackEngineReady: handlePlaybackEngineReady,
		onHlsRuntimeError: handleHlsRuntimeError,
		onHlsBootstrapTimeout: handleHlsBootstrapTimeout
	});
	sourcePipelineControlRef.current = sourcePipeline;

	const loadVideo = usePlayerVideoLoader({
		item,
		videoRef,
		loadVideoRef,
		loadRequestIdRef,
		playbackStartedRef,
		resetRecoveryGuards,
		setLoading,
		reloadAttemptedRef,
		subtitleCompatibilityFallbackAttemptedRef,
		lastProgressRef,
		setError,
		seekOffsetRef,
		loadTrackPreferences,
		setLoadingStatusMessage,
		playbackOverrideRef,
		playbackOptions,
		playbackSettingsRef,
		setToastMessage,
		setMediaSourceData,
		setDuration,
		setAudioTracks,
		setSubtitleTracks,
		pickPreferredAudio,
		pickPreferredSubtitle,
		setCurrentAudioTrack,
		setCurrentSubtitleTrack,
		attachPlaybackSource: sourcePipeline.attachSource,
		detachPlaybackSource: sourcePipeline.detachSource,
		pendingOverrideClearRef,
		showPlaybackError,
		playbackSessionRef,
		appendPlaybackDiagnostic: appendPlayerDiagnostic,
		requestPlaybackDecision,
		exitInProgressRef,
		playbackGenerationAllocator,
		playbackRecoveryLedger,
		playbackRuntimeContextRef,
		videoMountRetryTimerRef
	});

	const restoreAudioTransitionSnapshot = useCallback(async (snapshot, transitionId) => {
		if (!snapshot?.sourceDescriptor || exitInProgressRef.current) return false;
		const snapshotAudioStreams = snapshot.mediaSourceData?.MediaStreams?.filter(
			(stream) => stream?.Type === 'Audio'
		) || [];
		const requiresNativeAudioSelection = needsNativeAudioSelection(
			snapshot.sourceDescriptor.playMethod, snapshotAudioStreams, snapshot.currentAudioTrack, true
		);
		loadRequestIdRef.current += 1;
		detachPlaybackSource({
			clearRuntimeContext: true,
			resetVideo: true,
			reason: 'audio-transition-rollback'
		});
		const generation = playbackGenerationAllocator.allocate('audio-transition-rollback');
		playbackRecoveryLedger.beginGeneration(generation, {itemId: item?.Id});
		const runtimeContext = createPlaybackRuntimeContext({
			generation,
			itemId: item?.Id,
			mediaSourceData: snapshot.mediaSourceData,
			playMethod: snapshot.sourceDescriptor.playMethod,
			dynamicRange: snapshot.sourceDescriptor.runtimeContext?.dynamicRange,
			subtitlePolicy: snapshot.sourceDescriptor.runtimeContext?.subtitlePolicy,
			selectedAudioTrack: snapshot.currentAudioTrack,
			selectedSubtitleTrack: snapshot.currentSubtitleTrack,
			playbackOptions: snapshot.sourceDescriptor.runtimeContext?.playbackOptions || playbackOptions,
			requiresInitialNativeAudioSelection: requiresNativeAudioSelection,
			audioTransition: {
				id: transitionId,
				startPaused: true,
				rollback: true,
				seekSeconds: snapshot.position
			}
		});
		playbackRuntimeContextRef.current = runtimeContext;
		playbackSessionRef.current = {...snapshot.playbackSession};
		playbackStartedRef.current = false;
		playbackOverrideRef.current = buildPlaybackOverride({
			baseOptions: playbackOptions,
			mediaSourceId: snapshot.mediaSourceData?.Id,
			audioStreamIndex: snapshot.currentAudioTrack,
			subtitleStreamIndex: snapshot.currentSubtitleTrack,
			seekSeconds: snapshot.position,
			extra: {
				audioTransition: {
					id: transitionId,
					startPaused: true,
					rollback: true,
					seekSeconds: snapshot.position
				}
			}
		});
		pendingOverrideClearRef.current = true;
		setMediaSourceData({...snapshot.mediaSourceData, __playbackGeneration: generation});
		setAudioTracks(snapshot.audioTracks || []);
		setSubtitleTracks(snapshot.subtitleTracks || []);
		setCurrentAudioTrack(snapshot.currentAudioTrack);
		setCurrentSubtitleTrack(snapshot.currentSubtitleTrack);
		setCurrentTime(snapshot.position);
		setLoading(true);
		setLoadingStatusMessage('Restoring previous audio...');
		const token = sourcePipeline.attachSource({
			...snapshot.sourceDescriptor,
			runtimeContext,
			onEngineSelected: undefined
		});
		return Boolean(token);
	}, [
		detachPlaybackSource,
		item?.Id,
		loadRequestIdRef,
		pendingOverrideClearRef,
		playbackGenerationAllocator,
		playbackRecoveryLedger,
		playbackOptions,
		playbackOverrideRef,
		playbackRuntimeContextRef,
		playbackSessionRef,
		playbackStartedRef,
		setAudioTracks,
		setSubtitleTracks,
		setCurrentAudioTrack,
		setCurrentSubtitleTrack,
		setCurrentTime,
		setLoading,
		setLoadingStatusMessage,
		setMediaSourceData,
		sourcePipeline
	]);

	const audioTransition = usePlayerAudioTransition({
		itemId: item?.Id,
		videoRef,
		playbackOptions,
		playbackOverrideRef,
		playbackGenerationRef,
		loadRequestIdRef,
		nativeSourceTokenRef,
		exitInProgressRef,
		mediaSourceData,
		currentAudioTrack,
		currentSubtitleTrack,
		audioTracks,
		subtitleTracks,
		playbackSessionRef,
		preparePlaybackPlan: loadVideo.preparePlaybackPlan,
		requestPlaybackDecision,
		loadVideo,
		captureSourceDescriptor: sourcePipeline.getActiveDescriptor,
		restorePlaybackSnapshot: restoreAudioTransitionSnapshot,
		reportPlaybackProgressNow,
		reportPlaybackSessionStopped,
		saveAudioSelection,
		setCurrentAudioTrack,
		setToastMessage,
		dismissToast,
		resolveTransitionPosition: (fallbackSeconds) => (
			syncPlayStartupBridge.shouldBlockAutomaticStart()
				? syncPlayStartupBridge.getAuthoritativePosition(fallbackSeconds)
				: fallbackSeconds
		),
		onTerminalFailure: (message) => showPlaybackError(message, {detachMedia: true}),
		appendPlaybackDiagnostic: appendPlayerDiagnostic
	});
	const {
		isTrackTransitionActive: isAudioTransitionActive,
		cancelAudioTransition
	} = audioTransition;
	const isTrackTransitionActive = useCallback(() => (
		isAudioTransitionActive() || inlineAudioSwitchActiveRef.current || pendingResumeRef.current !== null
	), [isAudioTransitionActive]);
	const cancelTrackTransition = useCallback(() => {
		setInlineAudioSwitchActive(false);
		return cancelAudioTransition();
	}, [cancelAudioTransition, setInlineAudioSwitchActive]);
	const trackTransitionActive = audioTransition.active || inlineAudioSwitchActive;

	const handleInitialNativeAudioFallback = useCallback(async ({
		sourceToken,
		reason,
		resumeSeconds,
		audioStreamIndex,
		subtitleStreamIndex
	}) => {
		if (!sourceToken || exitInProgressRef.current || sourceToken !== nativeSourceTokenRef.current) return;
		const recoveryClaim = playbackRecoveryLedger.claim(
			sourceToken.generation,
			PLAYBACK_RECOVERY_KEYS.nativeAudioFallback
		);
		if (!recoveryClaim.accepted) {
			if (recoveryClaim.reason === 'already-claimed' || recoveryClaim.reason === 'generation-not-started') {
				showPlaybackError('The selected audio track could not be started. Retry or select another track.', {detachMedia: true});
			}
			return;
		}
		const overrideCandidate = buildPlaybackOverride({
			baseOptions: playbackOptions,
			mediaSourceId: mediaSourceData?.Id,
			audioStreamIndex,
			subtitleStreamIndex,
			seekSeconds: resumeSeconds ?? resolveVideoSeekSeconds(videoRef.current),
			extra: {
				disableDirectPlay: true,
				initialNativeAudioFallback: true
			}
		});
		const recoveryOperation = beginRecoveryTransaction(
			'initial-native-audio-fallback',
			overrideCandidate
		);
		appendPlayerDiagnostic({
			scope: 'audio-track',
			stage: 'initial-directstream-fallback',
			status: 'requested',
			reason,
			message: 'Restarting with DirectPlay disabled so Jellyfin can honor the selected audio stream.'
		});
		try {
			await handleStop({positionSeconds: overrideCandidate.seekSeconds});
		} catch (fallbackError) {
			console.warn('Failed while preparing native audio fallback:', fallbackError);
		}
		if (!isRecoveryTransactionCurrent(recoveryOperation)) {
			completeRecoveryTransaction(recoveryOperation);
			return;
		}
		playbackOverrideRef.current = recoveryOperation.overrideCandidate;
		setLoading(true);
		setLoadingStatusMessage('Restarting stream...');
		let result;
		try {
			result = await loadVideo();
		} finally {
			completeRecoveryTransaction(recoveryOperation);
		}
		if (
			result?.status === 'attached' &&
			result.sourceToken === nativeSourceTokenRef.current &&
			result.sourceToken?.itemId === String(item?.Id || '') &&
			!exitInProgressRef.current
		) {
			setToastMessage({
				message: result.playMethod === 'DirectStream'
					? 'The selected audio track requires server remuxing.'
					: 'The selected audio track requires server transcoding.',
				severity: 'warning'
			});
		}
	}, [
		appendPlayerDiagnostic,
		beginRecoveryTransaction,
		completeRecoveryTransaction,
		exitInProgressRef,
		handleStop,
		isRecoveryTransactionCurrent,
		item?.Id,
		loadVideo,
		mediaSourceData?.Id,
		playbackOptions,
		playbackOverrideRef,
		playbackRecoveryLedger,
		showPlaybackError,
		nativeSourceTokenRef,
		setLoading,
		setLoadingStatusMessage,
		setToastMessage,
		videoRef
	]);

	const {
		activeSubtitle,
		subtitleAnimation,
		drawingDocument,
		subtitleRendererPolicy,
		subtitleRendererState,
		requestSubtitleRendererFallback
	} = usePlayerSubtitleRenderer({
		item,
		videoRef,
		externalSubtitleLayerRef,
		mediaSourceData,
		subtitleTracks,
		currentSubtitleTrack,
		currentTime,
		playbackSettingsRef,
		onBurnInFallback: handleSubtitleBurnInFallback,
		setToastMessage,
		playbackGeneration,
		exitInProgressRef,
		diagnosticsEnabled,
		debugDiagnosticsEnabled: playerDebugOverlayActive
	});
	const handleSubtitleStartupTimeout = useCallback(() => (
		requestSubtitleRendererFallback?.('subtitle-startup-timeout')
	), [requestSubtitleRendererFallback]);
	const {
		status: playbackStartupStatus,
		awaitingPicture,
		awaitingProgress,
		registerPlaybackSource,
		invalidatePlaybackSource,
		reportPlaybackEngineReady,
		reportPlaybackEvidence,
		requestPlaybackStart
	} = usePlayerStartupCoordinator({
		pendingResumeRef,
		diagnosticsEnabled,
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
		appendPlaybackDiagnostic: appendPlayerDiagnostic,
		setLoading,
		setLoadingStatusMessage,
		setPlaying,
		setToastMessage,
		showPlaybackError,
		attemptTranscodeFallback,
		isCurrentTranscoding,
		onSubtitleTimeout: handleSubtitleStartupTimeout,
		onInitialAudioSelectionFallback: handleInitialNativeAudioFallback,
		onAudioTransitionReady: audioTransition.handleAudioTransitionReady,
		onAudioTransitionFailed: audioTransition.handleAudioTransitionFailed
	});
	const loading = !error && !playbackDecisionPrompt && (engineLoading || awaitingPicture || audioTransition.active);
	startupCoordinatorControlRef.current = {
		registerPlaybackSource,
		invalidatePlaybackSource,
		reportPlaybackEngineReady,
		reportPlaybackEvidence,
		requestPlaybackStart
	};
	const handlePlaybackEvidence = useCallback((signal, sourceToken = nativeSourceTokenRef.current) => {
		sourcePipelineControlRef.current?.recordPlaybackSignal?.(sourceToken, signal);
		return reportPlaybackEvidence(signal, sourceToken);
	}, [reportPlaybackEvidence]);

	const {
		handleEnded,
		handlePlay,
		handlePause,
		handleRetryPlayback,
		handleBackButton
	} = usePlayerPlaybackCommands({
		item,
		onBack,
		onPlay,
		hasNextEpisode,
		getNextEpisode,
		buildPlaybackOptions,
		playbackSettingsRef,
		videoRef,
		handleStop,
		reportPlaybackProgressNow,
		setPlaying,
		setShowControls,
		setError,
		setLoadingStatusMessage,
		setToastMessage,
		showPlaybackError,
		resetRecoveryGuards,
		playSessionRebuildAttemptsRef,
		transcodeFallbackAttemptedRef,
		reloadAttemptedRef,
		subtitleCompatibilityFallbackAttemptedRef,
		loadVideo,
		attemptTranscodeFallback,
		isCurrentTranscoding,
		exitInProgressRef,
		loadRequestIdRef,
		isActionsLocked: isTrackTransitionActive,
		onBeforeBack: cancelTrackTransition,
		playbackStartedRef,
		playbackRecoveryLedger,
		requestPlaybackStart
	});

	const {
		handlePlayNextEpisode,
		handlePlayPreviousEpisode,
		handleVideoSurfaceClick,
		handleVolumeChange,
		toggleMute,
		clearError
	} = usePlayerEpisodeAndSurfaceHandlers({
		item,
		onPlay,
		hasNextEpisode,
		nextEpisodeData,
		getNextEpisode,
		hasPreviousEpisode,
		getPreviousEpisode,
		buildPlaybackOptions,
		playbackOverrideRef,
		handleStop,
		loading,
		error,
		showAudioPopup,
		showSubtitlePopup,
		showControls,
		playing,
		handlePause,
		handlePlay,
		lastInteractionRef,
		videoRef,
		muted,
		setMuted,
		setVolume,
		setError,
		setToastMessage
	});

	const {
		checkSkipSegments,
		handleSkipSegment,
		handleDismissSkipOverlay
	} = usePlayerSkipOverlayState({
		promptSettingsRef,
		mediaSegments,
		duration,
		nextEpisodeData,
		currentSkipSegment,
		dismissedSkipSegmentId,
		nextEpisodePromptDismissed,
		showNextEpisodePrompt,
		skipOverlayVisible,
		nextEpisodePromptStartTicksRef,
		videoRef,
		setCurrentTime,
		setSkipOverlayVisible,
		setCurrentSkipSegment,
		setSkipCountdown,
		setShowNextEpisodePrompt,
		setDismissedSkipSegmentId,
		setNextEpisodePromptDismissed,
		handlePlayNextEpisode
	});

	const skipPromptPresentation = getSkipPromptPresentation({
		requestedVisible: skipOverlayVisible,
		loading,
		startupStatus: playbackStartupStatus,
		error,
		decision: playbackDecisionPrompt,
		trackTransitionActive,
		isActive,
		currentTime,
		duration,
		currentSkipSegment,
		showNextEpisodePrompt
	});
	const effectiveSkipOverlayVisible = skipPromptPresentation.visible;
	skipOverlayFocusAllowedRef.current = effectiveSkipOverlayVisible;
	useEffect(() => {
		const wasBlocked = skipPromptWasBlockedRef.current;
		skipPromptWasBlockedRef.current = skipPromptPresentation.blocked;
		if (wasBlocked && !skipPromptPresentation.blocked) checkSkipSegments(currentTime);
	}, [checkSkipSegments, currentTime, skipPromptPresentation.blocked]);

	const {
		isSeekContext,
		isProgressSliderTarget,
		seekBySeconds,
		handleSeek,
		handleAudioTrackChange,
		handleSubtitleTrackChange
	} = usePlayerSeekAndTrackSwitching({
		videoRef,
		hlsRef,
		nativeSourceTokenRef,
		duration,
		isCurrentTranscoding,
		mediaSourceData,
		checkSkipSegments,
		playbackOptions,
		playbackSettingsRef,
		currentAudioTrack,
		currentSubtitleTrack,
		reportPlaybackProgressNow,
		handleStop,
		loadVideo,
		playbackOverrideRef,
		lastInteractionRef,
		seekOffsetRef,
		seekFeedbackTimerRef,
		setCurrentTime,
		setLoading,
		setSeekFeedback,
		audioTracks,
		subtitleTracks,
		closeAudioPopup,
		closeSubtitlePopup,
		saveAudioSelection,
		saveSubtitleSelection,
		setCurrentAudioTrack,
		setCurrentSubtitleTrack,
		setToastMessage,
		dismissToast,
		requestAudioTransition: audioTransition.requestAudioTransition,
		isTrackTransitionActive,
		setInlineAudioSwitchActive,
		appendPlaybackDiagnostic: appendPlayerDiagnostic
	});

	const {
		handleLoadedMetadata,
		handleLoadedData,
		handleCanPlay,
		handleTimeUpdate,
		handleVideoPlaying,
		handleVideoPause,
		handleVideoError
	} = usePlayerMediaEventHandlers({
		pendingResumeRef,
		item,
		loading,
		videoRef,
		playbackStartedRef,
		playbackOverrideRef,
		setCurrentTime,
		showPlaybackError,
		checkSkipSegments,
		seekOffsetRef,
		lastProgressRef,
		playbackFailureLockedRef,
		playbackSettingsRef,
		isSubtitleCompatibilityError,
		attemptSubtitleCompatibilityFallback,
		isCurrentTranscoding,
		attemptTranscodeFallback,
		handleStop,
		mediaSourceData,
		currentSubtitleTrack,
		appendPlaybackDiagnostic: appendPlayerDiagnostic,
		onPlaybackEvidence: handlePlaybackEvidence,
		setPlaying,
		exitInProgressRef,
		nativeSourceTokenRef,
		playbackRuntimeContextRef,
		playbackGenerationRef,
		onAudioTransitionFailed: audioTransition.handleAudioTransitionFailed
	});

	const {
		handleAudioTrackItemClick,
		handleSubtitleTrackItemClick
	} = usePlayerTrackPopupHandlers({
		handleAudioTrackChange,
		handleSubtitleTrackChange
	});
	const groupSessions = usePlayerGroupSessions({
		isActive,
		item,
		playbackGeneration,
		videoRef,
		playing,
		handleLocalPause: handlePause,
		handleLocalPlay: handlePlay,
		handleLocalSeek: handleSeek,
		handleLocalSurfaceClick: handleVideoSurfaceClick,
		syncPlayStartupBridge,
		setToastMessage,
		blocked: trackTransitionActive
	});

	const handleToggleDebugOverlay = useCallback(() => {
		if (!playerDiagnosticsEnabled) return;
		setDebugOverlayVisible((current) => !current);
	}, [playerDiagnosticsEnabled]);

	const handleCloseDebugOverlay = useCallback(() => {
		setDebugOverlayVisible(false);
	}, []);

	const handleDebugErrorTrigger = useCallback(async (actionId) => {
		switch (actionId) {
			case 'playback-error':
			case 'player-playback-error':
				showPlaybackError('Debug: simulated playback failure');
				break;
			case 'session-rebuild':
			case 'player-session-rebuild': {
				const restarted = await attemptPlaybackSessionRebuild('Debug forced session rebuild', {
					toast: 'Debug: restarting stream with a fresh session...'
				});
				if (!restarted) {
					setToastMessage('Debug: stream restart is unavailable for the current state.');
				}
				break;
			}
			case 'transcode-fallback':
			case 'player-transcode-fallback': {
				const applied = await attemptTranscodeFallback('Debug forced transcode fallback');
				if (!applied) {
					setToastMessage('Debug: transcode fallback was not applicable to this stream.');
				}
				break;
			}
			default:
				break;
		}
	}, [
		attemptPlaybackSessionRebuild,
		attemptTranscodeFallback,
		setToastMessage,
		showPlaybackError
	]);

	useEffect(() => {
		if (!isActive) return undefined;
		const handleDebugActionEvent = (event) => {
			const actionId = event?.detail?.action;
			if (!actionId) return;
			handleDebugErrorTrigger(actionId);
		};
		window.addEventListener('breezyfin:debug-error-action', handleDebugActionEvent, true);
		return () => {
			window.removeEventListener('breezyfin:debug-error-action', handleDebugActionEvent, true);
		};
	}, [handleDebugErrorTrigger, isActive]);

	const handlePausedScreensaverResume = useCallback(() => {
		return groupSessions.handlePlay({keepHidden: false});
	}, [groupSessions]);
	const {
		active: pausedScreensaverActive,
		dismiss: dismissPausedScreensaver
	} = usePlayerPausedScreensaver({
		isActive,
		playing,
		loading,
		error,
		playbackStarted: playbackStartedRef.current,
		blocked: Boolean(
			playbackDecisionPrompt ||
			trackTransitionActive ||
			showAudioPopup ||
			showSubtitlePopup ||
			effectiveSkipOverlayVisible ||
			showNextEpisodePrompt ||
			playerDebugOverlayActive ||
			groupSessions.popupOpen
		),
		timeoutMinutes: pausedScreensaverTimeoutMinutes,
		lastInteractionRef,
		setControlsVisible: setShowControls,
		focusWakeAction: focusPlayerWakeAction,
		preferSkipFocus: effectiveSkipOverlayVisible,
		activeStateRef: pausedScreensaverActiveRef,
		onResume: handlePausedScreensaverResume
	});

	const {
		handleInternalBack: handlePlayerInternalBack
	} = usePlayerBackNavigation({
		hasPlaybackError: Boolean(error),
		handleBackButton,
		showAudioPopup,
		closeAudioPopup,
		showSubtitlePopup,
		closeSubtitlePopup,
		skipOverlayVisible: effectiveSkipOverlayVisible,
		handleDismissSkipOverlay,
		showControls,
		setShowControls,
		pausedScreensaverActive,
		dismissPausedScreensaver,
		handleSubtitlePromptBack: handlePlaybackDecisionBack,
		handleGroupSessionBack: groupSessions.handleBack,
		actionsLocked: awaitingPicture || trackTransitionActive || awaitingProgress
	});
	const getMediaSegmentsForItem = useCallback((itemId, options = {}) => {
		return jellyfinService.getMediaSegments(itemId, options);
	}, []);

	usePlayerLifecycleEffects({
		allowPlaybackFocus: !skipPromptPresentation.blocked,
		stallMonitoringEnabled: isActive && !engineLoading && !error && !playbackDecisionPrompt && !trackTransitionActive,
		item,
		resetRecoveryGuards,
		playSessionRebuildAttemptsRef,
		transcodeFallbackAttemptedRef,
		reloadAttemptedRef,
		setSkipOverlayVisible,
		setCurrentSkipSegment,
		setSkipCountdown,
		setDismissedSkipSegmentId,
		setShowNextEpisodePrompt,
		setNextEpisodePromptDismissed,
		nextEpisodePromptStartTicksRef,
		loadVideo,
		getMediaSegmentsForItem,
		setMediaSegments,
		appendPlaybackDiagnostic: appendPlayerDiagnostic,
		handleStop,
		showControls,
		playing,
		showAudioPopup,
		showSubtitlePopup,
		lastInteractionRef,
		setShowControls,
		mediaSourceData,
		sourcePipelineControlRef,
		showPlaybackError,
		attemptTranscodeFallback,
		skipFocusRetryTimerRef,
		seekFeedbackTimerRef,
		skipOverlayVisible: effectiveSkipOverlayVisible,
		wasSkipOverlayVisibleRef,
		focusSkipOverlayAction,
		focusPlayerWakeAction,
		playPauseButtonRef,
		loadRequestIdRef,
		playbackStartedRef,
		playbackRecoveryLedger,
		cancelTrackTransition
	});

	usePanelBackHandler(registerBackHandler, handlePlayerInternalBack, {enabled: isActive});

	usePlayerKeyboardShortcuts({
		isActive,
		onUserInteraction: () => {
			lastInteractionRef.current = Date.now();
		},
		showControls,
		setShowControls,
		skipOverlayVisible: effectiveSkipOverlayVisible,
		showAudioPopup,
		showSubtitlePopup,
		isSeekContext,
		seekBySeconds,
		handleInternalBack: handlePlayerInternalBack,
		handleBackButton,
		handlePause: groupSessions.handlePause,
		handlePlay: groupSessions.handlePlay,
		playing,
		controlsRef,
		skipOverlayRef,
		focusSkipOverlayAction,
		isProgressSliderTarget,
		screensaverActive: pausedScreensaverActive,
		actionsLocked: awaitingPicture || trackTransitionActive || awaitingProgress
	});
	const playerContentProps = {
		startupStatus: playbackStartupStatus,
		mediaSurface: {
			item,
			videoRef,
			onLoadedData: handleLoadedData,
			onLoadedMetadata: handleLoadedMetadata,
			onCanPlay: handleCanPlay,
			onTimeUpdate: handleTimeUpdate,
			onEnded: handleEnded,
			onError: handleVideoError,
			onPlaying: handleVideoPlaying,
			onPause: handleVideoPause,
			onClick: trackTransitionActive ? undefined : groupSessions.handleSurfaceClick,
			error,
			loading,
			loadingStatusMessage: audioTransition.phase === 'preparing' ? 'Switching audio...' : loadingStatusMessage,
			previewSeconds: audioTransition.previewSeconds ??
				(awaitingPicture ? playbackRuntimeContextRef.current?.audioTransition?.seekSeconds : undefined),
			getTileUrl: jellyfinService.getTrickplayTileUrl.bind(jellyfinService),
			getPreviewItem,
			previewScope: JSON.stringify([jellyfinService.serverUrl, jellyfinService.userId]),
			backdropUrls: getPlayerBackdropCandidates(item, jellyfinService),
			showBackdrop: Boolean(error || playbackDecisionPrompt || loading),
			seekFeedback,
			externalSubtitleLayerRef,
			controlsRef,
			showControls,
			activeSubtitle,
			subtitleAnimation,
			seekOffsetRef,
			drawingDocument,
			mediaSourceData,
			playbackSettings: playbackSettingsRef.current,
			diagnosticsEnabled,
			appendPlaybackDiagnostic: appendPlayerDiagnostic
		},
		errorPopup: {
			open: Boolean(error),
			error,
			onClose: clearError,
			onRetry: handleRetryPlayback,
			onBack: handleBackButton
		},
		skipOverlay: {
			visible: effectiveSkipOverlayVisible,
			currentSkipSegment,
			showNextEpisodePrompt,
			skipCountdown,
			onSkip: handleSkipSegment,
			onDismiss: handleDismissSkipOverlay,
			skipButtonRef,
			skipOverlayRef,
			getSkipSegmentLabel
		},
		playbackDecision: {
			open: Boolean(playbackDecisionPrompt),
			prompt: playbackDecisionPrompt,
			onConfirm: () => handleConfirmPlaybackDecision('confirm', audioTransition.requestAudioTransition),
			onAlternate: () => handleAlternatePlaybackDecision(audioTransition.requestAudioTransition),
			onDecline: handleDeclinePlaybackDecision,
			onBack: handlePlaybackDecisionBack,
			onHide: handlePlaybackDecisionPromptHide
		},
		toast: {
			message: toastMessage,
			severity: toastSeverity,
			messages: toastMessages,
			visible: toastVisible && !error
		},
		debugOverlay: {
			enabled: playerDebugOverlayActive,
			onClose: handleCloseDebugOverlay,
			item,
			mediaSourceData,
			playbackSession: playbackSessionRef.current,
			videoRef,
			hlsRef,
			loading,
			error,
			playing,
			showControls,
			currentTime,
			duration,
			currentAudioTrack,
			currentSubtitleTrack,
			subtitleRendererPolicy,
			subtitleRendererState,
			runtimeDiagnostics,
			isCurrentTranscoding,
			skipOverlayVisible: effectiveSkipOverlayVisible,
			showNextEpisodePrompt
		},
		controls: {
			state: {
				show: showControls,
				trackPopupOpen: selector.open,
				loading,
				error,
				item,
				currentTime,
				duration,
				hasPreviousEpisode,
				playing,
				hasNextEpisode,
				audioTracks,
				subtitleTracks,
				muted,
				volume,
				debugOverlayEnabled: playerDiagnosticsEnabled,
				debugOverlayVisible,
				actionsLocked: trackTransitionActive,
				...groupSessions.controlsState
			},
			actions: {
				handleBackButton,
				handleSeek: groupSessions.handleSeek,
				handlePlayPreviousEpisode,
				handlePause: groupSessions.handlePause,
				handlePlay: groupSessions.handlePlay,
				handlePlayNextEpisode,
				openAudioPopup,
				openSubtitlePopup,
				toggleMute,
				handleVolumeChange,
				handleToggleDebugOverlay,
				...groupSessions.controlActions
			},
			refs: {controlsRef, playPauseButtonRef}
		},
		trackPopup: {
			open: selector.open,
			...(selector.kind === 'subtitle' ? {
				title: 'Subtitles',
				includeOffOption: true,
				onClose: closeSubtitlePopup,
				tracks: subtitleTracks,
				currentTrack: currentSubtitleTrack,
				onTrackClick: handleSubtitleTrackItemClick
			} : {
				title: 'Audio Track',
				onClose: closeAudioPopup,
				tracks: audioTracks,
				currentTrack: currentAudioTrack,
				onTrackClick: handleAudioTrackItemClick
			}),
			getTrackLabel: getPlayerTrackLabel
		},
		syncPlay: groupSessions.syncPlayPopup,
		watchParty: groupSessions.watchPartyPopup,
		pausedScreensaver: {
			active: pausedScreensaverActive,
			message: 'Press the scroll wheel button to resume playback'
		}
	};
	return (
		<Panel {...rest} noCloseButton>
			<PlayerPanelContent {...playerContentProps} />
		</Panel>
	);
};

export default PlayerPanel;
