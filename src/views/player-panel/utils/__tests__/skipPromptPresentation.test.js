import {renderHook} from '@testing-library/react';
import {getSkipPromptPresentation} from '../skipPromptPresentation';
import {usePlayerBackNavigation} from '../../hooks/usePlayerBackNavigation';

const eligible = {
	requestedVisible: true,
	isActive: true,
	startupStatus: 'started',
	currentTime: 10,
	duration: 600,
	currentSkipSegment: {StartTicks: 0, EndTicks: 200000000}
};

describe('skip prompt presentation', () => {
	it.each([
		{loading: true}, {startupStatus: 'starting'}, {startupStatus: 'waiting-subtitles'},
		{error: 'failed'}, {decision: {}}, {trackTransitionActive: true}, {isActive: false}
	])('hides prompts while blocked by %p', (blocker) => {
		expect(getSkipPromptPresentation({...eligible, ...blocker})).toEqual({blocked: true, visible: false});
	});
	it('restores eligible prompts but not expired or dismissed prompts', () => {
		expect(getSkipPromptPresentation(eligible).visible).toBe(true);
		expect(getSkipPromptPresentation({...eligible, currentTime: 25}).visible).toBe(false);
		expect(getSkipPromptPresentation({...eligible, requestedVisible: false}).visible).toBe(false);
	});
	it('keeps next-episode prompts within their eligible final-minute window', () => {
		const next = {...eligible, currentSkipSegment: null, showNextEpisodePrompt: true};
		expect(getSkipPromptPresentation({...next, currentTime: 550}).visible).toBe(true);
		expect(getSkipPromptPresentation({...next, currentTime: 200}).visible).toBe(false);
		expect(getSkipPromptPresentation({...next, currentTime: 600}).visible).toBe(false);
	});
	it('does not consume Back to dismiss a hidden loading prompt', () => {
		const dismiss = jest.fn();
		const back = jest.fn();
		const {result} = renderHook(() => usePlayerBackNavigation({
			skipOverlayVisible: getSkipPromptPresentation({...eligible, loading: true}).visible,
			handleDismissSkipOverlay: dismiss,
			handleBackButton: back
		}));
		result.current.handleInternalBack();
		expect(dismiss).not.toHaveBeenCalled();
		expect(back).toHaveBeenCalledTimes(1);
	});
});
