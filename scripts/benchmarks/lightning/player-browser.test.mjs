import test from 'node:test';
import assert from 'node:assert/strict';
import {choiceSheet} from './choice-sheet.mjs';
import {detailOptions} from './detail-options.mjs';
import {playbackPanel} from './player-browser.mjs';
import {clockLabel, timeline} from './transport.mjs';

function preview(settings) {
	const detail = detailOptions({
		Id: 'item', Type: 'Episode', SeriesId: 'series', RunTimeTicks: 900000000, UserData: {PlaybackPositionTicks: 450000000}
	}, [
		{Type: 'Audio', Index: 3, Codec: 'aac'},
		{Type: 'Subtitle', Index: 7, Codec: 'pgs'},
		{Type: 'Subtitle', Index: 12, Codec: 'srt'}
	]);
	const frames = [], events = [];
	const sheet = choiceSheet(() => {});
	const player = playbackPanel({
		sheet, paint: frame => frames.push(frame), showVideo: value => assert.equal(value, false),
		restore: () => events.push('restore'),
		clock: {clearTimeout() {}, setTimeout() { assert.fail('preview must not start a timer'); }}
	});
	player.open(detail, () => events.push('episodes'), null, settings);
	const press = (...codes) => codes.forEach(code => sheet.key(code) || player.key(code));
	return {player, sheet, detail, frames, events, press};
}

test('preview respects seek step, resume and timeline focus without starting media', () => {
	const {player, frames, press} = preview({resume: true, step: 30});
	assert.equal(player.state().position, 45);
	assert.equal(player.state().focus, 2);
	press(38, 39, 39);
	assert.equal(player.state().position, 90);
	assert.equal(player.state().focus, timeline);
	press(37, 37, 37, 37, 13);
	assert.equal(player.state().position, 0);
	assert.equal(player.state().focus, 2);
	player.point(960, 825, true);
	assert.equal(player.state().position, 45);
	press(40, 13);
	assert.match(frames.at(-1).hint, /Connect/);
	assert.equal(player.state().video, false);
	assert.equal(clockLabel(3614.9), '1:00:14');
});

test('a disabled bitmap track cannot displace Off and Back closes the selector before Player', () => {
	const {sheet, press, detail, player, frames, events} = preview();
	assert.equal(player.state().position, 0);
	press(39, 39, 39, 13, 40, 13);
	assert.equal(sheet.name, 'subtitle');
	assert.deepEqual(detail.selected, [3, -1]);
	press(40, 13);
	assert.equal(sheet.name, '');
	assert.deepEqual(detail.selected, [3, 12]);
	press(13);
	assert.equal(sheet.index, 2);
	press(461);
	assert.equal(sheet.name, '');
	assert.ok(player.active);
	press(461, 461);
	assert.equal(player.active, false);
	assert.equal(frames.at(-1), null);
	assert.deepEqual(events, ['restore']);
});

test('the episodes control restores Details before opening the episode chooser', () => {
	const {events, player} = preview();
	player.point(1490, 960, false);
	assert.deepEqual(events, []);
	player.point(1490, 960, true);
	assert.deepEqual(events, ['restore', 'episodes']);
	assert.equal(player.active, false);
});
