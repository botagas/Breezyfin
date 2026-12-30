import test from 'node:test';
import {strict as assert} from 'node:assert';
import {sectionPanel} from './section-panel.mjs';
import {homePreferences} from './lab-settings.mjs';
import {choiceSheet} from './choice-sheet.mjs';
import {groupPages} from './group-pages.mjs';

test('changes preserve original Home data and cannot hide every row', () => {
	const rows = [{name: 'North'}, {name: 'South'}];
	const layout = homePreferences(rows);
	const [a, b] = layout.entries;
	assert.equal(layout.toggle(a), true);
	assert.equal(layout.toggle(b), false);
	assert.ok(layout.pending);
	assert.deepEqual(layout.apply(), [rows[1]]);
	assert.equal(layout.pending, false);
	layout.first(b);
	layout.toggle(a);
	assert.deepEqual(layout.apply(), [rows[1], rows[0]]);
	assert.deepEqual(rows.map(row => row.name), ['North', 'South']);
});

test('section pointer and directional paths share bounds, retain a selected row, and close once', () => {
	let ui, calls = 0;
	const panel = sectionPanel(content => { ui = content; });
	const rows = () => [{}, {run() { calls++; }}];
	panel.open('Settings', [{rows}, {rows}]);
	panel.key(40);
	panel.key(39);
	panel.key(40);
	panel.key(13);
	assert.equal(calls, 1);
	assert.equal(ui.section, 1);
	assert.equal(ui.row, 1);
	panel.point(900, 478, true);
	assert.equal(calls, 1);
	panel.point(900, 405, true);
	assert.equal(calls, 2);
	panel.point(1610, 157, true);
	assert.equal(ui, null);
	assert.equal(panel.key(461), false);
});

test('group previews interact locally and cannot request a join, invites or playback', () => {
	let ui;
	const panel = sectionPanel(content => { ui = content; });
	const sheet = choiceSheet(() => {});
	const onlyList = new Proxy({}, {get(_, prop) { throw Error('API access: ' + String(prop)); }});
	const pages = groupPages({api: onlyList, panel, sheet, rows: [{items: [{title: 'Sample'}]}]});
	panel.open('Watch together', pages);
	panel.key(40);
	panel.key(39);
	panel.key(13);
	assert.equal(ui.rows[0].value, 'Host');
	panel.key(40);
	panel.key(40);
	panel.key(13);
	assert.equal(ui.rows[2].value, 'Yes');
	panel.key(40);
	panel.key(40);
	panel.key(13);
	assert.equal(ui.rows.length, 2);
});
