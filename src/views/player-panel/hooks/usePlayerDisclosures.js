import {useCallback, useState} from 'react';
import {useDisclosureHandlers} from '../../../hooks/useDisclosureHandlers';

const TRACK_KINDS = ['audio', 'subtitle'];

export const usePlayerDisclosures = () => {
	// Sandstone keeps rendering the last list until its closing transition ends.
	const [selector, setSelector] = useState({kind: 'audio', open: false});
	const open = useCallback(kind => setSelector(previous => previous.open ? previous : {kind, open: true}), []);
	const close = useCallback(kind => setSelector(previous => (
		previous.open && previous.kind === kind ? {kind, open: false} : previous
	)), []);
	const handlers = useDisclosureHandlers(TRACK_KINDS, open, close);

	return {
		selector,
		showAudioPopup: selector.open && selector.kind === 'audio',
		showSubtitlePopup: selector.open && selector.kind === 'subtitle',
		openAudioPopup: handlers.audio.open,
		closeAudioPopup: handlers.audio.close,
		openSubtitlePopup: handlers.subtitle.open,
		closeSubtitlePopup: handlers.subtitle.close
	};
};

