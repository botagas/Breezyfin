import {act, renderHook} from '@testing-library/react';
import {useTrackPreferences} from '../useTrackPreferences';

describe('scoped subtitle preference fallback', () => {
	beforeEach(() => {
		localStorage.clear();
		localStorage.setItem('breezyfinSettings', JSON.stringify({preferredSubtitleLanguage: 'eng'}));
	});

	it.each([false, true])('uses the file default when the preferred language is unavailable (forced: %s)', (isForced) => {
		const fileDefault = {Type: 'Subtitle', Index: 2, Language: 'spa', IsDefault: true, IsForced: isForced};
		const {result} = renderHook(() => useTrackPreferences('movie-1'));
		expect(result.current.resolveDefaultTrackSelection([fileDefault]).selectedSubtitleTrack).toBe(2);
	});

	it('keeps a saved None selection scoped to its show', () => {
		const streams = [{Type: 'Subtitle', Index: 2, Language: 'spa', IsDefault: true}];
		const {result} = renderHook(() => useTrackPreferences('series-1'));
		act(() => result.current.saveSubtitleSelection(-1, streams));
		expect(result.current.resolveDefaultTrackSelection(streams).selectedSubtitleTrack).toBe(-1);
		const {result: otherResult} = renderHook(() => useTrackPreferences('series-2'));
		expect(otherResult.current.resolveDefaultTrackSelection(streams).selectedSubtitleTrack).toBe(2);
	});

	it('leaves subtitles off when there is no usable file default', () => {
		const {result} = renderHook(() => useTrackPreferences('movie-1'));
		expect(result.current.resolveDefaultTrackSelection([{Type: 'Subtitle', Language: 'spa'}]).selectedSubtitleTrack).toBe(-1);
	});

	it('honors global None before a file default', () => {
		localStorage.setItem('breezyfinSettings', JSON.stringify({preferredSubtitleLanguage: 'none'}));
		const {result} = renderHook(() => useTrackPreferences('movie-1'));
		expect(result.current.resolveDefaultTrackSelection([{Type: 'Subtitle', Index: 2, IsDefault: true}]).selectedSubtitleTrack).toBe(-1);
	});

	it('selects a preferred-language track before the file default', () => {
		const {result} = renderHook(() => useTrackPreferences('movie-1'));
		expect(result.current.resolveDefaultTrackSelection([
			{Type: 'Subtitle', Index: 2, Language: 'spa', IsDefault: true},
			{Type: 'Subtitle', Index: 3, Language: 'eng'}
		]).selectedSubtitleTrack).toBe(3);
	});

	it('restores a saved subtitle selection across episodes with different language spellings', () => {
		const {result} = renderHook(() => useTrackPreferences('series-1'));
		act(() => result.current.saveSubtitleSelection(2, [
			{Type: 'Subtitle', Index: 2, Language: 'fre', Title: 'Dialogue'}
		]));
		expect(result.current.resolveDefaultTrackSelection([
			{Type: 'Subtitle', Index: 3, Language: 'eng', IsDefault: true},
			{Type: 'Subtitle', Index: 4, Language: 'fr', Title: 'Dialogue'}
		]).selectedSubtitleTrack).toBe(4);
	});

	it('uses an equivalent global language without preferring a different script', () => {
		localStorage.setItem('breezyfinSettings', JSON.stringify({preferredSubtitleLanguage: 'zho_Hant'}));
		const {result} = renderHook(() => useTrackPreferences('movie-1'));
		expect(result.current.resolveDefaultTrackSelection([
			{Type: 'Subtitle', Index: 2, Language: 'zh-Hans', IsDefault: true},
			{Type: 'Subtitle', Index: 3, Language: 'zh-Hant'}
		]).selectedSubtitleTrack).toBe(3);
	});
});
