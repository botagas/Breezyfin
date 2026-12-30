const size = value => Number.isFinite(value) ? (value / 1048576).toFixed(1) + ' MiB' : 'Unavailable';

export function homePreferences(rows) {
	const entries = rows.map(row => ({row, visible: true}));
	let pending = false;
	return {
		entries, get pending() { return pending; },
		toggle(entry) {
			if (!entries.includes(entry)) return false;
			if (entry.visible && entries.filter(item => item.visible).length === 1) return false;
			entry.visible = !entry.visible;
			pending = true;
			return true;
		},
		first(entry) {
			if (!entries.includes(entry)) return;
			entries.splice(entries.indexOf(entry), 1);
			entry.visible = true;
			entries.unshift(entry);
			pending = true;
		},
		apply() {
			pending = false;
			return entries.filter(item => item.visible).map(item => item.row);
		}
	};
}

export function playbackDefaults() {
	return {resume: false, step: 10, hide: true};
}

export function settingsPages({sheet, panel, home, playback, read, metrics, display, signOut}) {
	let snapshot;
	const page = (label, title, hint, rows) => ({route: 'settings', label, title, hint, rows, access: 'Temporary lab settings'});
	const option = (label, value, values, apply, hint) => ({
		label, value: values.find(([item]) => item === value)?.[1], hint,
		run: () => sheet.open('setting', label, values.map(([key, name]) => ({
			label: name, selected: key === value, run() { apply(key); panel.draw(); }
		})), {index: values.findIndex(([key]) => key === value), hint})
	});
	const toggle = (label, value, apply, hint) => option(label, value, [[true, 'On'], [false, 'Off']], apply, hint);
	const homeRows = () => home.entries.map((entry, i) => ({
		label: entry.row.name, value: entry.visible ? 'Visible' : 'Hidden',
		run() {
			const choices = [];
			if (!entry.visible || home.entries.filter(e => e.visible).length > 1) {
				choices.push({label: entry.visible ? 'Hide row' : 'Show row', run() { home.toggle(entry); panel.draw(); }});
			}
			if (i) choices.push({label: 'Move to top', run() { home.first(entry); panel.draw(); }});
			if (!choices.length) choices.push({label: 'Keep visible', hint: 'Home must show at least one row.'});
			sheet.open('homeRow', entry.row.name, choices);
		}
	}));
	return [
		page('Info', 'Connection', 'The lab does not store a server address or sign-in token.', () => [
			{label: 'Source', value: read().live ? 'Jellyfin' : 'Sample catalog'},
			{label: 'Account', value: read().live ? 'TestUser' : 'Not signed in'},
			{label: 'Catalog access', value: 'Read only'},
			{label: read().live ? 'Sign out' : 'Quick Connect', run: signOut}
		]),
		page('Home', 'Home rows', 'Select a row to change it. Changes take effect when you return to Home.', homeRows),
		page('Playback', 'Test player', 'The lab plays muted original files. The lab does not report playback progress.', () => [
			toggle('Start at saved position', playback.resume, value => { playback.resume = value; },
				'Use the position that Jellyfin reports for the next title.'),
			option('Seek step', playback.step, [5, 10, 30].map(n => [n, n + ' seconds']), value => { playback.step = value; }),
			toggle('Hide controls during playback', playback.hide, value => { playback.hide = value; }),
			{label: 'Subtitle support', value: 'SRT and WebVTT'},
			{label: 'Server transcoding', value: 'Not used'}
		]),
		page('Display', 'Glass and artwork', 'Grid changes take effect when you next open a collection.', () => {
			const state = read();
			const rows = [
				option('Toolbar', state.style, [['lens', 'Lens'], ['reference', 'Breezyfin']], display.style),
				option('Glass', state.mode, [['adaptive', 'Adaptive'], ['live', 'Live'], ['static', 'Static']], display.mode,
					'Adaptive glass reduces blur while the grid moves.')
			];
			if (state.live) {
				rows.push(
					toggle('Preload one row', state.preload, display.preload),
					toggle('Retain recent labels', state.labels, display.labels, 'The renderer can retain up to 192 labels or 4 MiB.')
				);
			}
			return rows;
		}),
		page('About', 'Breezyfin Lightning Lab', 'This experiment does not replace the installed Breezyfin app.', () => [
			{label: 'Interface', value: 'Lightning 3 and Blits'},
			{label: 'Canvas size', value: '1920 x 1080'},
			{label: 'Build', value: 'Standalone experiment'},
			{label: 'Licenses', value: 'In the application package'}
		]),
		page('Diagnostics', 'Renderer memory', 'Select Refresh to take a new sample. The lab does not collect data in the background.', () => {
			snapshot ||= metrics();
			const {memory, art, text, retained, errors} = snapshot;
			return [
				{label: 'Renderer allocation', value: size(memory?.memUsed), hint: 'Includes the renderer baseline. This is not total GPU memory.'},
				{label: 'Artwork cache', value: art ? art.entries + ' images  /  ' + size(art.bytes) : 'Samples'},
				{label: 'Text layouts', value: text.entries + '  /  192'},
				{label: 'Retained labels', value: retained.entries + '  /  ' + size(retained.bytes),
					hint: retained.fallback ? 'Protection released: ' + retained.fallback : 'Peak for the last grid visit: ' + size(retained.peakBytes)},
				{label: 'Texture errors', value: String(errors)},
				{label: 'Refresh', run() { snapshot = metrics(); panel.draw(); }}
			];
		})
	];
}
