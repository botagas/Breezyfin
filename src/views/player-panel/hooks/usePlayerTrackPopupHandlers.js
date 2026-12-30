import {useCommittedCallback} from '../../../hooks/useCommittedCallback';

export const usePlayerTrackPopupHandlers = ({
	handleAudioTrackChange,
	handleSubtitleTrackChange
}) => {
	const handleAudioTrackItemClick = useCommittedCallback((event) => {
		const trackIndex = Number(event.currentTarget.dataset.trackIndex);
		if (!Number.isFinite(trackIndex)) return;
		handleAudioTrackChange(trackIndex);
	});

	const handleSubtitleTrackItemClick = useCommittedCallback((event) => {
		const trackIndex = Number(event.currentTarget.dataset.trackIndex);
		if (!Number.isFinite(trackIndex)) return;
		handleSubtitleTrackChange(trackIndex);
	});

	return {
		handleAudioTrackItemClick,
		handleSubtitleTrackItemClick
	};
};
