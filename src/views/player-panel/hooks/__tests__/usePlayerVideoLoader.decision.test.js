import {act, renderHook} from '@testing-library/react';
import jellyfinService from '../../../../services/jellyfinService';
import {usePlayerVideoLoader} from '../usePlayerVideoLoader';
import {getTransitionPreview} from '../../utils/transitionPreview';
import {createPlaybackGenerationAllocator} from '../../utils/playbackGeneration';
import {createPlaybackRecoveryLedger, PLAYBACK_RECOVERY_KEYS} from '../../utils/playbackRecoveryLedger';

jest.mock('../../../../services/jellyfinService', () => ({
	__esModule: true,
	default: {
		serverUrl: 'https://example.test',
		getItem: jest.fn(),
		getPlaybackInfo: jest.fn(),
		getPlaybackUrl: jest.fn(() => 'https://example.test/Videos/item-1/stream')
	}
}));

const createProps = () => {
	const playbackGenerationRef = {current: 0};
	const video = {
		src: '',
		currentTime: 0,
		canPlayType: jest.fn(() => ''),
		load: jest.fn(),
		addEventListener: jest.fn(),
		removeEventListener: jest.fn()
	};
	return {
		video,
		props: {
			item: {Id: 'item-1', RunTimeTicks: 10000000},
			videoRef: {current: video},
			loadVideoRef: {current: null},
			loadRequestIdRef: {current: 0},
			playbackStartedRef: {current: false},
			resetRecoveryGuards: jest.fn(),
			setLoading: jest.fn(),
			setLoadingStatusMessage: jest.fn(),
			reloadAttemptedRef: {current: false},
			subtitleCompatibilityFallbackAttemptedRef: {current: false},
			lastProgressRef: {current: null},
			setError: jest.fn(),
			seekOffsetRef: {current: 0},
			loadTrackPreferences: jest.fn(),
			playbackOverrideRef: {current: null},
			playbackOptions: {},
			playbackSettingsRef: {current: {}},
			setToastMessage: jest.fn(),
			setMediaSourceData: jest.fn(),
			setDuration: jest.fn(),
			setAudioTracks: jest.fn(),
			setSubtitleTracks: jest.fn(),
			pickPreferredAudio: jest.fn(() => 0),
			pickPreferredSubtitle: jest.fn(() => -1),
			setCurrentAudioTrack: jest.fn(),
			setCurrentSubtitleTrack: jest.fn(),
			attachPlaybackSource: jest.fn(),
			detachPlaybackSource: jest.fn(),
			pendingOverrideClearRef: {current: false},
			showPlaybackError: jest.fn(),
			playbackSessionRef: {current: null},
			appendPlaybackDiagnostic: jest.fn(),
			requestPlaybackDecision: jest.fn().mockResolvedValue(undefined),
			exitInProgressRef: {current: false},
			playbackGenerationRef,
			playbackGenerationAllocator: createPlaybackGenerationAllocator({
				generationRef: playbackGenerationRef
			}),
			playbackRecoveryLedger: createPlaybackRecoveryLedger({
				getCurrentGeneration: () => playbackGenerationRef.current
			}),
			playbackRuntimeContextRef: {current: null},
			videoMountRetryTimerRef: {current: null}
		}
	};
};

describe('usePlayerVideoLoader blocking playback decisions', () => {
	it('retains the admitted manifest across server recovery but not a different movie', async () => {
		const {props} = createProps();
		props.item = {...props.item, Type: 'Movie'};
		const info = {Width: 320, Height: 180, TileWidth: 10, TileHeight: 10, Interval: 10000, ThumbnailCount: 747};
		jellyfinService.getItem.mockClear().mockResolvedValueOnce({
			Id: props.item.Id, Trickplay: {'source-1': {320: info}}
		});
		jellyfinService.getPlaybackInfo.mockResolvedValue({
			MediaSources: [{Id: 'source-1', SupportsDirectPlay: true, MediaStreams: []}]
		});
		props.attachPlaybackSource.mockReturnValue({engine: 'native'});
		let source;
		props.setMediaSourceData.mockImplementation(value => {
			source = typeof value === 'function' ? value(source) : value;
		});
		const {result, rerender} = renderHook(input => usePlayerVideoLoader(input), {initialProps: props});
		await act(async () => { await result.current(); });
		expect(getTransitionPreview(source, 1429.536)?.index).toBe(1);
		props.playbackOverrideRef.current = {seekSeconds: 1386.424};
		await act(async () => { await result.current(); });
		expect(jellyfinService.getItem).toHaveBeenCalledTimes(1);
		expect(getTransitionPreview(source, 1429.536)).toMatchObject({
			index: 1, style: {left: '-200%', top: '-400%'}
		});
		rerender({...props, item: {...props.item, Id: 'item-2'}});
		await act(async () => { await result.current(); });
		expect(source.__itemId).toBe('item-2');
		expect(getTransitionPreview(source, 1429.536)).toBeNull();
	});

	it.each([
		['Movie', 17548100000, 13668460000, 1366.846],
		['Movie', 13668460000, 14141140000, 1414.114],
		['Episode', 17548100000, 0, 0],
		['Episode', 420000000, null, 42]
	])('reconciles %s resume ticks %s with %s on admission', async (Type, cached, fresh, expected) => {
		const {props} = createProps();
		props.item = {...props.item, Type, UserData: {PlaybackPositionTicks: cached}};
		jellyfinService.getItem.mockResolvedValueOnce(fresh === null ? null : {
			Id: props.item.Id, UserData: {PlaybackPositionTicks: fresh}
		});
		jellyfinService.getPlaybackInfo.mockResolvedValueOnce({
			MediaSources: [{Id: 'source-1', SupportsDirectPlay: true, MediaStreams: []}]
		});
		props.attachPlaybackSource.mockReturnValue({engine: 'native'});
		const {result} = renderHook(() => usePlayerVideoLoader(props));
		await act(async () => { await result.current(); });
		expect(props.playbackRuntimeContextRef.current.resumeSeconds).toBe(expected);
		expect(props.item.UserData.PlaybackPositionTicks).toBe(cached);
	});

	it.each([true, false])('distinguishes an explicit start from a confirmed empty manifest (explicit=%s)', async explicit => {
		const {props} = createProps();
		props.item = {...props.item, Type: 'Movie'};
		props.playbackOptions = explicit ? {startTimeTicks: 13670000000, seekSeconds: 1367} : {};
		jellyfinService.getItem.mockReset().mockResolvedValue({Id: props.item.Id});
		jellyfinService.getPlaybackInfo.mockResolvedValueOnce({
			MediaSources: [{Id: 'source-1', SupportsDirectPlay: true, MediaStreams: []}]
		});
		props.attachPlaybackSource.mockReturnValue({engine: 'native'});
		const {result} = renderHook(() => usePlayerVideoLoader(props));
		await act(async () => { await result.current(); });
		expect(jellyfinService.getItem).toHaveBeenCalledTimes(explicit ? 0 : 1);
		expect(props.playbackRuntimeContextRef.current.resumeSeconds).toBe(explicit ? 1367 : 0);
		expect(props.setMediaSourceData).toHaveBeenCalledWith(expect.objectContaining({
			__itemId: props.item.Id, __trickplay: explicit ? undefined : {}
		}));
	});

	it('does not replace explicit restart at zero with server or cached progress', async () => {
		const {props} = createProps();
		const Trickplay = {'source-1': {320: {Interval: 10000}}};
		props.item = {...props.item, Type: 'Movie', Trickplay, UserData: {PlaybackPositionTicks: 420000000}};
		props.playbackOptions = {startTimeTicks: 0};
		jellyfinService.getItem.mockClear();
		jellyfinService.getPlaybackInfo.mockResolvedValueOnce({
			MediaSources: [{Id: 'source-1', SupportsDirectPlay: true, MediaStreams: []}]
		});
		props.attachPlaybackSource.mockReturnValue({engine: 'native'});
		const {result} = renderHook(() => usePlayerVideoLoader(props));
		await act(async () => { await result.current(); });
		expect(jellyfinService.getItem).not.toHaveBeenCalled();
		expect(props.setMediaSourceData).toHaveBeenCalledWith(expect.objectContaining({__trickplay: Trickplay}));
		expect(props.playbackRuntimeContextRef.current.resumeSeconds).toBe(0);
	});

	it('allows one new audio fallback after consent without resetting other recovery limits', async () => {
		const {props} = createProps();
		const ledger = props.playbackRecoveryLedger;
		const {nativeAudioFallback, transcodeFallback} = PLAYBACK_RECOVERY_KEYS;
		props.attachPlaybackSource.mockReturnValue({engine: 'native'});
		ledger.beginGeneration(0, {itemId: props.item.Id});
		ledger.claim(0, nativeAudioFallback);
		ledger.claim(0, transcodeFallback);
		jellyfinService.getPlaybackInfo.mockResolvedValue({
			MediaSources: [{Id: 'source-1', SupportsDirectPlay: true, MediaStreams: [
				{Type: 'Audio', Index: 1, Language: 'jpn', Codec: 'flac'},
				{Type: 'Audio', Index: 16, Language: 'kor', Codec: 'ac3'}
			]}]
		});
		props.playbackOverrideRef.current = {audioStreamIndex: 1, subtitleStreamIndex: -1};
		const {result} = renderHook(() => usePlayerVideoLoader(props));
		await act(async () => { await result.current(false, null, {newAudioSelection: true}); });
		const generation = props.playbackGenerationRef.current;
		expect(ledger.claim(generation, nativeAudioFallback).accepted).toBe(true);
		expect(ledger.claim(generation, nativeAudioFallback).accepted).toBe(false);
		expect(ledger.claim(generation, transcodeFallback).accepted).toBe(false);
		await act(async () => { await result.current(); });
		expect(ledger.claim(props.playbackGenerationRef.current, nativeAudioFallback).accepted).toBe(false);
	});

	it('prepares PlaybackInfo without detaching or mutating the active media source', async () => {
		const {props} = createProps();
		const playbackInfo = {MediaSources: [{
			Id: 'source-2',
			SupportsDirectPlay: true,
			Container: 'mp4',
			MediaStreams: []
		}]};
		jellyfinService.getPlaybackInfo.mockResolvedValue(playbackInfo);
		const {result} = renderHook(() => usePlayerVideoLoader(props));

		let prepared;
		await act(async () => {
			prepared = await result.current.preparePlaybackPlan({
				playbackOverride: {audioStreamIndex: 2}
			});
		});

		expect(prepared.playbackInfo).toEqual(playbackInfo);
		expect(prepared.kind).toBe('PlaybackPlan');
		expect(props.detachPlaybackSource).not.toHaveBeenCalled();
		expect(props.attachPlaybackSource).not.toHaveBeenCalled();
		expect(props.setMediaSourceData).not.toHaveBeenCalled();
	});

	it('returns a stale result when recovery replaces an override during PlaybackInfo', async () => {
		const {props} = createProps();
		let resolveInfo;
		jellyfinService.getPlaybackInfo.mockImplementation(() => new Promise((resolve) => {
			resolveInfo = resolve;
		}));
		const {result} = renderHook(() => usePlayerVideoLoader(props));
		let load;
		await act(async () => {
			load = result.current();
		});
		props.playbackOverrideRef.current = {recovery: true};
		let outcome;
		await act(async () => {
			resolveInfo({MediaSources: []});
			outcome = await load;
		});
		expect(outcome).toEqual(expect.objectContaining({status: 'stale'}));
		expect(props.detachPlaybackSource).not.toHaveBeenCalled();
		expect(props.attachPlaybackSource).not.toHaveBeenCalled();
	});

	it('rejects a prepared plan for another item before detaching the active source', async () => {
		const {props} = createProps();
		jellyfinService.getPlaybackInfo.mockResolvedValue({MediaSources: [{
			Id: 'source-2',
			SupportsDirectPlay: true,
			Container: 'mp4',
			MediaStreams: []
		}]});
		const {result} = renderHook(() => usePlayerVideoLoader(props));
		let prepared;
		await act(async () => {
			prepared = await result.current.preparePlaybackPlan();
		});

		await act(async () => {
			await result.current(false, null, {
				playbackPlan: {...prepared, itemId: 'replacement-item'}
			});
		});

		expect(props.detachPlaybackSource).not.toHaveBeenCalled();
		expect(props.attachPlaybackSource).not.toHaveBeenCalled();
		expect(props.playbackGenerationRef.current).toBe(0);
	});

	it('does not attach or load a source before a required decision is resolved', async () => {
		const {props, video} = createProps();
		jellyfinService.getPlaybackInfo.mockResolvedValue({
			PlaySessionId: 'session-1',
			MediaSources: [{
				Id: 'source-1',
				RunTimeTicks: 10000000,
				SupportsTranscoding: true,
				TranscodingUrl: '/Videos/item-1/master.m3u8',
				MediaStreams: [
					{Type: 'Video', Codec: 'hevc', VideoRangeType: 'DOVIWithHDR10'},
					{Type: 'Audio', Index: 0, Codec: 'eac3'}
				]
			}],
			__breezyfin: {
				playMethod: 'Transcode',
				dynamicRange: {id: 'DV', displayLabel: 'Dolby Vision'},
				requiredDecision: {
					type: 'dynamic-range-fallback',
					mediaSourceId: 'source-1',
					proposedRange: 'hdr10',
					reason: 'video-codec-not-copy'
				}
			}
		});
		const {result} = renderHook(() => usePlayerVideoLoader(props));

		await act(async () => {
			await result.current();
		});

		expect(props.requestPlaybackDecision).toHaveBeenCalledWith(expect.objectContaining({
			type: 'dynamic-range-fallback',
			itemId: 'item-1',
			mediaSourceId: 'source-1',
			generation: 1
		}));
		expect(video.src).toBe('');
		expect(video.load).not.toHaveBeenCalled();
		expect(props.attachPlaybackSource).not.toHaveBeenCalled();
		expect(props.detachPlaybackSource).toHaveBeenCalledWith(expect.objectContaining({
			reason: 'new-playback-load'
		}));
		expect(props.playbackSessionRef.current).toEqual(expect.objectContaining({
			playSessionId: 'session-1'
		}));
		expect(props.appendPlaybackDiagnostic).toHaveBeenCalledWith(expect.objectContaining({
			scope: 'dynamic-range',
			stage: 'required-decision'
		}));
	});

	it('hands a resolved HLS burn-in source to the source pipeline without loading media itself', async () => {
		const {props, video} = createProps();
		props.attachPlaybackSource.mockReturnValue({sourceGeneration: 1});
		jellyfinService.getPlaybackInfo.mockResolvedValue({
			PlaySessionId: 'session-1',
			MediaSources: [{
				Id: 'source-1',
				RunTimeTicks: 10000000,
				SupportsTranscoding: true,
				TranscodingUrl: '/Videos/item-1/master.m3u8?SubtitleMethod=Encode',
				MediaStreams: [
					{Type: 'Video', Codec: 'h264', VideoRangeType: 'SDR'},
					{Type: 'Audio', Index: 0, Codec: 'aac'},
					{Type: 'Subtitle', Index: 3, Codec: 'ass'}
				]
			}],
			__breezyfin: {
				playMethod: 'Transcode',
				selectedAudioStreamIndex: 0,
				selectedSubtitleStreamIndex: 3,
				subtitlePolicy: {
					requiresBurnIn: true,
					clientRender: false
				}
			}
		});
		const {result} = renderHook(() => usePlayerVideoLoader(props));

		await act(async () => {
			await result.current();
		});

		expect(props.attachPlaybackSource).toHaveBeenCalledWith(expect.objectContaining({
			url: expect.stringContaining('master.m3u8'),
			isHls: true,
			playMethod: 'Transcode',
			serverBurnIn: true,
			runtimeContext: expect.objectContaining({
				generation: 1,
				mediaSourceId: 'source-1'
			})
		}));
		expect(video.load).not.toHaveBeenCalled();
	});

	it('preserves a prepared transition while awaiting the video surface', async () => {
		jest.useFakeTimers();
		const {props, video} = createProps();
		const sourceToken = {sourceGeneration: 1};
		props.attachPlaybackSource.mockReturnValue(sourceToken);
		jellyfinService.getPlaybackInfo.mockResolvedValue({
			PlaySessionId: 'session-2',
			MediaSources: [{
				Id: 'source-2',
				SupportsDirectPlay: true,
				Container: 'mp4',
				MediaStreams: [{Type: 'Audio', Index: 2, Codec: 'aac'}]
			}],
			__breezyfin: {
				playMethod: 'DirectPlay',
				selectedAudioStreamIndex: 2,
				selectedSubtitleStreamIndex: -1
			}
		});
		const {result} = renderHook(() => usePlayerVideoLoader(props));
		let prepared;
		await act(async () => {
			prepared = await result.current.preparePlaybackPlan({
				playbackOverride: {audioStreamIndex: 2}
			});
		});
		props.videoRef.current = null;
		const loadOptions = {
			playbackPlan: prepared,
			transitionId: 'audio-1',
			deferDecisions: true,
			deferTrackState: true,
			suppressErrors: true
		};
		let loadPromise;
		act(() => {
			loadPromise = result.current(false, null, loadOptions);
		});
		expect(props.detachPlaybackSource).not.toHaveBeenCalled();
		expect(props.playbackGenerationRef.current).toBe(0);

		props.videoRef.current = video;
		let outcome;
		await act(async () => {
			jest.advanceTimersByTime(100);
			outcome = await loadPromise;
		});

		expect(outcome).toEqual(expect.objectContaining({status: 'attached', sourceToken}));
		expect(props.attachPlaybackSource).toHaveBeenCalledTimes(1);
		expect(props.setCurrentAudioTrack).not.toHaveBeenCalled();
		expect(props.showPlaybackError).not.toHaveBeenCalled();
		jest.useRealTimers();
	});

	it('settles a suppressed mount failure without allocating or detaching', async () => {
		jest.useFakeTimers();
		const {props} = createProps();
		props.videoRef.current = null;
		const {result} = renderHook(() => usePlayerVideoLoader(props));
		let outcome;
		await act(async () => {
			const loadPromise = result.current(false, null, {suppressErrors: true});
			jest.advanceTimersByTime(2000);
			outcome = await loadPromise;
		});

		expect(outcome).toEqual({status: 'failed', reason: 'video-surface-unavailable'});
		expect(props.detachPlaybackSource).not.toHaveBeenCalled();
		expect(props.playbackGenerationRef.current).toBe(0);
		expect(props.showPlaybackError).not.toHaveBeenCalled();
		jest.useRealTimers();
	});
});
