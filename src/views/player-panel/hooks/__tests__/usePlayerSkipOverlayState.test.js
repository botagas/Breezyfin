import {renderHook} from '@testing-library/react';
import {usePlayerSkipOverlayState} from '../usePlayerSkipOverlayState';

it('uses the latest prompt settings without polling storage on playback ticks', () => {
	const promptSettingsRef = {current: {skipIntro: false}};
	const setSkipOverlayVisible = jest.fn();
	const props = {
		promptSettingsRef, setSkipOverlayVisible, nextEpisodePromptStartTicksRef: {current: null},
		mediaSegments: [{Id: 'intro', Type: 'Intro', StartTicks: 0, EndTicks: 200000000}],
		setCurrentSkipSegment: jest.fn(), setShowNextEpisodePrompt: jest.fn(), setSkipCountdown: jest.fn()
	};
	const {result} = renderHook(() => usePlayerSkipOverlayState(props));
	const read = jest.spyOn(Storage.prototype, 'getItem');
	try {
		result.current.checkSkipSegments(3);
		expect(setSkipOverlayVisible).toHaveBeenLastCalledWith(false);
		promptSettingsRef.current = {skipIntro: true};
		result.current.checkSkipSegments(4);
		expect(setSkipOverlayVisible).toHaveBeenLastCalledWith(true);
		expect(read).not.toHaveBeenCalled();
	} finally {
		read.mockRestore();
	}
});
