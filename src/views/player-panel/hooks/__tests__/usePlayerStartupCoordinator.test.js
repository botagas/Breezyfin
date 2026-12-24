import {act, renderHook, waitFor} from '@testing-library/react';

import {usePlayerStartupCoordinator} from '../usePlayerStartupCoordinator';
import {
	PLAYER_PLAYBACK_START_TIMEOUT_MS,
	PLAYER_HLS_ENGINE_STARTUP_TIMEOUT_MS,
	PLAYER_SUBTITLE_STARTUP_TIMEOUT_MS,
	getPlayerStartupState,
	isInterruptedPlaybackStartError
} from '../../utils/playerStartupState';
import {
	createNativePlaybackSourceToken,
	createPlaybackRuntimeContext
} from '../../utils/playbackRuntimeContext';
import {createSyncPlayStartupBridge} from '../../utils/syncPlayStartupBridge';

const createDeferred = () => {
	let resolve;
	let reject;
	const promise = new Promise((done, fail) => {
		resolve = done;
		reject = fail;
	});
	return {promise, resolve, reject};
};

const createCoordinatorProps = ({syncPlayStartupBridge = createSyncPlayStartupBridge()} = {}) => {
	const video = document.createElement('video');
	video.pause = jest.fn();
	video.play = jest.fn().mockResolvedValue(undefined);
	const runtimeContext = createPlaybackRuntimeContext({
		generation: 1,
		itemId: 'item-1',
		mediaSourceData: {Id: 'source-1'},
		playMethod: 'DirectPlay'
	});
	const sourceToken = createNativePlaybackSourceToken({
		runtimeContext,
		video,
		sourceUrl: 'video.mkv'
	});
	return {
		video,
		sourceToken,
		props: {
			videoRef: {current: video},
			nativeSourceTokenRef: {current: sourceToken},
			playbackRuntimeContextRef: {current: runtimeContext},
			playbackGenerationRef: {current: 1},
			currentSubtitleTrack: -1,
			subtitleRendererPolicy: null,
			subtitleRendererState: null,
			exitInProgressRef: {current: false},
			playbackStartedRef: {current: false},
			playbackOverrideRef: {current: null},
			pendingOverrideClearRef: {current: false},
			startupDeadlineTimerRef: {current: null},
			reportPlaybackStartedOnce: jest.fn().mockResolvedValue(true),
			startProgressReporting: jest.fn(),
			syncPlayStartupBridge,
			appendPlaybackDiagnostic: jest.fn(),
			setLoading: jest.fn(),
			setLoadingStatusMessage: jest.fn(),
			setPlaying: jest.fn(),
			setToastMessage: jest.fn(),
			showPlaybackError: jest.fn(),
			attemptTranscodeFallback: jest.fn().mockResolvedValue(false),
			isCurrentTranscoding: false,
			onSubtitleTimeout: jest.fn()
		}
	};
};

const configureClientSubtitleSource = (
	view,
	subtitleRendererState = {status: 'loading'}
) => {
	const runtimeContext = createPlaybackRuntimeContext({
		generation: 1,
		itemId: 'item-1',
		mediaSourceData: {Id: 'source-1'},
		playMethod: 'DirectPlay',
		subtitlePolicy: {clientRender: true},
		selectedSubtitleTrack: 2
	});
	view.sourceToken = createNativePlaybackSourceToken({
		runtimeContext,
		video: view.video,
		sourceUrl: 'video.mkv'
	});
	view.props.playbackRuntimeContextRef.current = runtimeContext;
	view.props.nativeSourceTokenRef.current = view.sourceToken;
	view.props.currentSubtitleTrack = 2;
	view.props.subtitleRendererPolicy = {clientRender: true};
	view.props.subtitleRendererState = subtitleRendererState;
	return view;
};

const markClientSubtitleReady = (view) => {
	view.props.subtitleRendererState = {
		status: 'ready',
		debug: {cacheKey: 'item-1:source-1:1:2'}
	};
};

const expectClientSubtitleGateThenStart = async ({view, result, rerender}) => {
	act(() => {
		result.current.registerPlaybackSource(view.sourceToken);
	});
	await waitFor(() => expect(result.current.status).toBe('waiting-subtitles'));
	expect(view.video.play).not.toHaveBeenCalled();

	markClientSubtitleReady(view);
	rerender();
	await waitFor(() => expect(view.video.play).toHaveBeenCalledTimes(1));
};

describe('usePlayerStartupCoordinator state', () => {
	afterEach(() => {
		jest.useRealTimers();
	});

	it('recognizes stale browser play interruptions without hiding real failures', () => {
		expect(isInterruptedPlaybackStartError({name: 'AbortError'})).toBe(true);
		expect(isInterruptedPlaybackStartError(new Error('The play() request was interrupted because the media was removed from the document.'))).toBe(true);
		expect(isInterruptedPlaybackStartError(new Error('NotSupportedError: format is unsupported'))).toBe(false);
	});

	it('waits for source assignment before evaluating subtitle readiness', () => {
		expect(getPlayerStartupState({
			sourceAttached: false,
			currentSubtitleTrack: 2,
			subtitleRendererPolicy: {clientRender: true},
			subtitleRendererStatus: 'ready'
		})).toBe('waiting-source');
	});

	it('waits for a selected client renderer but starts native and subtitle-off paths', () => {
		expect(getPlayerStartupState({
			sourceAttached: true,
			audioSelectionReady: false,
			currentSubtitleTrack: -1
		})).toBe('waiting-audio');
		expect(getPlayerStartupState({
			sourceAttached: true,
			currentSubtitleTrack: 2,
			subtitleRendererPolicy: {clientRender: true},
			subtitleRendererStatus: 'loading'
		})).toBe('waiting-subtitles');
		expect(getPlayerStartupState({sourceAttached: true, currentSubtitleTrack: -1})).toBe('starting');
		expect(getPlayerStartupState({
			sourceAttached: true,
			currentSubtitleTrack: 2,
			subtitleRendererPolicy: {clientRender: false},
			subtitleRendererStatus: 'loading'
		})).toBe('starting');
	});

	it('reports starting, failed, and timed-out client renderer states explicitly', () => {
		const baseState = {
			sourceAttached: true,
			currentSubtitleTrack: 2,
			subtitleRendererPolicy: {clientRender: true}
		};
		expect(getPlayerStartupState({...baseState, subtitleRendererStatus: 'ready'})).toBe('starting');
		expect(getPlayerStartupState({
			...baseState,
			subtitleRendererStatus: 'ready',
			subtitleRendererReadyForSource: false
		})).toBe('waiting-subtitles');
		expect(getPlayerStartupState({...baseState, subtitleRendererStatus: 'fetch-failed'})).toBe('failed');
		expect(getPlayerStartupState({...baseState, subtitleRendererStatus: 'timed-out'})).toBe('timed-out');
		expect(PLAYER_SUBTITLE_STARTUP_TIMEOUT_MS).toBe(15000);
		expect(PLAYER_PLAYBACK_START_TIMEOUT_MS).toBe(12000);
		expect(PLAYER_HLS_ENGINE_STARTUP_TIMEOUT_MS).toBe(30000);
	});

	it.each(['native', 'hls.js'])('protects the %s replacement target before metadata without an audio gate', (engine) => {
		const {props, sourceToken} = createCoordinatorProps();
		props.pendingResumeRef = {current: null};
		const runtimeContext = {...sourceToken.runtimeContext, resumeSeconds: 609.163};
		props.playbackRuntimeContextRef.current = runtimeContext;
		props.nativeSourceTokenRef.current = {...sourceToken, runtimeContext, engine};
		const {result} = renderHook(() => usePlayerStartupCoordinator(props));
		act(() => result.current.registerPlaybackSource(props.nativeSourceTokenRef.current, {engineReady: false}));
		expect(props.pendingResumeRef.current).toBe(609.163);
		act(() => result.current.invalidatePlaybackSource());
		expect(props.pendingResumeRef.current).toBeNull();
	});

	it('waits for HLS.js engine readiness before requesting playback', async () => {
		const view = createCoordinatorProps();
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken, {engineReady: false});
		});
		await waitFor(() => expect(result.current.status).toBe('waiting-engine'));
		expect(view.video.play).not.toHaveBeenCalled();

		act(() => {
			result.current.reportPlaybackEngineReady(
				view.sourceToken,
				'first-fragment-buffered'
			);
		});
		await waitFor(() => expect(view.video.play).toHaveBeenCalledTimes(1));
	});

	const startWithNativeTracks = async (state) => {
		const view = createCoordinatorProps();
		Object.defineProperty(view.video, 'readyState', {value: 1});
		const nativeTracks = [
			{language: 'en', label: 'English', enabled: true},
			{language: 'ja', label: 'Japanese', enabled: false}
		];
		view.props.onInitialAudioSelectionFallback = jest.fn();
		view.video.pause = jest.fn();
		view.video.play.mockImplementation(async () => {
			if (state === 'reset') {
				nativeTracks[0].enabled = true;
				nativeTracks[1].enabled = false;
			}
			if (state === 'missing') nativeTracks.pop();
		});
		nativeTracks.addEventListener = jest.fn();
		nativeTracks.removeEventListener = jest.fn();
		Object.defineProperty(view.video, 'audioTracks', {
			configurable: true,
			value: nativeTracks
		});
		const runtimeContext = createPlaybackRuntimeContext({
			generation: 1,
			itemId: 'item-1',
			mediaSourceData: {
				Id: 'source-1',
				MediaStreams: [
					{Type: 'Audio', Index: 1, Language: 'eng'},
					{Type: 'Audio', Index: 2, Language: 'jpn'}
				]
			},
			playMethod: 'DirectPlay',
			selectedAudioTrack: 2,
			requiresInitialNativeAudioSelection: true
		});
		view.sourceToken = createNativePlaybackSourceToken({
			runtimeContext,
			video: view.video,
			sourceUrl: 'video.mkv'
		});
		view.props.playbackRuntimeContextRef.current = runtimeContext;
		view.props.nativeSourceTokenRef.current = view.sourceToken;
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
		});

		await waitFor(() => expect(view.video.play).toHaveBeenCalledTimes(1));
		return {view, nativeTracks};
	};

	it('requests server audio if the selected track disappears at startup', async () => {
		const {view} = await startWithNativeTracks('missing');
		await waitFor(() => expect(view.props.onInitialAudioSelectionFallback).toHaveBeenCalledWith(
			expect.objectContaining({reason: 'native-track-verification-failed', audioStreamIndex: 2})
		));
		expect(view.props.reportPlaybackStartedOnce).not.toHaveBeenCalled();
	});

	it.each(['unchanged', 'reset'])('checks native audio at playback start: %s', async (state) => {
		const {view, nativeTracks} = await startWithNativeTracks(state);
		await waitFor(() => expect(view.props.reportPlaybackStartedOnce).toHaveBeenCalled());
		expect(nativeTracks[0].enabled).toBe(false);
		expect(nativeTracks[1].enabled).toBe(true);
		expect(view.props.onInitialAudioSelectionFallback).not.toHaveBeenCalled();
	});

	const createDiscoveryView = (resumeSeconds = 0, range = 'SDR', audioTransition = null) => {
		jest.useFakeTimers();
		const view = createCoordinatorProps();
		const runtimeContext = createPlaybackRuntimeContext({
			generation: 1,
			itemId: 'item-1',
			resumeSeconds,
			audioTransition,
			dynamicRange: {id: range},
			mediaSourceData: {Id: 'source-1', MediaStreams: [{Type: 'Audio', Index: 2, Language: 'jpn'}]},
			playMethod: 'DirectPlay',
			selectedAudioTrack: 2,
			requiresInitialNativeAudioSelection: true
		});
		view.sourceToken = createNativePlaybackSourceToken({runtimeContext, video: view.video, sourceUrl: 'video.mkv'});
		view.props.playbackRuntimeContextRef.current = runtimeContext;
		view.props.nativeSourceTokenRef.current = view.sourceToken;
		view.props.onInitialAudioSelectionFallback = jest.fn();
		return view;
	};

	it.each([false, true])('preserves resume on initial audio failure (metadata=%s)', (metadata) => {
		const view = createDiscoveryView(2700);
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));
		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
			if (metadata) view.video.dispatchEvent(new Event('loadedmetadata'));
			jest.advanceTimersByTime(metadata ? 1800 : 10000);
		});
		expect(view.video.currentTime).toBe(0);
		expect(view.props.onInitialAudioSelectionFallback).toHaveBeenCalledWith(expect.objectContaining({
			resumeSeconds: 2700, reason: metadata ? 'native-track-discovery-timeout' : 'native-metadata-timeout'
		}));
	});

	it.each([5, 10, 15, 20, 30])('keeps the %is native HLS budget and resets restoration on replacement', (seconds) => {
		jest.useFakeTimers();
		const {video, props} = createCoordinatorProps();
		const runtimeContext = createPlaybackRuntimeContext({
			generation: 1, itemId: 'item-1', mediaSourceData: {Id: 'source-1'},
			audioTransition: {id: 'switch', seekSeconds: 42, startPaused: true}
		});
		const source = {runtimeContext, video, sourceUrl: 'video.m3u8'};
		const native = createNativePlaybackSourceToken({...source, engine: 'native-hls', nativeHlsFallbackTimeoutMs: seconds * 1000});
		const replacement = createNativePlaybackSourceToken({...source, engine: 'hls.js', sourceGeneration: 2});
		props.playbackRuntimeContextRef.current = runtimeContext;
		props.nativeSourceTokenRef.current = native;
		props.onAudioTransitionFailed = jest.fn();
		props.onAudioTransitionReady = jest.fn();
		const {result} = renderHook(() => usePlayerStartupCoordinator(props));
		act(() => {
			setTimeout(() => {
				props.nativeSourceTokenRef.current = replacement;
				result.current.registerPlaybackSource(replacement, {engineReady: false});
			}, seconds * 1000);
			result.current.registerPlaybackSource(native);
			jest.advanceTimersByTime(seconds * 1000 + PLAYER_HLS_ENGINE_STARTUP_TIMEOUT_MS - 1);
		});
		expect(props.onAudioTransitionFailed).not.toHaveBeenCalled();
		act(() => {
			result.current.reportPlaybackEngineReady(replacement);
			Object.defineProperty(video, 'readyState', {value: 2});
			video.dispatchEvent(new Event('loadedmetadata'));
			video.dispatchEvent(new Event('seeked'));
		});
		expect(video.currentTime).toBe(42);
		expect(props.onAudioTransitionReady).toHaveBeenCalledWith(replacement, {started: false});
		expect(video.play).not.toHaveBeenCalled();
	});

	it.each(['native-hls', 'hls.js'])('gives %s fifteen seconds to complete a replacement seek', engine => {
		jest.useFakeTimers();
		const {video, props} = createCoordinatorProps();
		const runtimeContext = createPlaybackRuntimeContext({
			generation: 1, itemId: 'item-1', mediaSourceData: {Id: 'source-1'},
			audioTransition: {id: 'switch', seekSeconds: 42, startPaused: true}
		});
		const token = createNativePlaybackSourceToken({engine, runtimeContext, video, sourceUrl: 'test.m3u8'});
		props.nativeSourceTokenRef.current = token;
		props.playbackRuntimeContextRef.current = runtimeContext;
		props.onAudioTransitionFailed = jest.fn();
		const {result} = renderHook(() => usePlayerStartupCoordinator(props));
		act(() => {
			result.current.registerPlaybackSource(token);
			video.dispatchEvent(new Event('loadedmetadata'));
			jest.advanceTimersByTime(14999);
		});
		expect(props.onAudioTransitionFailed).not.toHaveBeenCalled();
		act(() => jest.advanceTimersByTime(1));
		expect(props.onAudioTransitionFailed).toHaveBeenCalledWith(token, 'position-restore-timeout');
	});

	it('recovers at the stall position instead of replaying the old paused transition', async () => {
		jest.useFakeTimers();
		const {video, props} = createCoordinatorProps();
		const runtimeContext = createPlaybackRuntimeContext({
			generation: 1, itemId: 'item-1', mediaSourceData: {Id: 'source-1'},
			audioTransition: {id: 'old', seekSeconds: 42, startPaused: true}
		});
		const token = createNativePlaybackSourceToken({
			engine: 'hls.js', runtimeContext, video, sourceUrl: 'test.m3u8', runtimeResumeSeconds: 1663.45
		});
		props.nativeSourceTokenRef.current = token;
		props.playbackRuntimeContextRef.current = runtimeContext;
		const {result} = renderHook(() => usePlayerStartupCoordinator(props));
		act(() => {
			result.current.registerPlaybackSource(token, {engineReady: false});
			result.current.reportPlaybackEngineReady(token);
			video.dispatchEvent(new Event('loadedmetadata'));
			jest.advanceTimersByTime(6000);
		});
		expect(video.currentTime).toBe(1663.45);
		expect(video.play).not.toHaveBeenCalled();
		await act(async () => { video.dispatchEvent(new Event('seeked')); });
		expect(video.play).toHaveBeenCalledTimes(1);
	});

	it('does not accept currentTime alone when seeked never arrives', () => {
		const view = createDiscoveryView(42);
		Object.defineProperty(view.video, 'audioTracks', {value: [{language: 'ja', enabled: true}]});
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));
		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
			view.video.dispatchEvent(new Event('loadedmetadata'));
			jest.advanceTimersByTime(5000);
		});
		expect(view.video.currentTime).toBe(42);
		expect(view.video.play).not.toHaveBeenCalled();
		expect(view.props.onInitialAudioSelectionFallback).toHaveBeenCalledWith(
			expect.objectContaining({reason: 'position-restore-timeout'})
		);
	});

	const startResume = async ({range, muted = false, diagnostics = false} = {}) => {
		const view = createDiscoveryView(1366.846, range);
		const {video, props} = view;
		props.pendingResumeRef = {current: null};
		props.diagnosticsEnabled = diagnostics;
		video.muted = muted;
		Object.defineProperties(video, {
			audioTracks: {value: [{language: 'ja', enabled: true}]},
			paused: {value: false}
		});
		const {result, unmount} = renderHook(() => usePlayerStartupCoordinator(props));
		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
			video.dispatchEvent(new Event('loadedmetadata'));
		});
		await act(async () => { video.dispatchEvent(new Event('seeked')); });
		const update = (time) => {
			video.currentTime = time;
			video.dispatchEvent(new Event('timeupdate'));
		};
		return {result, unmount, ...view, update};
	};

	it.each([false, true])('defers paused native verification until Play (manual seek=%s)', async seek => {
		const {video, props, sourceToken} = createDiscoveryView(42, 'SDR', {
			id: 'switch', startPaused: true, seekSeconds: 1366.846
		});
		props.pendingResumeRef = {current: null};
		Object.defineProperties(video, {
			audioTracks: {value: [{language: 'ja', enabled: true}]},
			readyState: {value: 2},
			paused: {value: true, writable: true}
		});
		const {result} = renderHook(() => usePlayerStartupCoordinator(props));
		act(() => {
			result.current.registerPlaybackSource(sourceToken);
			video.dispatchEvent(new Event('seeked'));
		});
		act(() => jest.advanceTimersByTime(30000));
		expect(video.play).not.toHaveBeenCalled();
		expect(props.pendingResumeRef.current).toBeNull();
		expect(video.muted).toBe(false);
		if (seek) {
			video.currentTime = 1347.007;
			video.dispatchEvent(new Event('seeking'));
			video.dispatchEvent(new Event('seeked'));
		}
		video.paused = false;
		await act(async () => { await result.current.requestPlaybackStart(); });
		expect(props.pendingResumeRef.current).toBe(seek ? null : 1366.846);
		await act(async () => {
			for (const position of [1347.007, 1347.307]) {
				video.currentTime = position;
				video.dispatchEvent(new Event('timeupdate'));
			}
		});
		expect(props.attemptTranscodeFallback.mock.calls).toEqual(seek ? [] : [['native-position-rollback']]);
		expect(props.reportPlaybackStartedOnce).toHaveBeenCalledTimes(seek ? 1 : 0);
		expect(video.muted).toBe(false);
	});

	it('cancels a moving rollback if Back invalidates the source before retry', async () => {
		const {props, update, video, result} = await startResume();
		await act(async () => {
			update(1347.007);
			update(1347.208);
			result.current.invalidatePlaybackSource();
		});
		expect(video.muted).toBe(false);
		expect(props.attemptTranscodeFallback).not.toHaveBeenCalled();
		expect(props.pendingResumeRef.current).toBeNull();
	});

	it.each([true, false])('recovers once from moving preroll before timeout (diagnostics=%s)', async diagnostics => {
		const {props, video, update, result} = await startResume({diagnostics});
		expect(video.muted).toBe(true);
		expect(result.current.awaitingProgress).toBe(true);
		act(() => update(1347.007));
		expect(props.attemptTranscodeFallback).not.toHaveBeenCalled();
		await act(async () => { update(1347.208); });
		expect(props.attemptTranscodeFallback).toHaveBeenCalledWith('native-position-rollback');
		expect(video.pause).toHaveBeenCalledTimes(1);
		expect(video.muted).toBe(false);
		expect(props.pendingResumeRef.current).toBe(1366.846);
		await act(async () => { jest.advanceTimersByTime(PLAYER_PLAYBACK_START_TIMEOUT_MS); });
		expect(props.attemptTranscodeFallback).toHaveBeenCalledTimes(1);
		expect(props.reportPlaybackStartedOnce).not.toHaveBeenCalled();
	});

	it.each([true, false])('keeps the original mute state after short preroll (muted=%s)', async muted => {
		const {props, video, update, result} = await startResume({muted});
		act(() => {
			update(1347);
			update(1364);
			update(1364.3);
			update(1367.256);
			result.current.reportPlaybackEvidence('timeline-progress');
		});
		expect(props.attemptTranscodeFallback).not.toHaveBeenCalled();
		expect(video.muted).toBe(muted);
		expect(props.pendingResumeRef.current).toBeNull();
		expect(props.reportPlaybackStartedOnce).toHaveBeenCalledTimes(1);
	});

	it.each(['HDR10', 'DV'])('does not use early SDR recovery for %s', async range => {
		const {props, video, update, result} = await startResume({range});
		act(() => {
			update(1347);
			update(1347.3);
			result.current.invalidatePlaybackSource();
			update(1347.6);
		});
		expect(video.muted).toBe(false);
		expect(props.pendingResumeRef.current).toBeNull();
		expect(props.attemptTranscodeFallback).not.toHaveBeenCalled();
	});

	const runNativeTimeline = async (action) => {
		const view = createDiscoveryView(1368.467);
		const {video, props} = view;
		props.diagnosticsEnabled = action !== 'disabled';
		Object.defineProperties(video, {
			audioTracks: {value: [{language: 'ja', enabled: true}]},
			webkitDecodedFrameCount: {value: 7, writable: true},
			buffered: {value: {length: 1, start: () => 1350, end: () => 1360}}
		});
		const remove = jest.spyOn(video, 'removeEventListener');
		const {result, unmount} = renderHook(() => usePlayerStartupCoordinator(props));
		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
			video.dispatchEvent(new Event('loadedmetadata'));
		});
		await act(async () => { video.dispatchEvent(new Event('seeked')); });
		expect(video.play).toHaveBeenCalled();
		video.dispatchEvent(new Event('playing'));
		video.currentTime = 1357.018;
		video.dispatchEvent(new Event('timeupdate'));
		for (let i = 0; i < 6; i++) video.dispatchEvent(new Event('playing'));
		video.currentTime += 0.1;
		video.dispatchEvent(new Event('timeupdate'));
		video.webkitDecodedFrameCount++;
		if (action === 'invalidate') act(() => result.current.invalidatePlaybackSource());
		if (action === 'replace') act(() => result.current.registerPlaybackSource(view.sourceToken));
		if (action === 'unmount') unmount();
		if (action === 'progress') {
			video.currentTime = 1369;
			act(() => result.current.reportPlaybackEvidence('timeline-progress'));
		}
		await act(async () => { jest.advanceTimersByTime(PLAYER_PLAYBACK_START_TIMEOUT_MS); });
		const records = props.appendPlaybackDiagnostic.mock.calls.map(([record]) => record)
			.filter(record => record.stage === 'native-timeline');
		return {records, remove, props};
	};

	it('records rollback and partial movement without confirming startup', async () => {
		const {records, props, remove} = await runNativeTimeline('stall');
		expect(records).toHaveLength(1);
		expect(records[0].reason).toBe('timeout');
		expect(records[0].message).toContain('target=1368.467 seeked=1368.467');
		expect(records[0].message).toContain('firstUpdate=1357.018@');
		expect(records[0].message).toMatch(/playing=7\[[^,]+,[^,]+,[^,]+,[^,]+\]/);
		expect(records[0].message).toContain('maxBackward=11.449');
		expect(records[0].message).toContain('forward=0.100 actualBuffer=1350..1360 targetBuffer=none frameDelta=1');
		expect(props.attemptTranscodeFallback).toHaveBeenCalledWith('startup-no-progress');
		expect(remove).toHaveBeenCalledWith('timeupdate', expect.any(Function), true);
	});

	it('finishes the observation once when the clock recovers', async () => {
		const {records, remove} = await runNativeTimeline('progress');
		expect(records.map(record => record.reason)).toEqual(['confirmed']);
		expect(remove).toHaveBeenCalledWith('timeupdate', expect.any(Function), true);
	});

	it.each(['disabled', 'invalidate', 'replace', 'unmount'])('discards native timeline: %s', async (action) => {
		const {records, remove} = await runNativeTimeline(action);
		expect(records).toEqual([]);
		expect(remove.mock.calls.some(([event, , capture]) => event === 'playing' && capture)).toBe(action !== 'disabled');
	});

	it.each(['progress', 'stall', 'cancel'])('waits for the native resume seek and advancing media time: %s', async (action) => {
		const view = createDiscoveryView(42);
		const tracks = Object.assign(new EventTarget(), {length: 0});
		Object.defineProperty(view.video, 'audioTracks', {value: tracks});
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));
		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
			view.video.dispatchEvent(new Event('loadedmetadata'));
		});
		expect(view.video.currentTime).toBe(0);
		act(() => {
			tracks[0] = {language: 'ja', enabled: false};
			tracks.length = 1;
			tracks.dispatchEvent(new Event('addtrack'));
		});
		expect(tracks[0].enabled).toBe(true);
		expect(view.video.currentTime).toBe(42);
		expect(view.video.play).not.toHaveBeenCalled();
		if (action === 'cancel') act(() => result.current.invalidatePlaybackSource());
		await act(async () => { view.video.dispatchEvent(new Event('seeked')); });
		expect(view.video.play).toHaveBeenCalledTimes(action === 'cancel' ? 0 : 1);
		expect(result.current.awaitingProgress).toBe(action !== 'cancel');
		Object.defineProperty(view.video, 'paused', {value: false});
		act(() => { result.current.reportPlaybackEvidence('playing-event'); });
		expect(result.current.awaitingProgress).toBe(action !== 'cancel');
		expect(view.props.reportPlaybackStartedOnce).not.toHaveBeenCalled();
		if (action === 'progress') {
			view.video.currentTime = 42.3;
			act(() => { result.current.reportPlaybackEvidence('timeline-progress'); });
		}
		await act(async () => { jest.advanceTimersByTime(PLAYER_PLAYBACK_START_TIMEOUT_MS); });
		expect(result.current.awaitingProgress).toBe(action === 'stall');
		expect(view.props.reportPlaybackStartedOnce).toHaveBeenCalledTimes(action === 'progress' ? 1 : 0);
		expect(view.props.attemptTranscodeFallback).toHaveBeenCalledTimes(action === 'stall' ? 1 : 0);
	});

	it.each(['addtrack', 'silent'])('selects late tracks after slow metadata (%s)', async (arrival) => {
		const view = createDiscoveryView();
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));
		act(() => { result.current.registerPlaybackSource(view.sourceToken); });
		const tracks = Object.assign(new EventTarget(), {length: 0});
		act(() => {
			jest.advanceTimersByTime(9500);
			Object.defineProperty(view.video, 'audioTracks', {value: tracks});
			view.video.dispatchEvent(new Event('loadedmetadata'));
			jest.advanceTimersByTime(1000);
		});
		expect(view.video.play).not.toHaveBeenCalled();
		await act(async () => {
			tracks[0] = {language: 'ja', enabled: false};
			tracks.length = 1;
			if (arrival === 'addtrack') tracks.dispatchEvent(new Event('addtrack'));
			else jest.advanceTimersByTime(800);
		});
		expect(tracks[0].enabled).toBe(true);
		expect(view.video.play).toHaveBeenCalledTimes(1);
		expect(view.props.onInitialAudioSelectionFallback).not.toHaveBeenCalled();
		expect(view.props.appendPlaybackDiagnostic).toHaveBeenCalledWith(expect.objectContaining({
			stage: 'initial-native-selection', status: 'applied', message: expect.stringContaining('metadataMs=9500')
		}));
	});

	it.each(['timeout', 'invalidate', 'unmount'])('bounds the post-metadata wait: %s', (action) => {
		const view = createDiscoveryView();
		Object.defineProperty(view.video, 'audioTracks', {value: []});
		const {result, unmount} = renderHook(() => usePlayerStartupCoordinator(view.props));
		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
			view.video.dispatchEvent(new Event('loadedmetadata'));
			jest.advanceTimersByTime(1799);
			view.video.dispatchEvent(new Event('loadedmetadata'));
		});
		const fallback = view.props.onInitialAudioSelectionFallback;
		expect(fallback).not.toHaveBeenCalled();
		if (action === 'invalidate') act(() => result.current.invalidatePlaybackSource());
		if (action === 'unmount') unmount();
		act(() => { jest.advanceTimersByTime(1); });
		const expectedReasons = action === 'timeout' ? ['native-track-discovery-timeout'] : [];
		expect(fallback.mock.calls.map(([outcome]) => outcome.reason)).toEqual(expectedReasons);
		act(() => { jest.advanceTimersByTime(12000); });
		expect(fallback).toHaveBeenCalledTimes(action === 'timeout' ? 1 : 0);
		expect(view.video.play).not.toHaveBeenCalled();
	});

	it.each([false, true])('uses the latest initial-audio fallback while rejecting a replaced source (%s)', async (replaceSource) => {
		const view = createDiscoveryView();
		const previousFallback = jest.fn();
		const currentFallback = jest.fn();
		const {result, rerender} = renderHook((props) => usePlayerStartupCoordinator(props), {
			initialProps: {...view.props, onInitialAudioSelectionFallback: previousFallback}
		});
		act(() => { result.current.registerPlaybackSource(view.sourceToken); });
		rerender({...view.props, onInitialAudioSelectionFallback: currentFallback});
		if (replaceSource) {
			view.props.nativeSourceTokenRef.current = null;
		}
		await act(async () => {
			jest.advanceTimersByTime(9999);
			expect(currentFallback).not.toHaveBeenCalled();
			jest.advanceTimersByTime(1);
			await Promise.resolve();
		});
		expect(previousFallback).not.toHaveBeenCalled();
		const expectedFallback = expect.objectContaining({
			sourceToken: view.sourceToken, audioStreamIndex: 2, reason: 'native-metadata-timeout'
		});
		expect(currentFallback.mock.calls).toEqual(replaceSource ? [] : [[expectedFallback]]);
	});

	it('waits for native audio selection and position restoration before releasing a paused DirectPlay transition', async () => {
		const view = createCoordinatorProps();
		let readyState = 0;
		Object.defineProperty(view.video, 'readyState', {
			configurable: true,
			get: () => readyState
		});
		const nativeTracks = [
			{language: 'en', label: 'English', enabled: true},
			{language: 'ja', label: 'Japanese', enabled: false}
		];
		nativeTracks.addEventListener = jest.fn();
		nativeTracks.removeEventListener = jest.fn();
		Object.defineProperty(view.video, 'audioTracks', {
			configurable: true,
			value: nativeTracks
		});
		const runtimeContext = createPlaybackRuntimeContext({
			generation: 1,
			itemId: 'item-1',
			mediaSourceData: {
				Id: 'source-1',
				MediaStreams: [
					{Type: 'Audio', Index: 1, Language: 'eng'},
					{Type: 'Audio', Index: 2, Language: 'jpn'}
				]
			},
			playMethod: 'DirectPlay',
			selectedAudioTrack: 2,
			requiresInitialNativeAudioSelection: true,
			audioTransition: {id: 'audio-1', startPaused: true, seekSeconds: 42}
		});
		view.sourceToken = createNativePlaybackSourceToken({
			runtimeContext,
			video: view.video,
			sourceUrl: 'video.mkv'
		});
		view.props.playbackRuntimeContextRef.current = runtimeContext;
		view.props.nativeSourceTokenRef.current = view.sourceToken;
		view.props.onAudioTransitionReady = jest.fn();
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
		});
		await waitFor(() => expect(result.current.status).toBe('waiting-audio'));
		expect(view.props.onAudioTransitionReady).not.toHaveBeenCalled();
		expect(nativeTracks[0].enabled).toBe(true);
		expect(nativeTracks[1].enabled).toBe(false);

		act(() => {
			readyState = 1;
			view.video.dispatchEvent(new Event('loadedmetadata'));
			view.video.dispatchEvent(new Event('seeked'));
		});
		expect(view.props.onAudioTransitionReady).not.toHaveBeenCalled();
		act(() => {
			readyState = 2;
			view.video.dispatchEvent(new Event('loadeddata'));
		});

		await waitFor(() => expect(view.props.onAudioTransitionReady).toHaveBeenCalledWith(
			view.sourceToken,
			{started: false}
		));
		expect(view.video.currentTime).toBe(42);
		expect(nativeTracks[0].enabled).toBe(false);
		expect(nativeTracks[1].enabled).toBe(true);
		expect(view.video.play).not.toHaveBeenCalled();
	});

	it('routes native audio-selection failure through runtime rollback instead of initial fallback', async () => {
		jest.useFakeTimers();
		const view = createCoordinatorProps();
		Object.defineProperty(view.video, 'readyState', {
			configurable: true,
			value: 1
		});
		const nativeTracks = [];
		nativeTracks.addEventListener = jest.fn();
		nativeTracks.removeEventListener = jest.fn();
		Object.defineProperty(view.video, 'audioTracks', {
			configurable: true,
			value: nativeTracks
		});
		const runtimeContext = createPlaybackRuntimeContext({
			generation: 1,
			itemId: 'item-1',
			mediaSourceData: {
				Id: 'source-1',
				MediaStreams: [
					{Type: 'Audio', Index: 1, Language: 'eng'},
					{Type: 'Audio', Index: 2, Language: 'jpn'}
				]
			},
			playMethod: 'DirectPlay',
			selectedAudioTrack: 2,
			requiresInitialNativeAudioSelection: true,
			audioTransition: {id: 'audio-1', startPaused: true, seekSeconds: 42}
		});
		view.sourceToken = createNativePlaybackSourceToken({
			runtimeContext,
			video: view.video,
			sourceUrl: 'video.mkv'
		});
		view.props.playbackRuntimeContextRef.current = runtimeContext;
		view.props.nativeSourceTokenRef.current = view.sourceToken;
		view.props.onAudioTransitionFailed = jest.fn().mockResolvedValue(true);
		view.props.onInitialAudioSelectionFallback = jest.fn().mockResolvedValue(true);
		const {result, unmount} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => result.current.registerPlaybackSource(view.sourceToken));
		expect(result.current.status).toBe('waiting-audio');
		act(() => jest.advanceTimersByTime(5000));
		await act(async () => {
			await Promise.resolve();
		});

		expect(view.props.onAudioTransitionFailed).toHaveBeenCalledWith(
			view.sourceToken,
			'native-track-discovery-timeout'
		);
		expect(view.props.onInitialAudioSelectionFallback).not.toHaveBeenCalled();
		expect(view.video.play).not.toHaveBeenCalled();
		unmount();
	});

	it('restores a non-default native audio track and position before completing rollback', async () => {
		const view = createCoordinatorProps();
		let readyState = 0;
		Object.defineProperty(view.video, 'readyState', {
			configurable: true,
			get: () => readyState
		});
		const nativeTracks = [
			{language: 'en', label: 'English', enabled: true},
			{language: 'ja', label: 'Japanese', enabled: false}
		];
		nativeTracks.addEventListener = jest.fn();
		nativeTracks.removeEventListener = jest.fn();
		Object.defineProperty(view.video, 'audioTracks', {
			configurable: true,
			value: nativeTracks
		});
		const runtimeContext = createPlaybackRuntimeContext({
			generation: 1,
			itemId: 'item-1',
			mediaSourceData: {
				Id: 'source-1',
				MediaStreams: [
					{Type: 'Audio', Index: 1, Language: 'eng'},
					{Type: 'Audio', Index: 2, Language: 'jpn'}
				]
			},
			playMethod: 'DirectPlay',
			selectedAudioTrack: 2,
			requiresInitialNativeAudioSelection: true,
			audioTransition: {id: 'audio-1', startPaused: true, rollback: true, seekSeconds: 42}
		});
		view.sourceToken = createNativePlaybackSourceToken({
			runtimeContext,
			video: view.video,
			sourceUrl: 'video.mkv'
		});
		view.props.playbackRuntimeContextRef.current = runtimeContext;
		view.props.nativeSourceTokenRef.current = view.sourceToken;
		view.props.onAudioTransitionReady = jest.fn();
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => result.current.registerPlaybackSource(view.sourceToken));
		await waitFor(() => expect(result.current.status).toBe('waiting-audio'));
		act(() => {
			readyState = 1;
			view.video.dispatchEvent(new Event('loadedmetadata'));
			view.video.dispatchEvent(new Event('seeked'));
		});
		expect(view.props.onAudioTransitionReady).not.toHaveBeenCalled();
		act(() => {
			readyState = 2;
			view.video.dispatchEvent(new Event('loadeddata'));
		});

		await waitFor(() => expect(view.props.onAudioTransitionReady).toHaveBeenCalled());
		expect(view.video.currentTime).toBe(42);
		expect(nativeTracks[0].enabled).toBe(false);
		expect(nativeTracks[1].enabled).toBe(true);
		expect(view.video.play).not.toHaveBeenCalled();
	});

	it('fails an active audio transition before attempting generic startup recovery', async () => {
		const view = createCoordinatorProps();
		const error = new Error('codec not supported');
		error.name = 'NotSupportedError';
		view.video.play.mockRejectedValue(error);
		view.props.onAudioTransitionFailed = jest.fn().mockResolvedValue(true);
		view.sourceToken = Object.freeze({
			...view.sourceToken,
			runtimeContext: Object.freeze({
				...view.sourceToken.runtimeContext,
				audioTransition: Object.freeze({id: 'audio-1'})
			})
		});
		view.props.nativeSourceTokenRef.current = view.sourceToken;
		view.props.playbackRuntimeContextRef.current = view.sourceToken.runtimeContext;
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => result.current.registerPlaybackSource(view.sourceToken));
		await waitFor(() => expect(view.props.onAudioTransitionFailed).toHaveBeenCalledWith(
			view.sourceToken,
			'Format not supported'
		));
		expect(view.props.attemptTranscodeFallback).not.toHaveBeenCalled();
	});

	it('rejects playback evidence and direct start requests before engine readiness', async () => {
		const view = createCoordinatorProps();
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken, {engineReady: false});
		});
		await waitFor(() => expect(result.current.status).toBe('waiting-engine'));

		await act(async () => {
			expect(result.current.reportPlaybackEvidence(
				'playing-event',
				view.sourceToken
			)).toBe(false);
			await expect(result.current.requestPlaybackStart()).resolves.toBe(false);
		});

		expect(view.video.play).not.toHaveBeenCalled();
		expect(view.props.reportPlaybackStartedOnce).not.toHaveBeenCalled();
	});

	it('identifies server subtitle transcode preparation while HLS.js is bootstrapping', async () => {
		const view = createCoordinatorProps();
		view.sourceToken = Object.freeze({
			...view.sourceToken,
			engine: 'hls.js',
			serverBurnIn: true
		});
		view.props.nativeSourceTokenRef.current = view.sourceToken;
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken, {engineReady: false});
		});

		await waitFor(() => {
			expect(view.props.setLoadingStatusMessage).toHaveBeenCalledWith(
				'Preparing server subtitle transcode...'
			);
		});
		expect(view.video.play).not.toHaveBeenCalled();
	});

	it('keeps client subtitle readiness independent from HLS engine readiness', async () => {
		const view = configureClientSubtitleSource(createCoordinatorProps());
		const {result, rerender} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken, {engineReady: false});
		});
		act(() => {
			result.current.reportPlaybackEngineReady(
				view.sourceToken,
				'first-fragment-buffered'
			);
		});
		await waitFor(() => expect(result.current.status).toBe('waiting-subtitles'));
		expect(view.video.play).not.toHaveBeenCalled();

		markClientSubtitleReady(view);
		rerender();
		await waitFor(() => expect(view.video.play).toHaveBeenCalledTimes(1));
	});

	it('does not let a previous source renderer satisfy the new subtitle gate', async () => {
		const view = configureClientSubtitleSource(createCoordinatorProps(), {
			status: 'ready',
			debug: {cacheKey: 'old-item:old-source:0:2'}
		});
		const {result, rerender} = renderHook(() => usePlayerStartupCoordinator(view.props));

		await expectClientSubtitleGateThenStart({view, result, rerender});
	});

	it('requests normal playback after source assignment without waiting for canplay', async () => {
		const view = createCoordinatorProps();
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
		});

		await waitFor(() => expect(view.video.play).toHaveBeenCalledTimes(1));
		await waitFor(() => expect(result.current.status).toBe('started'));
		expect(view.props.reportPlaybackStartedOnce).toHaveBeenCalledTimes(1);
		expect(view.props.startProgressReporting).toHaveBeenCalledTimes(1);
	});

	it('keeps client-rendered subtitles as the only readiness gate before play', async () => {
		const view = configureClientSubtitleSource(createCoordinatorProps());
		const {result, rerender} = renderHook(() => usePlayerStartupCoordinator(view.props));

		await expectClientSubtitleGateThenStart({view, result, rerender});
	});

	it('rejects authoritative start requests while client subtitles are pending', async () => {
		const syncPlayStartupBridge = createSyncPlayStartupBridge();
		syncPlayStartupBridge.registerSyncPlayHandlers({
			shouldBlockAutomaticStart: () => true,
			reportVideoReady: jest.fn().mockResolvedValue(true)
		});
		const view = configureClientSubtitleSource(
			createCoordinatorProps({syncPlayStartupBridge})
		);
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
		});
		await waitFor(() => expect(result.current.status).toBe('waiting-subtitles'));

		await act(async () => {
			await expect(syncPlayStartupBridge.startAuthoritativePlayback()).resolves.toBe(false);
		});

		expect(view.video.play).not.toHaveBeenCalled();
		expect(view.props.reportPlaybackStartedOnce).not.toHaveBeenCalled();
	});

	it('keeps one subtitle deadline when engine readiness rerenders startup', async () => {
		jest.useFakeTimers();
		const view = configureClientSubtitleSource(createCoordinatorProps());
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken, {engineReady: false});
		});
		await act(async () => {
			jest.advanceTimersByTime(10000);
			await Promise.resolve();
		});
		expect(view.props.onSubtitleTimeout).not.toHaveBeenCalled();

		act(() => {
			result.current.reportPlaybackEngineReady(
				view.sourceToken,
				'first-fragment-buffered'
			);
		});
		await act(async () => {
			jest.advanceTimersByTime(PLAYER_SUBTITLE_STARTUP_TIMEOUT_MS - 10000);
			await Promise.resolve();
		});

		expect(view.props.onSubtitleTimeout).toHaveBeenCalledTimes(1);
		expect(view.video.play).not.toHaveBeenCalled();
	});

	it('cancels the subtitle deadline when renderer preparation fails explicitly', async () => {
		jest.useFakeTimers();
		const view = configureClientSubtitleSource(createCoordinatorProps());
		const {result, rerender} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
		});
		await act(async () => {
			jest.advanceTimersByTime(10000);
			await Promise.resolve();
		});

		view.props.subtitleRendererState = {status: 'fetch-failed'};
		rerender();
		await act(async () => {
			jest.advanceTimersByTime(PLAYER_SUBTITLE_STARTUP_TIMEOUT_MS);
			await Promise.resolve();
		});

		expect(view.props.onSubtitleTimeout).not.toHaveBeenCalled();
	});

	it('accepts playback evidence while play is pending and ignores its late rejection', async () => {
		const deferredPlay = createDeferred();
		const view = createCoordinatorProps();
		view.video.play.mockReturnValue(deferredPlay.promise);
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
		});
		await waitFor(() => expect(view.video.play).toHaveBeenCalledTimes(1));

		act(() => {
			result.current.reportPlaybackEvidence('playing-event', view.sourceToken);
		});
		expect(view.props.reportPlaybackStartedOnce).toHaveBeenCalledTimes(1);
		expect(view.props.startProgressReporting).toHaveBeenCalledTimes(1);

		await act(async () => {
			deferredPlay.reject(new Error('late failure'));
			await Promise.resolve();
		});
		expect(view.props.showPlaybackError).not.toHaveBeenCalled();
		expect(view.props.attemptTranscodeFallback).not.toHaveBeenCalled();
	});

	it('uses one post-play deadline before attempting DirectPlay fallback', async () => {
		jest.useFakeTimers();
		const deferredPlay = createDeferred();
		const view = createCoordinatorProps();
		view.video.play.mockReturnValue(deferredPlay.promise);
		view.props.attemptTranscodeFallback.mockResolvedValue(true);
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
		});
		await act(async () => {
			await Promise.resolve();
		});
		expect(view.video.play).toHaveBeenCalledTimes(1);

		await act(async () => {
			jest.advanceTimersByTime(PLAYER_PLAYBACK_START_TIMEOUT_MS);
			await Promise.resolve();
		});
		expect(view.props.attemptTranscodeFallback).toHaveBeenCalledTimes(1);
		expect(view.props.attemptTranscodeFallback).toHaveBeenCalledWith('startup-no-progress');
		expect(view.props.showPlaybackError).not.toHaveBeenCalled();
	});

	it('contains rejected DirectPlay fallback requests and shows one terminal error', async () => {
		jest.useFakeTimers();
		const deferredPlay = createDeferred();
		const view = createCoordinatorProps();
		view.video.play.mockReturnValue(deferredPlay.promise);
		view.props.attemptTranscodeFallback.mockRejectedValue(new Error('fallback failed'));
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
		});
		await act(async () => {
			await Promise.resolve();
		});

		await act(async () => {
			jest.advanceTimersByTime(PLAYER_PLAYBACK_START_TIMEOUT_MS);
			await Promise.resolve();
			await Promise.resolve();
		});

		expect(view.props.attemptTranscodeFallback).toHaveBeenCalledTimes(1);
		expect(view.props.showPlaybackError).toHaveBeenCalledTimes(1);
		expect(view.props.showPlaybackError).toHaveBeenCalledWith(
			'The media did not begin loading or playing. Please retry or go back.',
			{detachMedia: true}
		);
	});

	it('waits for authoritative SyncPlay start and completes playback exactly once', async () => {
		const syncPlayStartupBridge = createSyncPlayStartupBridge();
		const reportVideoReady = jest.fn().mockResolvedValue(true);
		syncPlayStartupBridge.registerSyncPlayHandlers({
			shouldBlockAutomaticStart: () => true,
			reportVideoReady
		});
		const view = createCoordinatorProps({syncPlayStartupBridge});
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
		});
		await waitFor(() => expect(result.current.status).toBe('waiting-syncplay'));
		expect(reportVideoReady).toHaveBeenCalledTimes(1);
		expect(view.video.play).not.toHaveBeenCalled();

		await act(async () => {
			await expect(syncPlayStartupBridge.startAuthoritativePlayback()).resolves.toBe(true);
			await expect(syncPlayStartupBridge.startAuthoritativePlayback()).resolves.toBe(false);
		});

		expect(view.video.play).toHaveBeenCalledTimes(1);
		expect(view.props.reportPlaybackStartedOnce).toHaveBeenCalledTimes(1);
		expect(view.props.startProgressReporting).toHaveBeenCalledTimes(1);
	});

	it('ignores playback evidence while SyncPlay is waiting for authoritative start', async () => {
		const syncPlayStartupBridge = createSyncPlayStartupBridge();
		syncPlayStartupBridge.registerSyncPlayHandlers({
			shouldBlockAutomaticStart: () => true,
			reportVideoReady: jest.fn().mockResolvedValue(true)
		});
		const view = createCoordinatorProps({syncPlayStartupBridge});
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken);
		});
		await waitFor(() => expect(result.current.status).toBe('waiting-syncplay'));

		act(() => {
			expect(result.current.reportPlaybackEvidence(
				'playing-event',
				view.sourceToken
			)).toBe(false);
		});

		expect(view.props.reportPlaybackStartedOnce).not.toHaveBeenCalled();
		expect(view.props.startProgressReporting).not.toHaveBeenCalled();
	});

	it('does not report SyncPlay ready before the HLS engine is ready', async () => {
		const syncPlayStartupBridge = createSyncPlayStartupBridge();
		const reportVideoReady = jest.fn().mockResolvedValue(true);
		syncPlayStartupBridge.registerSyncPlayHandlers({
			shouldBlockAutomaticStart: () => true,
			reportVideoReady
		});
		const view = createCoordinatorProps({syncPlayStartupBridge});
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));

		act(() => {
			result.current.registerPlaybackSource(view.sourceToken, {engineReady: false});
		});
		await waitFor(() => expect(result.current.status).toBe('waiting-engine'));
		expect(reportVideoReady).not.toHaveBeenCalled();

		act(() => {
			result.current.reportPlaybackEngineReady(
				view.sourceToken,
				'first-fragment-buffered'
			);
		});
		await waitFor(() => expect(result.current.status).toBe('waiting-syncplay'));
		expect(reportVideoReady).toHaveBeenCalledTimes(1);
		expect(view.video.play).not.toHaveBeenCalled();
	});

	it.each([5, 10, 15, 20, 30])('honors the %s-second eligible native HLS budget with pending play', async (seconds) => {
		jest.useFakeTimers();
		const view = createCoordinatorProps();
		view.video.play.mockReturnValue(new Promise(() => {}));
		view.sourceToken = createNativePlaybackSourceToken({
			runtimeContext: view.props.playbackRuntimeContextRef.current,
			video: view.video,
			sourceUrl: 'video.m3u8',
			engine: 'native-hls',
			nativeHlsFallbackTimeoutMs: seconds * 1000
		});
		view.props.nativeSourceTokenRef.current = view.sourceToken;
		const {result} = renderHook(() => usePlayerStartupCoordinator(view.props));
		act(() => { result.current.registerPlaybackSource(view.sourceToken); });
		await act(async () => { await Promise.resolve(); });
		expect(view.video.play).toHaveBeenCalledTimes(1);
		await act(async () => { jest.advanceTimersByTime(Math.max(12000, seconds * 1000) - 1); });
		expect(view.props.attemptTranscodeFallback).not.toHaveBeenCalled();
		expect(view.props.showPlaybackError).not.toHaveBeenCalled();
		await act(async () => { jest.advanceTimersByTime(1); });
		expect(view.props.attemptTranscodeFallback).toHaveBeenCalledTimes(1);
	});

});

describe('visual playback readiness', () => {
	const start = async (engine, muted = false) => {
		const {video, props, sourceToken} = createCoordinatorProps();
		video.muted = muted;
		video.play.mockImplementation(async () => {
			expect(video.muted).toBe(true);
		});
		Object.defineProperties(video, {paused: {value: false}, readyState: {value: 3}});
		const token = {...sourceToken, engine};
		props.nativeSourceTokenRef.current = token;
		props.diagnosticsEnabled = true;
		const view = renderHook(() => usePlayerStartupCoordinator(props));
		await act(async () => { view.result.current.registerPlaybackSource(token); });
		const update = (time, event = 'timeupdate') => act(() => {
			video.currentTime = time;
			video.dispatchEvent(new Event(event));
		});
		return {...view, video, props, token, update};
	};

	it.each(['native', 'native-hls', 'hls.js'])('keeps %s covered after play and seek until cumulative progress', async engine => {
		const {result, props, update, video} = await start(engine);
		update(0, 'playing');
		expect(props.reportPlaybackStartedOnce).toHaveBeenCalledTimes(1);
		expect(result.current.awaitingPicture).toBe(true);
		update(0.2);
		update(0.2, 'seeking');
		update(1386, 'seeked');
		update(1386.1);
		update(1386.2);
		expect(result.current.awaitingPicture).toBe(true);
		expect(video.muted).toBe(true);
		update(1386.26);
		expect(video.muted).toBe(false);
		expect(video.pause).not.toHaveBeenCalled();
		expect(result.current.awaitingPicture).toBe(false);
		expect(props.appendPlaybackDiagnostic).toHaveBeenCalledWith(expect.objectContaining({stage: 'visual-ready'}));
		expect(props.attemptTranscodeFallback).not.toHaveBeenCalled();
	});

	it('preserves intentional mute when the HLS picture is ready', async () => {
		const {video, update, result} = await start('native-hls', true);
		update(0.3);
		expect(result.current.awaitingPicture).toBe(false);
		expect(video.muted).toBe(true);
	});

	it.each(['Back', 'replacement', 'unmount'])('cancels the presentation deadline on %s', async mode => {
		jest.useFakeTimers();
		try {
			const {result, props, token, unmount, update, video} = await start('native-hls');
			act(() => {
				if (mode === 'Back') result.current.invalidatePlaybackSource();
				else if (mode === 'unmount') unmount();
				else {
					const next = {...token, sourceGeneration: 2, video: document.createElement('video')};
					props.nativeSourceTokenRef.current = next;
					result.current.registerPlaybackSource(next, {engineReady: false});
				}
			});
			expect(video.pause).toHaveBeenCalledTimes(1);
			expect(video.muted).toBe(false);
			video.muted = true;
			update(5);
			act(() => jest.advanceTimersByTime(31000));
			expect(video.muted).toBe(true);
			expect(props.showPlaybackError).not.toHaveBeenCalled();
			expect(props.appendPlaybackDiagnostic).not.toHaveBeenCalledWith(expect.objectContaining({stage: 'visual-ready'}));
		} finally {
			jest.useRealTimers();
		}
	});
});
