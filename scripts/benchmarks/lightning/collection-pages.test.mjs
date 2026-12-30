import {strict as assert} from 'node:assert';
import test from 'node:test';
import {openCollection, pluginCard} from './collection-pages.mjs';

const movie = id => ({Id: String(id), Name: 'Title ' + id, Type: 'Movie'});
const signal = () => new AbortController().signal;

test('a collection preserves server offsets through filtered, duplicate and sparse pages', async () => {
	const calls = [];
	const read = async cursor => {
		calls.push(cursor);
		return cursor === 0 ? {Items: [movie(1), movie(1)], next: 7, more: true} :
			{Items: [movie(1), movie(3)], next: 10, more: false};
	};
	const result = await openCollection({route: 'watchlist'}, read, signal(), () => {});
	await result.pages.next();
	assert.deepEqual(calls, [0, 7]);
	assert.deepEqual(result.items.map(item => item.id), ['1', '3']);
	assert.equal(result.pages.status().exhausted, true);
	result.dispose();
});

test('empty, unavailable and failed reads have different outcomes', async () => {
	const open = read => openCollection({route: 'calendar'}, read, signal(), () => {});
	assert.equal((await open(() => ({Items: []}))).items.length, 0);
	assert.ok((await open(() => ({Items: [], unavailable: true}))).unavailable);
	await assert.rejects(open(() => { throw Error('Offline'); }), /unavailable/);
	await assert.rejects(open(() => ({Items: [{}]})), /unavailable/);
});

test('Back invalidates a deferred first page and disposal blocks a stale refresh', async () => {
	const controller = new AbortController();
	let resolve, inner, changes = 0;
	const pending = openCollection({}, (start, size, abort) => {
		inner = abort;
		return new Promise(done => { resolve = done; });
	}, controller.signal, () => { changes++; });
	await Promise.resolve();
	controller.abort();
	assert.equal(inner.aborted, true);
	resolve({Items: [movie(1)]});
	await assert.rejects(pending, /Cancelled/);
	assert.equal(changes, 0);
});

test('calendar copies retain a unique event identity without inventing playable Jellyfin items', () => {
	const item = {Id: 'event', Title: 'Film', Type: 'Movie', UtcDate: '2026-01-03T19:00:00Z'};
	const unavailable = pluginCard({...item, ImageUrl: 'https://other.invalid/image'});
	assert.deepEqual(unavailable.paths, []);
	assert.equal(unavailable.mediaId, null);
	assert.equal(unavailable.title, 'Film');
	const linked = pluginCard({...item, JellyfinItemId: 'movie', ImageUrl: '/Breezyfin/ExternalImages/backdrop?id=1'});
	assert.equal(linked.mediaId, 'movie');
	assert.notEqual(linked.id, linked.mediaId);
	assert.ok(linked.paths.every(path => path.startsWith('/Breezyfin/') || path.startsWith('/Items/')));
});

test('a plugin can withhold playback even when artwork and a Jellyfin ID exist', () => {
	const entry = pluginCard({Id: 'listing', Title: 'Example', JellyfinItemId: 'film', CanPlay: false});
	assert.equal(entry.mediaId, null);
	assert.ok(entry.paths.some(path => path.startsWith('/Items/film/')));
});

test('sparse and duplicate pages require an explicit request before advancing again', async () => {
	const calls = [];
	const read = async cursor => {
		calls.push(cursor);
		return {Items: cursor === 4 ? [] : [movie(1)], next: cursor + 4, more: true};
	};
	const {pages} = await openCollection({route: 'requests'}, read, signal(), () => {});
	await pages.near(0);
	assert.ok(pages.status().stalled);
	await pages.near(0);
	assert.deepEqual(calls, [0, 4]);
	await pages.next();
	assert.ok(pages.status().stalled);
	await pages.near(0);
	assert.deepEqual(calls, [0, 4, 8]);
	pages.dispose();
});
