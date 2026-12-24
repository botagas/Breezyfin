import {JELLYFIN_TICKS_PER_SECOND} from '../../../constants/time';

export const getSkipPromptPresentation = ({
	requestedVisible,
	loading,
	startupStatus,
	error,
	decision,
	trackTransitionActive,
	isActive,
	currentTime,
	duration,
	currentSkipSegment,
	showNextEpisodePrompt
}) => {
	const blocked = !isActive || Boolean(loading || error || decision || trackTransitionActive) ||
		(startupStatus !== 'started' && startupStatus !== 'paused');
	const ticks = currentTime * JELLYFIN_TICKS_PER_SECOND;
	const insideSegment = currentSkipSegment && Number.isFinite(ticks) &&
		ticks >= currentSkipSegment.StartTicks && ticks < currentSkipSegment.EndTicks;
	const insideFinalMinute = showNextEpisodePrompt && Number.isFinite(duration) &&
		Number.isFinite(currentTime) && currentTime < duration && currentTime >= duration - 60;
	return {blocked, visible: !blocked && requestedVisible && Boolean(insideSegment || insideFinalMinute)};
};
