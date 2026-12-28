import {act, renderHook} from '@testing-library/react';
import {usePlayerDisclosures} from '../usePlayerDisclosures';

it('keeps one owner through dismissal and ignores late closes from the previous kind', () => {
	const {result} = renderHook(usePlayerDisclosures);
	const {openAudioPopup, openSubtitlePopup, closeAudioPopup, closeSubtitlePopup} = result.current;
	act(openSubtitlePopup);
	act(openAudioPopup);
	expect(result.current).toMatchObject({showAudioPopup: false, showSubtitlePopup: true});
	act(closeSubtitlePopup);
	expect(result.current.selector).toEqual({kind: 'subtitle', open: false});
	act(openAudioPopup);
	act(closeSubtitlePopup);
	expect(result.current).toMatchObject({showAudioPopup: true, showSubtitlePopup: false});
	act(closeAudioPopup);
	expect(result.current.selector).toEqual({kind: 'audio', open: false});
});
