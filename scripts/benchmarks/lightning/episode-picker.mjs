import {card} from './catalog.mjs';

export function browseEpisodes({detail, api, request, sheet, openDetails, message}) {
	const series = detail.series;
	const fail = () => message('Episodes unavailable', 'Back to return');
	if (!api || !series) return fail();
	const episodes = (season, child) => {
		void request.run('Loading episodes', signal => api.episodes(series, season.Id, signal), items => {
			const list = items.filter(item => item?.Id && item.Type === 'Episode');
			const choices = list.map(item => ({
				label: (Number.isInteger(item.IndexNumber) ? item.IndexNumber + '.  ' : '') + (item.Name || 'Episode'),
				value: item.UserData?.Played ? 'Watched' : '', selected: item.Id === detail.id,
				hint: item.Overview || season.Name,
				run: () => openDetails(card(item), detail.type === 'Episode' ? 'replace' : 'push')
			}));
			sheet.open('episodes', season.Name || 'Episodes', choices, {
				child, index: Math.max(0, choices.findIndex(item => item.selected))
			});
		}, fail);
	};
	if (detail.type === 'Season') return episodes({Id: detail.id, Name: detail.title}, false);
	void request.run('Loading seasons', signal => api.seasons(series, signal), items => {
		const rows = items.filter(item => item?.Id).map(season => ({
			label: season.Name || 'Season', selected: season.Id === detail.season, keep: true,
			value: season.ChildCount ? season.ChildCount + ' episodes' : '',
			run: () => episodes(season, true)
		}));
		sheet.open('seasons', 'Seasons', rows, {index: Math.max(0, rows.findIndex(item => item.selected))});
	}, fail);
}
