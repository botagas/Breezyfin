import {sectionPanel} from './section-panel.mjs';
import {paintSection} from './section-view.mjs';
import {settingsPages, playbackDefaults, homePreferences} from './lab-settings.mjs';
import {groupPages} from './group-pages.mjs';

export function shellPanels(view, context) {
	const {sheet, authenticate, read, request, message, metrics, display} = context;
	const layer = view.$select('sections');
	const panel = sectionPanel(content => {
		paintSection(layer, content);
		context.onPanel();
	});
	let home, playback, rows, api;
	function confirm() {
		if (!api) {
			panel.close();
			authenticate();
			return;
		}
		sheet.open('signOut', 'Sign out of the lab?', [
			{label: 'Stay signed in'}, {label: 'Sign out', run: authenticate}
		], {hint: 'Sign out to clear the session and search history.'});
	}
	function settings() {
		panel.open('Settings', settingsPages({sheet, panel, home, playback, read, metrics, display, signOut: confirm}));
	}
	function social() {
		panel.open('Watch together', groupPages({
			api, sheet, panel, rows, request, message,
			openItem(item) {
				panel.close();
				context.openDetails(item);
			}
		}));
	}
	function account() {
		if (!api) return authenticate();
		sheet.open('account', 'TestUser', [
			{label: 'Settings', run: settings},
			{label: 'Sign out', run: confirm}
		]);
	}
	return {
		init(items, transport) {
			home = homePreferences(items);
			playback = playbackDefaults();
			api = transport;
			rows = items;
		},
		reset() {
			panel.close();
			home = playback = rows = api = undefined;
		},
		get active() { return panel.active; },
		get playback() { return playback; },
		applyHome() {
			if (!home?.pending) return false;
			context.setHome(home.apply());
			return true;
		},
		settings, account, social, state: panel.state,
		key: panel.key, point: panel.point
	};
}
