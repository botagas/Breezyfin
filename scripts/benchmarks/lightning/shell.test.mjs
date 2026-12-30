import test from 'node:test';
import {setImmediate} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {detailsModel, detailCard, actions} from './detail-model.mjs';
import {bounded, checkAbort, deviceIdentifier} from './request-compat.mjs';
import {catalog, routeRequest} from './shell-data.mjs';
import {transitions} from './transitions.mjs';
import {movieOrder} from './comparison.mjs';
import {retentionJourney} from './retention-journey.mjs';

test('label replay rejects missing guards and unmeasured input budgets before touching the page', async () => {
	const valid = {home: 123, expected: 456, enabled: true};
	for (const params of [{home: null}, {expected: undefined}, {enabled: 0}, {depth: 37}, {depth: 192}, {pace: 0}, {pace: 500}]) {
		await assert.rejects(retentionJourney({...valid, ...params}), /Invalid retention route/);
	}
});

test('route comparison requires three movie identities in the same order', () => {
	assert.throws(() => movieOrder(['a','b']), /movie order/);
	assert.throws(() => movieOrder(['a',undefined,'c']), /movie order/);
	assert.notEqual(movieOrder(['a','b','c']), movieOrder(['c','b','a']));
});

test('Details visits playback actions before status and restores the control across sections', () => {
	const model = detailsModel(7);
	const press = code => { model.key(code); return model.state().control; };
	assert.equal(model.state().control, 'audio');
	assert.equal(press(39), 'subtitle');
	assert.equal(press(38), 'back');
	assert.equal(press(40), 'subtitle');
	assert.equal(press(39), 'play');
	assert.equal(press(40), 'cast-toggle');
	assert.equal(press(40), 'cast');
	for (let i = 0; i < 10; i++) press(39);
	assert.equal(model.state().first, 2);
	assert.equal(model.state().person, 6);
	assert.equal(press(38), 'cast-toggle');
	assert.equal(press(38), 'play');
	assert.equal(press(39), 'favorite');
});

test('Pointer rectangles and 5-way actions share the same coordinates and bounds', () => {
	const model = detailsModel(0);
	for (const [label, x, y, w, h] of actions) {
		assert.ok(model.point(x + w / 2, y + h / 2));
		assert.equal(model.state().control, label.toLowerCase());
		assert.ok(!model.point(x + w, y + h));
	}
	model.select(1);
	model.cast(-1);
	assert.ok(!model.point(28, 140));
	model.key(40);
	assert.equal(model.state().control, 'cast-toggle');
	model.key(38);
	assert.equal(model.state().control, 'subtitle');
});

test('Details cancellation signal, media separation and bounded cast', async () => {
	const controller = new AbortController();
	const item = {Id: 'film', Name: 'A', RunTimeTicks: 64200000000, Genres: ['Adventure'],
		ImageTags: {Logo: 'logo'}, People: Array.from({length: 50}, (_, i) =>
			({Name: 'Actor ' + i, Type: 'Actor', Id: 'actor' + i, PrimaryImageTag: 'tag'})),
		MediaStreams: [{Type: 'Audio'}, {Type: 'Audio'}, {Type: 'Subtitle'}]};
	const api = {details(id, signal) {
		assert.equal(signal, controller.signal);
		assert.equal(id, 'film');
		return item;
	}};
	const data = catalog(api);
	const card = await data.details({id: item.Id}, controller.signal);
	assert.equal(card.hero.id, 'hero:film');
	assert.equal(card.logo.id, 'logo:film');
	assert.equal(card.cast.length, 40);
	assert.ok(card.cast[0].paths[0].includes('width=320'));
	assert.deepEqual(card.tracks, [2,1]);
	assert.equal(card.meta, '1h 47m');
	assert.throws(() => detailCard(item, {id: 'other'}));
	assert.throws(() => detailCard(null, {id: 'film'}));
	data.dispose();
});

test('Back and a superseding route suppress late commits and late failures', async () => {
	const notices = [], results = [];
	const request = routeRequest(text => notices.push(text));
	let finish, reject, aborted;
	const add = value => results.push(value);
	const old = request.run('old', signal => new Promise(resolve => {
		finish = resolve;
		signal.addEventListener('abort', () => { aborted = true; });
	}), add, () => add('error'));
	const fresh = request.run('fresh', async () => 'new', add, () => add('error'));
	assert.ok(aborted);
	await fresh;
	finish('stale');
	await old;
	const cancelled = request.run('cancel', () => new Promise((_, no) => { reject = no; }), add, () => add('error'));
	request.cancel();
	reject(new Error('late'));
	await cancelled;
	assert.equal(request.pending, false);
	assert.deepEqual(results, ['new']);
	assert.deepEqual(notices, ['old', '', 'fresh', '', 'cancel', '']);
});

test('A cancelled first Movies fetch cannot replace a grid in the next visit', async () => {
	let release, calls = 0, pending;
	const data = catalog({async movies() {
		return (cursor, size, signal) => {
			if (++calls === 1) return new Promise(resolve => { release = resolve; pending = signal; });
			return {Items: [{Id: 'live', Name: 'Live', Type: 'Movie'}]};
		};
	}}, null, () => assert.fail('inactive update'));
	const first = new AbortController();
	const initial = data.movies(first.signal);
	await setImmediate();
	assert.ok(release);
	first.abort();
	assert.equal(pending.aborted, true);
	const current = new AbortController().signal;
	const next = await data.movies(current);
	release({Items: [{Id: 'stale'}]});
	await assert.rejects(initial, /Cancelled/);
	assert.equal(await data.movies(current), next);
	assert.equal(next.items[0].id, 'live');
	data.dispose();
});

test('Invalid navigation workloads fail before input', async () => {
	for (const params of [{pace: 2}, {depth: 37}, {depth: 36, cycles: 5}, {depth: 0}, {cycles: 13}, {cycles: 1.5}]) {
		await assert.rejects(transitions({}, params), /bounds/);
	}
});

test('The older engine path relays cancellation, clears listeners and enforces a deadline', async () => {
	const source = new AbortController();
	const child = new AbortController();
	const pending = signal => new Promise((resolve, reject) => {
		signal.addEventListener('abort', () => reject(signal.reason), {once: true});
	});
	const read = bounded([source.signal, child.signal], 1000, pending, {});
	child.abort();
	await assert.rejects(read, {name: 'AbortError'});
	await assert.rejects(bounded([child.signal], 1000, assert.fail, {}), {name: 'AbortError'});
	const completed = await bounded([source.signal], 1000, signal => signal, {});
	source.abort();
	assert.equal(completed.aborted, false);
	await assert.rejects(bounded([], 1, pending, {}), {name: 'AbortError'});
	assert.throws(() => checkAbort({aborted: true}), {name: 'AbortError'});
	const identifier = deviceIdentifier({getRandomValues: bytes => bytes.fill(15)});
	assert.equal(identifier, '0f'.repeat(16));
});
