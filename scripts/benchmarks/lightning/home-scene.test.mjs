import test from 'node:test';
import assert from 'node:assert/strict';
import {homeCard, homeRows} from './home-catalog.mjs';
import {headerHit, home, homeScene, motionGlass, railMotion, sections} from './home-scene.mjs';

const rows = () => sections.map((name, r) => ({
	name, subtitle: r < 2,
	items: Array.from({length: 12}, (_, c) => ({Id: r + ':' + c, title: 'Card ' + c}))
}));

test('Home uses the measured Elegant geometry and return offsets, not a fixed slide per press', () => {
	const scene = homeScene(rows());
	assert.deepEqual(scene.rows.map(r => [r.top, r.items.length]), [
		[144,10], [784,10], [1423,10], [2000,10], [2576,10]
	]);
	const offsets = Array.from({length: 16}, (_, i) => {
		scene.key(i < 8 ? 39 : 37);
		assert.equal(scene.state().index, i < 8 ? i + 1 : 15 - i);
		return scene.state().origin;
	});
	assert.deepEqual(offsets, [0,177,805,1432,2060,2688,3315,3943,3943,3584,2956,2328,1701,1073,446,0]);
	scene.key(37);
	assert.equal(scene.state().index, 0);
});

test('5-way input remembers each rail and returns to a visible card after header navigation', () => {
	const scene = homeScene(rows());
	scene.select(0, 7);
	for (let i = 0; i < 8; i++) scene.key(40);
	assert.equal(scene.state().row, 4);
	assert.equal(scene.state().index, 0);
	assert.ok(scene.rows[4].top + 519 - scene.state().scroll <= home.height);
	scene.key(39);
	for (let i = 0; i < 8; i++) scene.key(38);
	assert.equal(scene.current().Id, '0:7');
	assert.equal(scene.state().scroll, 0);
	scene.key(38);
	scene.key(38);
	scene.key(37);
	assert.equal(scene.state().focused, 8);
	scene.key(461);
	assert.equal(scene.state().more, true);
	scene.key(40);
	assert.equal(scene.state().more, false);
	assert.equal(scene.state().focused, -1);
	assert.equal(scene.current().Id, '0:7');
	assert.equal(scene.select(4, 12), false);
});

test('pointer hit tests skip gutters, header occlusion and empty slots', () => {
	const scene = homeScene(rows());
	assert.equal(headerHit(545, 65), 0);
	assert.equal(headerHit(1800, 65), 8);
	assert.equal(headerHit(625, 65), -1);
	assert.equal(scene.point(644, 390), null);
	assert.equal(scene.point(60, 120), null);
	assert.deepEqual(scene.point(710, 380), {row: 0, index: 1});
	scene.select(0, 8);
	assert.deepEqual(scene.point(1450, 380), {row: 0, index: 8});
	scene.select(1, 0, true);
	assert.equal(scene.state().scroll, 0);
	assert.equal(homeScene([{items: [{}]}]).point(700, 300), null);
	assert.throws(() => homeScene([{items: []}]), /Empty Home/);
});

test('only available sections render, with bounded rows and no title-based artwork lookup', () => {
	const value = rows()[0].items;
	const result = homeRows([{status: 'rejected'}, {status: 'fulfilled', value: [null, {}, ...value]},
		{status: 'fulfilled', value: []}, {status: 'fulfilled', value: [{Id: 'film'}]}]);
	assert.deepEqual(result.map(r => [r.name, r.items.length, r.subtitle]), [['Next Up', 10, true], ['Latest Movies', 1, false]]);
	const episode = homeCard({
		Id: 'a/b', Type: 'Episode', Name: 'Story', SeriesName: 'Series', SeriesId: 'parent',
		IndexNumber: 9, ParentIndexNumber: 0, ImageTags: {Primary: 'a+b'}, ParentBackdropImageTags: ['p'],
		UserData: {PlayedPercentage: 110}, SeriesUserData: {UnplayedItemCount: 6}
	});
	assert.deepEqual([episode.title, episode.meta, episode.progress, episode.badge], ['Series', 'S0:E9', 100, '6']);
	assert.equal(episode.paths[0], '/Items/a%2Fb/Images/Primary?width=640&quality=76&tag=a%2Bb');
	assert.match(episode.paths[1], /parent\/Images\/Backdrop\/0/);
	assert.match(episode.backdrop.paths[0], /width=960&quality=70&blur=20/);
	const film = homeCard({Id: 'film', Type: 'Movie', ImageTags: {Primary: 't'}, BackdropImageTags: ['b']});
	assert.match(film.paths[0], /Backdrop\/0/);
	assert.equal(film.meta, '');
});

test('motion restores once after idle; switching control or resetting cancels pending work', () => {
	const timers = new Map(), applied = [];
	const glass = motionGlass(live => applied.push(live), {
		setTimeout(fn, delay) { assert.equal(delay, 580); timers.set(fn, fn); return fn; },
		clearTimeout(fn) { timers.delete(fn); }
	});
	glass.scroll();
	glass.scroll();
	assert.equal(timers.size, 1);
	for (const fn of timers.values()) fn();
	timers.clear();
	assert.deepEqual(applied, [false, false, true]);
	glass.scroll();
	glass.set('static');
	glass.scroll();
	assert.equal(timers.size, 0);
	assert.equal(applied.at(-1), false);
	glass.set('live');
	glass.scroll();
	assert.equal(applied.at(-1), true);
	assert.equal(glass.set('bogus'), false);
	assert.equal(glass.mode, 'live');
	glass.set('adaptive');
	glass.scroll();
	glass.reset();
	assert.equal(timers.size, 0);
	assert.equal(applied.at(-1), true);
});

test('5-way input walks More and cards in both directions with the TV offsets', () => {
	const scene = homeScene(rows());
	const result = Array.from({length: 16}, (_, i) => {
		scene.key(i < 8 ? 40 : 38);
		const state = scene.state();
		assert.equal(state.more, i % 2 === 0);
		assert.equal(state.row, Math.ceil(Math.min(i + 1, 15 - i) / 2));
		return state.scroll;
	});
	assert.deepEqual(result, [0,301,422,878,999,1454,1575,2031,2031,1855,1855,1279,1279,639,639,0]);
	assert.deepEqual(scene.point(184, 804), {row: 1, more: true});
	assert.deepEqual(scene.point(280, 1010, 422), {row: 2, more: true});
	scene.selectMore(1, true);
	scene.key(461);
	assert.equal(scene.state().more, false);
	assert.equal(scene.state().row, 1);
});

test('a card snap cancels an in-flight More reveal; hidden views leave no work', () => {
	const queue = new Set(), positions = [];
	const motion = railMotion(y => positions.push(y), {
		performance: {now: () => 0},
		requestAnimationFrame(fn) { queue.add(fn); return fn; },
		cancelAnimationFrame(fn) { queue.delete(fn); }
	});
	function tick(time) {
		const [fn] = queue;
		queue.delete(fn);
		fn(time);
	}
	motion.move(301, false);
	motion.move(422, true);
	tick(95);
	assert.equal(motion.value, 362);
	motion.move(878, false);
	assert.deepEqual(positions, [301,362,878]);
	assert.equal(queue.size, 0);
	motion.move(999, true);
	tick(190);
	assert.equal(motion.value, 999);
	assert.equal(queue.size, 0);
	motion.move(1575, true);
	motion.cancel();
	assert.equal(queue.size, 0);
});
