import assert from 'node:assert/strict';
import test from 'node:test';
import {pager, card, artworkPaths} from './catalog.mjs';
import {sourceInfo} from './probe.mjs';
import {gridLayout, homeModel} from './navigation.mjs';

const movie = Id => ({Id, Name: 'Movie ' + Id, Type: 'Movie', ProductionYear: 2001});

test('paging coalesces, advances past repeated rows and stops at the actual total', async () => {
	const calls = [];
	const pages = pager(async (cursor, size) => {
		calls.push([cursor, size]);
		const ids = cursor === 0 ? ['a', 'b'] : cursor === 2 ? ['b', 'c'] : ['d'];
		return {Items: ids.map(movie), TotalRecordCount: 5};
	}, () => {}, 2);
	const first = pages.next();
	assert.equal(pages.next(), first);
	await first;
	await pages.near(0);
	await pages.next();
	await pages.next();
	assert.deepEqual(calls, [[0, 2], [2, 2], [4, 2]]);
	assert.deepEqual(pages.items.map(item => item.id), ['a', 'b', 'c', 'd']);
	assert.equal(pages.status().exhausted, true);
});

test('a zero count cannot truncate a full page when Next Up omits totals', async () => {
	const pages = pager(async cursor => ({
		Items: (cursor ? ['c'] : ['a', 'b']).map(movie), TotalRecordCount: 0
	}), () => {}, 2);
	await pages.next();
	assert.equal(pages.status().total, null);
	assert.equal(pages.status().exhausted, false);
	await pages.near(0);
	assert.deepEqual(pages.items.map(item => item.id), ['a', 'b', 'c']);
	assert.ok(pages.status().exhausted);
});

test('failure allows manual retry without an automatic request loop; stale page cannot publish', async () => {
	let requests = 0, renders = 0;
	const pages = pager(async () => {
		if (++requests === 1) throw Error('unavailable');
		return {Items: [movie('1')]};
	}, () => renders++);
	await pages.next();
	await pages.near(0);
	assert.equal(requests, 1);
	assert.equal(pages.status().failed, true);
	await pages.next();
	assert.equal(pages.items.length, 1);
	assert.equal(pages.status().exhausted, true);
	const stale = pager(async () => ({Items: [movie('2')]}), assert.fail);
	const request = stale.next();
	stale.dispose();
	await request;
	assert.equal(renders, 2);
	assert.deepEqual(stale.items, []);
});

test('card presentation matches primary, backdrop and untagged fallback order', () => {
	const item = {...movie('a'), ImageTags: {Primary: 'tag'}, BackdropImageTags: ['b']};
	assert.deepEqual(artworkPaths(item), [
		'/Items/a/Images/Primary?width=400&tag=tag&quality=78',
		'/Items/a/Images/Backdrop/0?width=400&tag=b&quality=78',
		'/Items/a/Images/Primary?width=400&quality=78'
	]);
	assert.equal(card(item).meta, '2001');
	assert.equal(card({...item, UserData: {Played: true}}).badge, 'Watched');
});

test('episodes without artwork use their series before the untagged episode fallback', () => {
	const episode = {Id: 'ep', Name: 'Opening', Type: 'Episode', SeriesId: 'series/id', SeriesPrimaryImageTag: 's',
		ParentBackdropItemId: 'parent', ParentBackdropImageTags: ['b']};
	const entry = card(episode);
	assert.equal(entry.id, 'ep');
	assert.deepEqual(entry.paths, [
		'/Items/series%2Fid/Images/Primary?width=400&tag=s&quality=78',
		'/Items/parent/Images/Backdrop/0?width=400&tag=b&quality=78',
		'/Items/ep/Images/Primary?width=400&quality=78'
	]);
	assert.match(artworkPaths({...episode, PrimaryImageTag: 'e'})[0], /^\/Items\/ep\/Images\/Primary\?width=400&tag=e/);
	assert.equal(artworkPaths({...episode, SeriesPrimaryImageTag: undefined})[0],
		'/Items/series%2Fid/Images/Primary?width=400&quality=78');
});

test('Home preserves horizontal focus across rows, boundaries and Back', () => {
	const rows = [6, 1, 4].map(count => ({items: Array.from({length: count}, (_, i) => movie(String(i)))}));
	const home = homeModel(rows);
	for (let i = 0; i < 10; i++) home.key(39);
	assert.equal(home.state().index, 5);
	assert.equal(home.layout(0).cards.find(c => c.active).x, 1328);
	home.key(40);
	assert.equal(home.state().index, 0);
	home.key(38);
	assert.equal(home.state().index, 5);
	home.key(13);
	home.key(40);
	assert.equal(home.state().row, 0);
	assert.equal(home.key(461), true);
	assert.equal(home.key(461), false);
	assert.ok(home.point(50, 300, 0));
	assert.equal(home.state().index, 3);
});

test('static probe rejects remote media, selects text instead of bitmap and reports source range only', () => {
	const source = {Protocol: 'File', Id: 'source', MediaStreams: [
		{Type: 'Video', VideoRangeType: 'HDR10'}, {Type: 'Subtitle', Codec: 'PGS', Index: 3},
		{Type: 'Subtitle', Codec: 'subrip', Language: 'eng', Index: 4}
	]};
	assert.throws(() => sourceInfo({MediaSources: [{...source, IsRemote: true}]}));
	const info = sourceInfo({MediaSources: [source]});
	assert.equal(info.range, 'HDR10');
	assert.equal(info.subtitle.Index, 4);
});

test('overlapping cards keep the same slots when the Library scrolls one row', () => {
	const items = Array.from({length: 42}, (_, i) => movie(String(i)));
	const first = gridLayout(items, 0, 3);
	const next = gridLayout(items, 3, 6);
	for (const {slot, item} of first.slice(3)) {
		assert.equal(next.find(entry => entry.slot === slot).item, item);
	}
	assert.equal(new Set(next.map(entry => entry.slot)).size, 12);
	assert.equal(next.filter(entry => entry.active).length, 1);
});

test('moving Home rows keep one node per item through the entering column', () => {
	const home = homeModel([{name: 'First', items: Array.from({length: 7}, (_, i) => movie(String(i)))}]);
	home.key(39);
	home.key(39);
	const mid = home.layout(0, 0.5).cards;
	assert.equal(mid.length, 4);
	assert.equal(mid[0].x, 24 - 326);
	assert.equal(mid[3].x, 24 + 652 * 2.5);
	assert.equal(mid[2].active, true);
	const after = home.layout(0).cards;
	assert.equal(after[1].item, mid[2].item);
	assert.equal(after[1].slot, mid[2].slot);
	assert.equal(after[1].x, 676);
});

test('Home pointer follows the displayed card instead of the destination during a slide or reversal', () => {
	const items = Array.from({length: 7}, (_, i) => movie(String(i)));
	const home = homeModel([{items}, {items}]);
	home.key(39);
	home.key(39);
	assert.equal(home.state().origin, 1);
	assert.equal(home.point(100, 300, 0, 0.5), true);
	assert.equal(home.state().index, 0);
	assert.equal(home.state().origin, 0);
	assert.equal(home.point(295, 300, 0, 0.5), false);
	assert.equal(home.point(390, 300, 0, 0.5), true);
	assert.equal(home.state().index, 1);
	home.key(39);
	home.key(37);
	assert.equal(home.state().origin, 0);
	assert.equal(home.point(390, 300, 0, 0.5), true);
	assert.equal(home.state().index, 1);
	assert.equal(home.point(390, 900, 0, 0.5), true);
	assert.equal(home.state().row, 1);
	assert.equal(home.state().index, 0);
});
