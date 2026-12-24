import {act, renderHook} from '@testing-library/react';
import {usePlayerPlaybackDecision} from '../usePlayerPlaybackDecision';

import {
	AUDIO_TRANSITION_PROGRESS_BARRIER_TIMEOUT_MS,
	usePlayerAudioTransition
} from '../usePlayerAudioTransition';

const createDeferred = () => {
	let resolve;
	let reject;
	const promise = new Promise((next, fail) => {
		resolve = next;
		reject = fail;
	});
	return {promise, resolve, reject};
};

const createProps = () => {
	const video = {
		currentTime: 42,
		paused: false,
		ended: false,
		pause: jest.fn(() => {
			video.paused = true;
		})
	};
	const props = {
		itemId: 'item-1',
		videoRef: {current: video},
		playbackOptions: {},
		playbackOverrideRef: {current: null},
		playbackGenerationRef: {current: 3},
		loadRequestIdRef: {current: 1},
		nativeSourceTokenRef: {current: {itemId: 'item-1', generation: 3}},
		exitInProgressRef: {current: false},
		mediaSourceData: {Id: 'source-1'},
		currentAudioTrack: 1,
		currentSubtitleTrack: 4,
		audioTracks: [{Index: 1}, {Index: 2}],
		subtitleTracks: [{Index: 4, Codec: 'ass'}],
		playbackSessionRef: {current: {playSessionId: 'session-1'}},
		preparePlaybackPlan: jest.fn().mockResolvedValue({
			mediaSource: {},
			session: {playSessionId: 'session-2'},
			tracks: {audio: [], selectedAudioStreamIndex: 2},
			decision: {required: null}
		}),
		requestPlaybackDecision: jest.fn().mockResolvedValue(true),
		loadVideo: null,
		captureSourceDescriptor: jest.fn(() => ({url: 'old-source', playMethod: 'DirectPlay'})),
		restorePlaybackSnapshot: jest.fn().mockResolvedValue(true),
		reportPlaybackProgressNow: jest.fn().mockResolvedValue(true),
		reportPlaybackSessionStopped: jest.fn().mockResolvedValue(true),
		saveAudioSelection: jest.fn(),
		setCurrentAudioTrack: jest.fn(),
		setToastMessage: jest.fn(),
		dismissToast: jest.fn(),
		appendPlaybackDiagnostic: jest.fn(),
		onTerminalFailure: jest.fn()
	};
	props.loadVideo = jest.fn().mockImplementation((force, retry, options) => {
		const sourceToken = {
			itemId: 'item-1',
			generation: 4,
			runtimeContext: {audioTransition: {id: options.transitionId}}
		};
		props.nativeSourceTokenRef.current = sourceToken;
		props.playbackSessionRef.current = {playSessionId: 'session-2'};
		return Promise.resolve({status: 'attached', sourceToken});
	});
	return props;
};

describe('usePlayerAudioTransition', () => {
	it.each([[false, false], [true, false], [false, true]])('keeps the active alternative (paused=%s, replaced=%s)', async (paused, replaced) => {
		const props = createProps();
		const video = props.videoRef.current;
		video.paused = paused;
		video.play = jest.fn().mockResolvedValue(undefined);
		props.nativeSourceTokenRef.current.sourceGeneration = 5;
		const decisionEntry = {stage: 'unsupported-audio-decision', message: 'Audio-only: video-copy-unconfirmed.'};
		props.preparePlaybackPlan.mockResolvedValueOnce({
			diagnostics: [{stage: 'unrelated'}, decisionEntry],
			session: {playSessionId: 'unsupported'},
			tracks: {selectedAudioStreamIndex: 3},
			decision: {required: {type: 'unsupported-audio-switch', proposedTrack: {index: 1}}}
		});
		const {result} = renderHook(() => usePlayerAudioTransition(props));
		await act(async () => { await result.current.requestAudioTransition(3); });
		const {audioSnapshot} = props.requestPlaybackDecision.mock.calls[0][0];
		expect(props.appendPlaybackDiagnostic).toHaveBeenCalledWith(decisionEntry);
		expect(props.appendPlaybackDiagnostic).not.toHaveBeenCalledWith({stage: 'unrelated'});
		if (replaced) props.nativeSourceTokenRef.current = {...props.nativeSourceTokenRef.current, sourceGeneration: 6};
		await act(async () => {
			expect(await result.current.requestAudioTransition(1, audioSnapshot)).toBe(!replaced);
		});
		expect(video.play).toHaveBeenCalledTimes(paused || replaced ? 0 : 1);
		expect(props.saveAudioSelection).toHaveBeenCalledTimes(replaced ? 0 : 1);
		expect(props.preparePlaybackPlan).toHaveBeenCalledTimes(1);
		expect(props.loadVideo).not.toHaveBeenCalled();
		expect(props.playbackSessionRef.current.playSessionId).toBe('session-1');
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it.each([[true, false], [false, false], [true, true], [false, true]])('preserves the controlled switch (paused=%s, convert=%s)', async (paused, convert) => {
		const props = createProps();
		const selected = convert ? 3 : 2;
		if (convert) props.currentSubtitleTrack = -1;
		props.videoRef.current.paused = paused;
		props.handleStop = jest.fn();
		props.setLoading = jest.fn();
		props.setLoadingStatusMessage = jest.fn();
		props.preparePlaybackPlan.mockResolvedValueOnce({
			session: {playSessionId: 'unsupported'},
			tracks: {selectedAudioStreamIndex: 3},
			decision: {required: {type: 'unsupported-audio-switch', canTranscodeAudio: true, proposedTrack: {index: 2}}}
		}).mockResolvedValueOnce({
			session: {playSessionId: 'session-2'},
			tracks: {audio: props.audioTracks, selectedAudioStreamIndex: selected},
			decision: {required: null}
		});
		const {result} = renderHook(() => {
			const decision = usePlayerPlaybackDecision(props);
			const audio = usePlayerAudioTransition({...props, requestPlaybackDecision: decision.requestPlaybackDecision});
			return {...decision, ...audio};
		});
		await act(async () => { await result.current.requestAudioTransition(3); });
		expect(props.videoRef.current.paused).toBe(true);
		props.videoRef.current.currentTime = 0;
		let transition;
		await act(async () => {
			const confirm = () => convert
				? result.current.handleAlternatePlaybackDecision(result.current.requestAudioTransition)
				: result.current.handleConfirmPlaybackDecision('confirm', result.current.requestAudioTransition);
			transition = confirm();
			await confirm();
		});
		expect(props.handleStop).not.toHaveBeenCalled();
		expect(props.loadVideo).toHaveBeenCalledTimes(1);
		expect(props.loadVideo.mock.calls[0][2]).toMatchObject({newAudioSelection: true, deferTrackState: true});
		expect(props.playbackOverrideRef.current).toMatchObject({
			audioStreamIndex: selected, audioOnlyTranscode: convert, subtitleStreamIndex: props.currentSubtitleTrack, seekSeconds: 42,
			audioTransition: {startPaused: paused, seekSeconds: 42}
		});
		expect(props.saveAudioSelection).not.toHaveBeenCalled();
		await act(async () => {
			result.current.handleAudioTransitionReady(props.nativeSourceTokenRef.current);
			await transition;
		});
		expect(props.saveAudioSelection).toHaveBeenCalledWith(selected, props.audioTracks);
		expect(props.appendPlaybackDiagnostic).toHaveBeenCalledWith(expect.objectContaining({
			stage: 'transition-result',
			message: expect.stringContaining(`requested=${selected} negotiated=${selected} applied=${selected} alternativeFor=3 startPaused=${paused}`)
		}));
	});

	it.each(['native-track-verification-failed', 'native-audio-stalled'])('retries %s once with the same position and track', async (reason) => {
		const props = createProps();
		props.preparePlaybackPlan.mockResolvedValueOnce({
			playMethod: 'DirectPlay', session: {playSessionId: 'native'}
		}).mockResolvedValueOnce({
			playMethod: 'DirectStream', session: {playSessionId: 'server'},
			tracks: {selectedAudioStreamIndex: 2}
		});
		const {result} = renderHook(() => usePlayerAudioTransition(props));
		let transition;
		await act(async () => { transition = result.current.requestAudioTransition(2); });
		const failedToken = props.nativeSourceTokenRef.current;
		await act(async () => {
			result.current.handleAudioTransitionFailed(failedToken, reason);
		});
		expect(result.current.handleAudioTransitionReady(failedToken)).toBe(false);
		expect(props.loadVideo.mock.calls[1][2].newAudioSelection).toBe(false);
		expect(props.preparePlaybackPlan.mock.calls[1][0].playbackOverride).toMatchObject({
			audioStreamIndex: 2, subtitleStreamIndex: 4, disableDirectPlay: true, seekSeconds: 42
		});
		expect(props.saveAudioSelection).not.toHaveBeenCalled();
		await act(async () => {
			result.current.handleAudioTransitionReady(props.nativeSourceTokenRef.current);
			await transition;
		});
		expect(props.saveAudioSelection).toHaveBeenCalledTimes(1);
		expect(props.restorePlaybackSnapshot).not.toHaveBeenCalled();
	});

	it('continues after the paused progress barrier reaches its deadline', async () => {
		jest.useFakeTimers();
		const props = createProps();
		const progress = createDeferred();
		props.reportPlaybackProgressNow.mockReturnValue(progress.promise);
		const {result} = renderHook(() => usePlayerAudioTransition(props));
		let transition;

		await act(async () => {
			transition = result.current.requestAudioTransition(2);
			await Promise.resolve();
		});

		expect(props.setToastMessage).toHaveBeenCalledWith(expect.objectContaining({
			key: 'audio-track-switch',
			persistent: true
		}));
		expect(props.preparePlaybackPlan).not.toHaveBeenCalled();

		await act(async () => {
			jest.advanceTimersByTime(AUDIO_TRANSITION_PROGRESS_BARRIER_TIMEOUT_MS);
			await Promise.resolve();
			await Promise.resolve();
		});

		expect(props.preparePlaybackPlan).toHaveBeenCalledTimes(1);
		expect(props.appendPlaybackDiagnostic).toHaveBeenCalledWith(expect.objectContaining({
			stage: 'paused-progress-barrier',
			reason: 'report-timeout'
		}));
		const transitionId = props.loadVideo.mock.calls[0][2].transitionId;
		await act(async () => {
			result.current.handleAudioTransitionReady({
				runtimeContext: {audioTransition: {id: transitionId}}
			});
			await transition;
		});
	});

	it('cancels the paused progress barrier without preparing playback', async () => {
		jest.useFakeTimers();
		const props = createProps();
		props.reportPlaybackProgressNow.mockReturnValue(createDeferred().promise);
		const {result} = renderHook(() => usePlayerAudioTransition(props));
		let transition;

		await act(async () => {
			transition = result.current.requestAudioTransition(2);
			await Promise.resolve();
		});
		act(() => result.current.cancelAudioTransition());
		await act(async () => {
			await transition;
		});

		expect(props.preparePlaybackPlan).not.toHaveBeenCalled();
		expect(jest.getTimerCount()).toBe(0);
	});

	it('prepares before committing and updates selection only after startup readiness', async () => {
		const props = createProps();
		const preparation = createDeferred();
		props.preparePlaybackPlan.mockReturnValue(preparation.promise);
		const {result} = renderHook(() => usePlayerAudioTransition(props));
		let transition;

		await act(async () => {
			transition = result.current.requestAudioTransition(2);
			await Promise.resolve();
		});

		expect(props.videoRef.current.pause).toHaveBeenCalledTimes(1);
		expect(props.loadVideo).not.toHaveBeenCalled();
		expect(props.setCurrentAudioTrack).not.toHaveBeenCalled();

		await act(async () => {
			preparation.resolve({
				mediaSource: {},
				session: {playSessionId: 'session-2'},
				tracks: {audio: [], selectedAudioStreamIndex: 2},
				decision: {required: null}
			});
			await Promise.resolve();
			await Promise.resolve();
		});
		const transitionId = props.loadVideo.mock.calls[0][2].transitionId;
		await act(async () => {
			result.current.handleAudioTransitionReady({
				runtimeContext: {audioTransition: {id: transitionId}}
			});
			await transition;
		});

		expect(props.setCurrentAudioTrack).toHaveBeenCalledWith(2);
		expect(props.saveAudioSelection).toHaveBeenCalledWith(2, props.audioTracks);
		expect(props.reportPlaybackSessionStopped).toHaveBeenCalledWith({
			itemId: 'item-1',
			positionTicks: 420000000,
			session: {playSessionId: 'session-1'}
		});
		expect(props.restorePlaybackSnapshot).not.toHaveBeenCalled();
	});

	it('keeps the previous source attached when preparation fails', async () => {
		const props = createProps();
		props.preparePlaybackPlan.mockRejectedValue(new Error('negotiation failed'));
		const {result} = renderHook(() => usePlayerAudioTransition(props));

		await act(async () => {
			await result.current.requestAudioTransition(2);
		});

		expect(props.loadVideo).not.toHaveBeenCalled();
		expect(props.restorePlaybackSnapshot).not.toHaveBeenCalled();
		expect(props.setCurrentAudioTrack).not.toHaveBeenCalled();
		expect(props.setToastMessage).toHaveBeenLastCalledWith(expect.objectContaining({
			message: expect.stringContaining('Previous track restored')
		}));
	});

	it('cancels deferred preparation when the active item changes', async () => {
		const props = createProps();
		const preparation = createDeferred();
		props.preparePlaybackPlan.mockReturnValue(preparation.promise);
		const {result, rerender} = renderHook(() => usePlayerAudioTransition(props));

		let transition;
		await act(async () => {
			transition = result.current.requestAudioTransition(2);
			await Promise.resolve();
		});
		props.itemId = 'item-2';
		rerender();

		await act(async () => {
			preparation.resolve({
				mediaSource: {},
				session: {playSessionId: 'session-2'},
				tracks: {audio: [], selectedAudioStreamIndex: 2},
				decision: {required: null}
			});
			await transition;
		});

		expect(props.loadVideo).not.toHaveBeenCalled();
		expect(props.reportPlaybackSessionStopped).toHaveBeenCalledWith(expect.objectContaining({
			session: {playSessionId: 'session-2'}
		}));
		expect(result.current.active).toBe(false);
	});

	it('uses the authoritative SyncPlay position when preparing a replacement', async () => {
		const props = createProps();
		props.resolveTransitionPosition = jest.fn(() => 55);
		const {result} = renderHook(() => usePlayerAudioTransition(props));
		let transition;

		await act(async () => {
			transition = result.current.requestAudioTransition(2);
			await Promise.resolve();
			await Promise.resolve();
		});
		const preparedOverride = props.preparePlaybackPlan.mock.calls[0][0].playbackOverride;
		expect(preparedOverride.seekSeconds).toBe(55);
		expect(preparedOverride.audioTransition.seekSeconds).toBe(55);

		const transitionId = props.loadVideo.mock.calls[0][2].transitionId;
		await act(async () => {
			result.current.handleAudioTransitionReady({
				runtimeContext: {audioTransition: {id: transitionId}}
			});
			await transition;
		});
	});

	it('queues a prepared playback decision without replacing the active source', async () => {
		const props = createProps();
		props.preparePlaybackPlan.mockResolvedValue({
			mediaSource: {Id: 'source-2'},
			session: {playSessionId: 'session-2'},
			tracks: {audio: [], selectedAudioStreamIndex: 2},
			decision: {
				required: {type: 'dynamic-range-fallback', proposedRange: 'sdr'}
			}
		});
		const {result} = renderHook(() => usePlayerAudioTransition(props));

		await act(async () => {
			await result.current.requestAudioTransition(2);
		});

		expect(props.loadVideo).not.toHaveBeenCalled();
		expect(props.reportPlaybackSessionStopped).toHaveBeenCalledWith(expect.objectContaining({
			session: {playSessionId: 'session-2'}
		}));
		expect(props.requestPlaybackDecision).toHaveBeenCalledWith(expect.objectContaining({
			type: 'dynamic-range-fallback',
			audioStreamIndex: 2,
			pendingAudioSelection: true,
			generation: 3,
			mediaSourceId: 'source-2',
			resumeTicks: 420000000,
			runtime: false
		}));
	});

	it('rolls a committed replacement back to the previous source and leaves it paused', async () => {
		const props = createProps();
		const {result} = renderHook(() => usePlayerAudioTransition(props));
		let transition;

		await act(async () => {
			transition = result.current.requestAudioTransition(2);
			await Promise.resolve();
			await Promise.resolve();
		});
		const transitionId = props.loadVideo.mock.calls[0][2].transitionId;
		await act(async () => {
			result.current.handleAudioTransitionFailed({
				runtimeContext: {audioTransition: {id: transitionId}}
			}, 'replacement-failed');
			await Promise.resolve();
		});
		expect(props.restorePlaybackSnapshot).toHaveBeenCalledWith(
			expect.objectContaining({
				currentAudioTrack: 1,
				position: 42,
				subtitleTracks: props.subtitleTracks
			}),
			transitionId
		);

		await act(async () => {
			result.current.handleAudioTransitionReady({
				runtimeContext: {audioTransition: {id: transitionId, rollback: true}}
			});
			await transition;
		});

		expect(props.setCurrentAudioTrack).not.toHaveBeenCalled();
		expect(props.reportPlaybackSessionStopped).toHaveBeenCalledWith({
			itemId: 'item-1',
			positionTicks: 420000000,
			session: {playSessionId: 'session-2'}
		});
		expect(props.reportPlaybackSessionStopped).not.toHaveBeenCalledWith(expect.objectContaining({
			session: {playSessionId: 'session-1'}
		}));
		expect(props.onTerminalFailure).not.toHaveBeenCalled();
		expect(props.setToastMessage).toHaveBeenLastCalledWith(expect.objectContaining({
			message: expect.stringContaining('Previous track restored')
		}));
	});

	it('queues the captured old session for closure when cancelled after swapping', async () => {
		const props = createProps();
		const {result} = renderHook(() => usePlayerAudioTransition(props));
		let transition;

		await act(async () => {
			transition = result.current.requestAudioTransition(2);
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(props.loadVideo).toHaveBeenCalledTimes(1);

		act(() => result.current.cancelAudioTransition());
		await act(async () => {
			await transition;
		});

		expect(props.reportPlaybackSessionStopped).toHaveBeenCalledWith({
			itemId: 'item-1',
			positionTicks: 420000000,
			session: {playSessionId: 'session-1'}
		});
	});

	it('closes an unused replacement session when cancelled before source attachment', async () => {
		const props = createProps();
		const attachment = createDeferred();
		props.loadVideo.mockReturnValue(attachment.promise);
		const {result} = renderHook(() => usePlayerAudioTransition(props));
		let transition;

		await act(async () => {
			transition = result.current.requestAudioTransition(2);
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(props.loadVideo).toHaveBeenCalledTimes(1);
		act(() => result.current.cancelAudioTransition());
		await act(async () => {
			attachment.resolve({status: 'stale', reason: 'cancelled'});
			await transition;
		});

		expect(props.reportPlaybackSessionStopped).toHaveBeenCalledWith({
			itemId: 'item-1',
			positionTicks: 420000000,
			session: {playSessionId: 'session-2'}
		});
		expect(props.reportPlaybackSessionStopped).not.toHaveBeenCalledWith(expect.objectContaining({
			session: {playSessionId: 'session-1'}
		}));
	});

	it.each(['resolve', 'reject'])('does not publish a terminal failure when rollback is cancelled before restore can %s', async (settlement) => {
		const props = createProps();
		const restoration = createDeferred();
		props.restorePlaybackSnapshot.mockReturnValue(restoration.promise);
		const {result} = renderHook(() => usePlayerAudioTransition(props));
		let transition;
		await act(async () => {
			transition = result.current.requestAudioTransition(2);
		});
		const sourceToken = props.nativeSourceTokenRef.current;
		await act(async () => {
			result.current.handleAudioTransitionFailed(sourceToken, 'replacement-failed');
		});
		expect(props.restorePlaybackSnapshot).toHaveBeenCalledTimes(1);
		await act(async () => {
			result.current.cancelAudioTransition();
			if (settlement === 'resolve') restoration.resolve(true);
			else restoration.reject(new Error('restore cancelled'));
			await transition;
		});
		expect(props.onTerminalFailure).not.toHaveBeenCalled();
		expect(result.current.active).toBe(false);
	});

	it('does not restore the old source when a recovery supersedes the replacement load', async () => {
		const props = createProps();
		props.loadVideo.mockImplementation(() => {
			props.playbackOverrideRef.current = {recovery: true};
			props.nativeSourceTokenRef.current = {itemId: 'item-1', generation: 5};
			props.playbackSessionRef.current = {playSessionId: 'recovery-session'};
			return Promise.resolve({status: 'stale', reason: 'superseded'});
		});
		props.restorePlaybackSnapshot.mockResolvedValue(false);
		const {result} = renderHook(() => usePlayerAudioTransition(props));
		await act(async () => {
			await result.current.requestAudioTransition(2);
		});
		expect(props.restorePlaybackSnapshot).not.toHaveBeenCalled();
		expect(props.onTerminalFailure).not.toHaveBeenCalled();
		expect(props.reportPlaybackSessionStopped).toHaveBeenCalledWith(expect.objectContaining({
			session: {playSessionId: 'session-2'}
		}));
		expect(result.current.active).toBe(false);
	});

	it('still reports a genuine rollback restoration failure', async () => {
		const props = createProps();
		props.restorePlaybackSnapshot.mockResolvedValue(false);
		const {result} = renderHook(() => usePlayerAudioTransition(props));
		let transition;
		await act(async () => {
			transition = result.current.requestAudioTransition(2);
		});
		await act(async () => {
			result.current.handleAudioTransitionFailed(props.nativeSourceTokenRef.current, 'replacement-failed');
			await transition;
		});
		expect(props.onTerminalFailure).toHaveBeenCalledTimes(1);
	});

	it('does not stop an ambiguous session reused by the replacement', async () => {
		const props = createProps();
		props.preparePlaybackPlan.mockResolvedValue({
			mediaSource: {},
			session: {playSessionId: 'session-1'},
			tracks: {audio: [], selectedAudioStreamIndex: 2},
			decision: {required: null}
		});
		props.loadVideo.mockImplementation((force, retry, options) => {
			const sourceToken = {
				itemId: 'item-1',
				generation: 4,
				runtimeContext: {audioTransition: {id: options.transitionId}}
			};
			props.nativeSourceTokenRef.current = sourceToken;
			return Promise.resolve({status: 'attached', sourceToken});
		});
		const {result} = renderHook(() => usePlayerAudioTransition(props));
		let transition;

		await act(async () => {
			transition = result.current.requestAudioTransition(2);
			await Promise.resolve();
			await Promise.resolve();
		});
		const transitionId = props.loadVideo.mock.calls[0][2].transitionId;
		await act(async () => {
			result.current.handleAudioTransitionReady({
				runtimeContext: {audioTransition: {id: transitionId}}
			});
			await transition;
		});

		expect(props.reportPlaybackSessionStopped).not.toHaveBeenCalled();
	});
});
