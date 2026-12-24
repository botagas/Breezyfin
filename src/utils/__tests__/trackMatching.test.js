import {
	applyNativeAudioTrackSelection,
	createAudioTrackIdentity,
	createSubtitleTrackIdentity,
	getLanguageOrdinal,
	resolveAudioTrackIndex,
	resolveRuntimeTrackIndex,
	resolveSubtitleTrackIndex
} from '../trackMatching';
import {normalizeTrackLanguage} from '../trackLanguage';

describe('track language aliases', () => {
	it('does not let a shared title override the requested language in a partial list', () => {
		const mediaTracks = [
			{Index: 1, Language: 'eng', Title: 'Stereo'},
			{Index: 2, Language: 'kor', Title: 'Stereo'},
			{Index: 3, Language: 'swe', Title: 'Surround'}
		];
		const resolve = runtimeTracks => resolveRuntimeTrackIndex({
			mediaTracks, runtimeTracks, selectedTrackIndex: 2, allowPositionalFallback: true
		});
		expect(resolve([{label: 'Stereo'}]).index).toBe(-1);
		expect(resolve([{language: 'en', label: 'Stereo'}, {language: 'ko'}]).index).toBe(1);
		expect(resolve([{language: 'ko', label: 'Stereo'}, {language: 'en'}]))
			.toEqual({index: 0, method: 'language-title'});
	});

	it('rejects a conflicting language even when the title and position agree', () => {
		expect(resolveRuntimeTrackIndex({
			mediaTracks: [{Index: 1, Language: 'kor', Title: 'Stereo'}],
			runtimeTracks: [{language: 'en', label: 'Stereo'}],
			selectedTrackIndex: 1, allowPositionalFallback: true
		})).toEqual({index: -1, method: 'no-match'});
	});

	it('validates the full 20-to-12 native sequence before selecting Japanese FLAC', () => {
		const mediaTracks = [
			'jpn:flac', 'jpn:dts', 'eng:dts', 'fin:dts', 'fra:dts', 'deu:dts', 'ita:truehd',
			'ita:ac3', 'nor:dts', 'spa:dts', 'por:eac3', 'spa:eac3', 'zho:ac3', 'zho:ac3',
			'dan:ac3', 'kor:ac3', 'swe:ac3', 'heb:ac3', 'eus:ac3', 'cat:ac3'
		].map((entry, i) => {
			const [Language, Codec] = entry.split(':');
			return {Language, Codec, Index: i + 1};
		});
		const audioTracks = 'ja it pt es zh zh da ko sv he eu ca'.split(' ').map(language => ({language, enabled: language === 'ko'}));
		const select = selectedTrackIndex => applyNativeAudioTrackSelection({video: {audioTracks}, mediaTracks, selectedTrackIndex});
		expect(select(2).applied).toBe(false);
		audioTracks.reverse();
		expect(select(1).applied).toBe(false);
		audioTracks.reverse();
		mediaTracks[2].Codec = 'unknown';
		expect(select(1).applied).toBe(false);
		mediaTracks[2].Codec = 'dts';
		expect(select(1)).toMatchObject({applied: true, index: 0, method: 'compatible-native-order'});
		expect(audioTracks.filter(t => t.enabled)).toEqual([audioTracks[0]]);
		expect(select(17)).toMatchObject({applied: true, index: 8, method: 'language-details'});
	});

	it.each(['ko', 'kor'])('does not guess between duplicate Korean tracks from one %s entry', (language) => {
		const mediaTracks = [1, 2].map(Index => ({Index, Language: 'kor', Codec: 'aac', Channels: 2}));
		const video = {audioTracks: [{language, enabled: false}]};
		for (const selectedTrackIndex of [1, 2]) {
			expect(applyNativeAudioTrackSelection({video, mediaTracks, selectedTrackIndex}))
				.toMatchObject({applied: false, method: 'no-match'});
		}
		expect(video.audioTracks[0].enabled).toBe(false);
	});

	it('requires the available details to distinguish the selected source track', () => {
		const mediaTracks = [
			{Index: 1, Language: 'kor', Codec: 'aac', Channels: 2},
			{Index: 2, Language: 'kor', Codec: 'aac', Channels: 6}
		];
		const resolve = channels => resolveRuntimeTrackIndex({
			mediaTracks, selectedTrackIndex: 2, allowPositionalFallback: true,
			runtimeTracks: [{lang: 'ko', codec: 'aac', channels}, {lang: 'en'}]
		});
		expect(resolve(null).index).toBe(-1);
		expect(resolve(6)).toEqual({index: 0, method: 'language-details'});
	});

	it.each([
		[' KOR ', 'ko'], ['fre', 'fr'], ['fra', 'fr'], ['chi', 'zh'], ['zho', 'zh'],
		['zho_Hant', 'zh-hant'], ['por-BR', 'pt-br'], ['por-PT', 'pt-pt'],
		['XYZ', 'xyz'], ['  ', ''], [null, '']
	])('normalizes %p to %p', (value, expected) => {
		expect(normalizeTrackLanguage(value)).toBe(expected);
	});

	it('enables Korean on native playback when an unrelated English track is missing', () => {
		const video = {audioTracks: [{language: 'en', enabled: true}, {language: 'ko', enabled: false}]};
		const result = applyNativeAudioTrackSelection({
			video, mediaTracks: [
				{Index: 1, Language: 'eng'}, {Index: 2, Language: 'eng'}, {Index: 20, Language: 'kor', Codec: 'aac'}
			], selectedTrackIndex: 20
		});
		expect(result).toMatchObject({applied: true, index: 1, method: 'language-details'});
		expect(video.audioTracks.map(track => track.enabled)).toEqual([false, true]);
	});

	it.each([['kor', 'ko'], ['fre', 'fra'], ['xyz', 'XYZ']])('matches HLS audio and subtitle metadata: %s to %s', (source, runtime) => {
		for (const codec of ['aac', 'webvtt']) {
			expect(resolveRuntimeTrackIndex({
				mediaTracks: [{Index: 7, Language: source, Codec: codec}],
				runtimeTracks: [{lang: 'en', codec}, {lang: runtime, codec}],
				selectedTrackIndex: 7
			})).toEqual({index: 1, method: 'language-details'});
		}
	});

	it.each([
		[['kor', 'kor'], ['ko', 'ko'], 1],
		[['kor', 'kor'], ['ko'], -1],
		[['kor', 'ko'], ['KOR', 'kor'], -1],
		[['kor', 'kor'], ['kor', 'ko'], -1]
	])('uses an alias ordinal only for aligned language groups: %j and %j', (media, runtime, index) => {
		expect(resolveRuntimeTrackIndex({
			mediaTracks: media.map((Language, Index) => ({Index, Language})),
			runtimeTracks: runtime.map(lang => ({lang})),
			selectedTrackIndex: 1
		}).index).toBe(index);
	});

	it.each([['por-BR', 'pt-PT'], ['zho-Hant', 'zh-Hans'], ['zho', 'zh-Hant'], ['xyz', 'abc'], ['', '']])(
		'does not use %p as language evidence for %p', (source, runtime) => {
			expect(resolveRuntimeTrackIndex({
				mediaTracks: [{Index: 7, Language: source, Codec: 'aac'}],
				runtimeTracks: [{language: runtime, codec: 'aac'}],
				selectedTrackIndex: 7
			}).index).toBe(-1);
		}
	);

	it('preserves raw-code ordinals in saved identities and refuses unverifiable alias ordinals', () => {
		const tracks = [{Index: 2, Language: 'ko'}, {Index: 3, Language: 'kor'}];
		const intent = createAudioTrackIdentity(tracks[1], tracks);
		expect(intent).toMatchObject({language: 'kor', languageOrdinal: 0});
		expect(resolveAudioTrackIndex({intent, audioStreams: [{Index: 7, Language: 'ko'}]}).method).toBe('no-match');
	});

	it('restores audio and subtitle intents by language and codec across spelling changes', () => {
		const intent = {index: 1, language: 'kor', codec: 'aac'};
		expect(resolveAudioTrackIndex({intent, audioStreams: [{Index: 3, Language: 'ko', Codec: 'aac'}]}).index).toBe(3);
		const subtitleStreams = [{Index: 4, Language: 'ko', Codec: 'srt'}];
		expect(resolveSubtitleTrackIndex({intent: {...intent, codec: 'srt'}, subtitleStreams}).index).toBe(4);
		expect(resolveSubtitleTrackIndex({intent: {off: true}, subtitleStreams}).index).toBe(-1);
	});
});

const audio = (Index, Language, DisplayTitle, extra = {}) => ({
	Index,
	Language,
	DisplayTitle,
	Type: 'Audio',
	...extra
});

const subtitle = (Index, Language, DisplayTitle, extra = {}) => ({
	Index,
	Language,
	DisplayTitle,
	Type: 'Subtitle',
	...extra
});

describe('trackMatching', () => {
	it('computes same-language ordinals from Jellyfin stream order', () => {
		const tracks = [
			audio(0, 'rus', 'RU Dub 1'),
			audio(1, 'rus', 'RU Dub 2'),
			audio(2, 'eng', 'English')
		];
		expect(getLanguageOrdinal(tracks, tracks[0])).toBe(0);
		expect(getLanguageOrdinal(tracks, tracks[1])).toBe(1);
		expect(getLanguageOrdinal(tracks, tracks[2])).toBe(0);
	});

	it('stores richer audio track identity metadata', () => {
		const tracks = [
			audio(0, 'rus', 'RU Dub 1', {Codec: 'aac', Channels: 2}),
			audio(1, 'rus', 'RU Dub 2', {Codec: 'ac3', Channels: 6, IsDefault: true})
		];
		expect(createAudioTrackIdentity(tracks[1], tracks)).toEqual({
			index: 1,
			language: 'rus',
			title: null,
			displayTitle: 'RU Dub 2',
			codec: 'ac3',
			channels: 6,
			isDefault: true,
			languageOrdinal: 1
		});
	});

	it('resolves duplicate-language runtime tracks by same-language ordinal', () => {
		const mediaTracks = [
			audio(0, 'rus', 'RU Dub 1'),
			audio(1, 'rus', 'RU Dub 2'),
			audio(2, 'eng', 'English')
		];
		const runtimeTracks = [
			{language: 'rus', label: ''},
			{language: 'rus', label: ''},
			{language: 'eng', label: ''}
		];
		expect(resolveRuntimeTrackIndex({
			runtimeTracks,
			mediaTracks,
			selectedTrackIndex: 1,
			getLanguage: (track) => track.language,
			getTitle: (track) => track.label
		})).toEqual({index: 1, method: 'same-language-ordinal'});
	});

	it('uses positional fallback only when runtime and media counts align', () => {
		const mediaTracks = [
			audio(5, '', ''),
			audio(6, '', '')
		];
		expect(resolveRuntimeTrackIndex({
			runtimeTracks: [{}, {}],
			mediaTracks,
			selectedTrackIndex: 6,
			allowPositionalFallback: true
		})).toEqual({index: 1, method: 'position'});
		expect(resolveRuntimeTrackIndex({
			runtimeTracks: [{}],
			mediaTracks,
			selectedTrackIndex: 6,
			allowPositionalFallback: true
		})).toEqual({index: -1, method: 'no-match'});
	});

	it('applies native audio selection by resolved runtime track', () => {
		const nativeTracks = [
			{language: 'rus', label: '', enabled: true},
			{language: 'rus', label: '', enabled: false},
			{language: 'eng', label: '', enabled: false}
		];
		const video = {audioTracks: nativeTracks};
		const result = applyNativeAudioTrackSelection({
			video,
			mediaTracks: [
				audio(0, 'rus', 'RU Dub 1'),
				audio(1, 'rus', 'RU Dub 2'),
				audio(2, 'eng', 'English')
			],
			selectedTrackIndex: 1
		});
		expect(result).toEqual(expect.objectContaining({
			applied: true,
			status: 'native-applied',
			index: 1,
			method: 'same-language-ordinal'
		}));
		expect(nativeTracks.map((track) => track.enabled)).toEqual([false, true, false]);
	});

	it('remaps subtitle intent across episodes by language, codec, and ordinal', () => {
		const firstEpisodeSubtitles = [
			subtitle(4, 'eng', 'Signs', {Codec: 'pgssub', IsForced: true}),
			subtitle(5, 'eng', 'Full Dialogue', {Codec: 'pgssub'}),
			subtitle(6, 'jpn', 'Japanese', {Codec: 'srt'})
		];
		const nextEpisodeSubtitles = [
			subtitle(2, 'eng', 'Signs renamed', {Codec: 'pgssub', IsForced: true}),
			subtitle(3, 'eng', 'Full Dialogue renamed', {Codec: 'pgssub'}),
			subtitle(8, 'jpn', 'Japanese', {Codec: 'srt'})
		];
		const intent = createSubtitleTrackIdentity(firstEpisodeSubtitles[1], firstEpisodeSubtitles);

		expect(resolveSubtitleTrackIndex({
			subtitleStreams: nextEpisodeSubtitles,
			intent
		})).toEqual({
			index: 3,
			method: 'language-codec-ordinal'
		});
	});

	it('remaps duplicate-language audio intent before probing the next episode', () => {
		const intent = createAudioTrackIdentity(
			audio(2, 'rus', 'RU Dub 2', {Codec: 'ac3', Channels: 6}),
			[
				audio(1, 'rus', 'RU Dub 1', {Codec: 'aac', Channels: 2}),
				audio(2, 'rus', 'RU Dub 2', {Codec: 'ac3', Channels: 6})
			]
		);
		const nextEpisodeAudio = [
			audio(4, 'rus', 'Renamed first dub', {Codec: 'aac', Channels: 2}),
			audio(7, 'rus', 'Renamed second dub', {Codec: 'ac3', Channels: 6})
		];

		expect(resolveAudioTrackIndex({
			audioStreams: nextEpisodeAudio,
			intent,
			fallbackIndex: 4
		})).toEqual({
			index: 7,
			method: 'language-details'
		});
	});

	it('keeps explicit subtitle-off intent off across episodes', () => {
		expect(resolveSubtitleTrackIndex({
			subtitleStreams: [subtitle(1, 'eng', 'English')],
			intent: {off: true},
			fallbackIndex: 1
		})).toEqual({
			index: -1,
			method: 'intent-off'
		});
	});
});
