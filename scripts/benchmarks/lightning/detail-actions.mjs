import {flags, trackMenu} from './detail-options.mjs';
import {browseEpisodes} from './episode-picker.mjs';

export function activateDetail(step, actions) {
	const {detail, model} = step;
	const {control, focus, person, section} = model.state();
	const {sheet, visit, lists, redraw, player, message} = actions;
	const episodes = () => browseEpisodes({...actions, detail});
	if (control === 'back') return visit();
	if (control === 'related') {
		return lists.open('similar', {title: 'More like ' + detail.title, item: detail.id}, 'push');
	}
	if (section) {
		const actor = detail.cast[person];
		if (actor?.personId) return lists.open('person', {title: actor.name, person: actor.personId}, 'push');
		if (actor) return sheet.open('person', actor.name, [{label: actor.role || 'Cast'}]);
		return message('No cast information', 'Back to return');
	}
	if (['Series', 'Season'].includes(detail.type) && focus < 3) return episodes();
	if (focus < 2) return trackMenu(sheet, detail, focus, redraw);
	if (focus === 2) return player(detail, episodes);
	const index = focus - 3;
	const on = detail.marks[index];
	sheet.open('status', flags[index], [
		{label: on ? 'Turn off for this visit' : 'Turn on for this visit', run: () => {
			detail.marks[index] = !on;
			redraw();
		}},
		{label: 'Cancel'}
	], {hint: 'Preview only. Jellyfin will not be changed.'});
}
