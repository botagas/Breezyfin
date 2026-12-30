import {renderHook} from '@testing-library/react';
import {usePlayerTrackPopupHandlers} from '../usePlayerTrackPopupHandlers';

it('keeps option listeners stable but dispatches to the latest playback handlers', () => {
	const previous = {handleAudioTrackChange: jest.fn(), handleSubtitleTrackChange: jest.fn()};
	const next = {handleAudioTrackChange: jest.fn(), handleSubtitleTrackChange: jest.fn()};
	const {result, rerender} = renderHook(usePlayerTrackPopupHandlers, {initialProps: previous});
	const before = result.current;
	rerender(next);
	expect(result.current.handleAudioTrackItemClick).toBe(before.handleAudioTrackItemClick);
	expect(result.current.handleSubtitleTrackItemClick).toBe(before.handleSubtitleTrackItemClick);
	before.handleAudioTrackItemClick({currentTarget: {dataset: {trackIndex: '12'}}});
	before.handleSubtitleTrackItemClick({currentTarget: {dataset: {trackIndex: '-1'}}});
	expect(next.handleAudioTrackChange).toHaveBeenCalledWith(12);
	expect(next.handleSubtitleTrackChange).toHaveBeenCalledWith(-1);
	expect(previous.handleAudioTrackChange).not.toHaveBeenCalled();
	expect(previous.handleSubtitleTrackChange).not.toHaveBeenCalled();
});
