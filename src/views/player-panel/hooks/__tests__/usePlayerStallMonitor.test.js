import {act, renderHook} from '@testing-library/react';
import {usePlayerStallMonitor} from '../usePlayerStallMonitor';
import {usePlayerRuntimeDiagnostics} from '../usePlayerRuntimeDiagnostics';

const setup = () => {
	const video = {
		currentTime: 1663.45, readyState: 2, networkState: 2, webkitDecodedFrameCount: 0,
		buffered: {length: 1, start: () => 0, end: () => 1664}
	};
	const token = {engine: 'native-hls', playMethod: 'Transcode', video, sourceUrl: 'test.m3u8?VideoCodec=h264&private=hidden'};
	const pipeline = {
		getActiveSource: jest.fn(() => token),
		isSourceTokenCurrent: jest.fn(() => true),
		recoverHlsStall: jest.fn(() => 'switch-to-hlsjs')
	};
	const props = {
		sourcePipelineControlRef: {current: pipeline}, playbackStartedRef: {current: true},
		attemptTranscodeFallback: jest.fn(), showPlaybackError: jest.fn(), appendPlaybackDiagnostic: jest.fn()
	};
	const view = renderHook(active => usePlayerStallMonitor({...props, active}), {initialProps: true});
	return {video, token, pipeline, props, ...view};
};

describe('runtime playback stalls', () => {
	beforeEach(() => jest.useFakeTimers());
	afterEach(() => jest.useRealTimers());

	it('recovers a frozen transcode and logs buffer evidence without the source URL', () => {
		const {pipeline, props, token} = setup();
		jest.advanceTimersByTime(12000);
		expect(pipeline.recoverHlsStall).toHaveBeenCalledWith(token);
		expect(props.attemptTranscodeFallback).not.toHaveBeenCalled();
		const {message} = props.appendPlaybackDiagnostic.mock.calls[0][0];
		expect(message).toContain('bufferedAhead=0.55');
		expect(message).toContain('requestedVideoCodec=h264');
		expect(message).toContain('noProgressMs=12000');
		expect(message).not.toContain('hidden');
	});

	it('does not recover while the buffer grows, during a decision, or after cleanup', () => {
		const {video, pipeline, rerender, unmount} = setup();
		jest.advanceTimersByTime(9000);
		video.buffered.end = () => 1669;
		jest.advanceTimersByTime(12000);
		rerender(false);
		jest.advanceTimersByTime(18000);
		rerender(true);
		unmount();
		jest.advanceTimersByTime(18000);
		expect(pipeline.recoverHlsStall).not.toHaveBeenCalled();
	});

	it.each(['paused', 'seeking', 'ended'])('excludes %s and replaced sources', state => {
		const {video, token, pipeline} = setup();
		video[state] = true;
		jest.advanceTimersByTime(18000);
		video[state] = false;
		jest.advanceTimersByTime(9000);
		pipeline.getActiveSource.mockReturnValue({...token});
		jest.advanceTimersByTime(9000);
		expect(pipeline.recoverHlsStall).not.toHaveBeenCalled();
	});

	it('offers an error instead of repeating an exhausted HLS recovery', () => {
		const {pipeline, props} = setup();
		pipeline.recoverHlsStall.mockReturnValue('exhausted');
		jest.advanceTimersByTime(12000);
		expect(props.showPlaybackError).toHaveBeenCalledWith(expect.stringMatching(/retry or go back/i), {detachMedia: true});
	});

	it.each(['decline', 'reject', 'replace', 'unmount', 'resume', 'handled'])('settles a single DirectPlay recovery: %s', async outcome => {
		const {token, pipeline, props, unmount} = setup();
		token.engine = 'native';
		token.playMethod = 'DirectPlay';
		let settle;
		props.attemptTranscodeFallback.mockReturnValue(new Promise((resolve, reject) => {
			settle = () => outcome === 'reject' ? reject(new Error('failed')) : resolve(outcome === 'handled');
		}));
		jest.advanceTimersByTime(60000);
		expect(props.attemptTranscodeFallback).toHaveBeenCalledTimes(1);
		if (outcome === 'replace') pipeline.getActiveSource.mockReturnValue({...token});
		if (outcome === 'resume') token.video.currentTime += 1;
		if (outcome === 'unmount') unmount();
		await act(async () => { settle(); });
		expect(props.showPlaybackError).toHaveBeenCalledTimes(['decline', 'reject'].includes(outcome) ? 1 : 0);
	});

	it('keeps DirectPlay on its original recovery path', () => {
		const {token, pipeline, props} = setup();
		token.engine = 'native';
		token.playMethod = 'DirectPlay';
		jest.advanceTimersByTime(12000);
		expect(props.attemptTranscodeFallback).toHaveBeenCalledWith('Playback stalled');
		expect(pipeline.recoverHlsStall).not.toHaveBeenCalled();
	});

	it('retains the last 150 records only while enabled for the current item', () => {
		const {result, rerender} = renderHook(props => usePlayerRuntimeDiagnostics(props), {
			initialProps: {enabled: true, itemId: 'one'}
		});
		act(() => {
			for (let i = 0; i <= 150; i++) result.current.append({message: String(i)});
		});
		expect(result.current.diagnostics).toHaveLength(150);
		expect(result.current.diagnostics[0].message).toBe('1');
		rerender({enabled: true, itemId: 'two'});
		expect(result.current.diagnostics).toEqual([]);
		rerender({enabled: false, itemId: 'two'});
		act(() => result.current.append({message: 'ignored'}));
		expect(result.current.diagnostics).toEqual([]);
	});
});
