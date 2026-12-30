import {canProbeSubtitle} from './probe.mjs';

export const flags = ['Favorite', 'Watchlist', 'Watched'];

const clean = value => String(value || '').trim().replace(/\s+/g, ' ').slice(0, 100);

function track(stream) {
	const {Index: index, Language: language, Codec: codec} = stream;
	const format = clean(codec).toUpperCase();
	const label = clean(stream.DisplayTitle || stream.Title) || [clean(language), format].filter(Boolean).join('   ') || stream.Type;
	const notes = [format, stream.Channels && stream.Channels + ' ch', stream.IsDefault && 'Default',
		stream.IsForced && 'Forced', stream.IsExternal && 'External'].filter(Boolean);
	return {index, label: '#' + index + '   ' + label, hint: notes.join('   /   '),
		supported: stream.Type === 'Audio' || canProbeSubtitle(stream)};
}

export function detailOptions(item, streams = []) {
	const groups = ['Audio', 'Subtitle'].map(kind => streams
		.filter(s => s?.Type === kind && Number.isInteger(s.Index) && s.Index >= 0));
	const audio = groups[0].find(s => s.IsDefault) || groups[0][0];
	const data = item.UserData;
	const seconds = ticks => Number.isFinite(ticks) && ticks > 0 ? Math.floor(ticks / 10000000) : 0;
	return {
		id: item.Id, type: item.Type, series: item.Type === 'Series' ? item.Id : item.SeriesId,
		season: item.Type === 'Season' ? item.Id : item.SeasonId,
		duration: seconds(item.RunTimeTicks), position: seconds(data?.PlaybackPositionTicks),
		streams: groups.map(group => group.map(track)), selected: [audio?.Index ?? -1, -1],
		marks: [data?.IsFavorite === true, data?.Likes === true, data?.Played === true]
	};
}

export function trackName(detail, group) {
	const current = detail.streams[group].find(item => item.index === detail.selected[group]);
	return current?.label || (group ? 'Off' : 'TV default');
}

export function trackMenu(sheet, detail, group, onSelect) {
	const off = {label: 'Off', index: -1, supported: true};
	const rows = group ? [off, ...detail.streams[1]] : detail.streams[0];
	const selected = detail.selected[group];
	const choices = rows.map(row => ({
		label: row.label, selected: row.index === selected,
		hint: row.supported ? row.hint : 'This format is not supported by the text-only lab player.',
		value: row.supported ? '' : 'Unavailable',
		keep: !row.supported,
		run: row.supported ? () => {
			detail.selected[group] = row.index;
			onSelect(group, row.index);
		} : undefined
	}));
	if (!choices.length) choices.push({label: 'TV default', hint: 'This item has no selectable audio streams.'});
	sheet.open(group ? 'subtitle' : 'audio', group ? 'Subtitle' : 'Audio', choices, {
		index: Math.max(0, rows.findIndex(item => item.index === selected)),
		hint: group ? 'Text subtitles only' : 'Original file   /   Muted test player'
	});
}
