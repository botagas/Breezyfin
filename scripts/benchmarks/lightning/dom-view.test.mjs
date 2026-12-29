import assert from 'node:assert/strict';
import test from 'node:test';
import {setImmediate as flush} from 'node:timers/promises';
import {domView} from './dom-view.mjs';
import {browser} from './browser.mjs';
import {themes} from './navigation.mjs';
import {textureTracker} from './textures.mjs';

const movie = Id => ({Id, Name: 'Movie ' + Id, Type: 'Movie'});

function fixture(t) {
	const nodes = [];
	const element = tag => {
		const node = {
			tag, children: [],
			style: {setProperty(name, value) { this[name] = value; }},
			appendChild(child) { this.children.push(child); },
			removeAttribute(name) { delete this[name]; }
		};
		nodes.push(node);
		return node;
	};
	globalThis.document = {body: element('body'), createElement: element};
	globalThis.window = {cancelAnimationFrame() {}};
	t.after(() => { delete globalThis.document; delete globalThis.window; });
	const textures = textureTracker();
	const view = domView(textures);
	return {nodes, textures, view, browse: browser(view, textures)};
}

test('the DOM control keeps 12 card slots, treats titles as text and resets details and images', async t => {
	const {nodes, view, browse} = fixture(t);
	const count = nodes.length;
	const items = Array.from({length: 42}, (_, i) => ({
		title: '<b>Item ' + i + '</b>', badge: 'Watched', meta: 'Year', src: 'data:image/jpeg;base64,' + i
	}));
	browse.offline(items, 'Sample');
	const images = nodes.filter(node => node.tag === 'img');
	assert.equal(images.length, 13);
	assert.equal(images.filter(node => !node.hidden).length, 12);
	assert.ok(nodes.some(node => node.textContent === items[0].title));
	browse.key(39);
	browse.key(13);
	assert.equal(view.open, 1);
	assert.equal(view.heading, items[1].title);
	assert.equal(images.at(-1).src, items[1].src);
	browse.key(461);
	assert.equal(browse.state().index, 1);
	assert.equal(images.at(-1).src, undefined);
	await browse.open(2);
	assert.equal(view.background, themes.classic.background);
	browse.offline(items.slice(-2), 'Sample');
	assert.equal(images.filter(node => node.src).length, 2);
	assert.equal(nodes.length, count);
	browse.reset();
});

test('a late image load cannot acknowledge a recycled DOM slot', t => {
	const {nodes, view, textures} = fixture(t);
	const poster = nodes.find(node => node.tag === 'img');
	textures.bind(0, 'blob:new');
	view.art0 = 'blob:new';
	poster.currentSrc = 'blob:old';
	poster.onload();
	assert.equal(textures.has(0, 'blob:new'), false);
	poster.currentSrc = 'blob:new';
	poster.onload();
	assert.ok(textures.has(0, 'blob:new'));
	view.art0 = '';
	poster.onerror();
	assert.equal(textures.errors, 0);
});

test('disconnect prevents pending Movies and Home responses from replacing the sample screen', async t => {
	const {browse, view} = fixture(t);
	let finishMovies, finishHome, pageSignal, homeSignal;
	const pending = browse.live({blob: assert.fail}, {
		movies: async () => (offset, size, signal) => new Promise(resolve => {
			pageSignal = signal;
			finishMovies = resolve;
		}),
		home: signal => new Promise(resolve => {
			homeSignal = signal;
			finishHome = resolve;
		})
	});
	await flush();
	const home = browse.open(0);
	browse.offline([{title: 'Sample card', src: 'data:image/jpeg;base64,AA=='}], 'Sample');
	assert.ok(pageSignal.aborted && homeSignal.aborted);
	finishHome([{name: 'Old row', items: [{id: 'stale'}]}]);
	finishMovies({Items: [movie('stale')]});
	await Promise.all([pending, home]);
	assert.equal(view.title0, 'Sample card');
	assert.equal(view.tab3, 'Connect');
	assert.equal(browse.state().art, undefined);
	assert.equal(browse.state().source, 'Sample');
	browse.reset();
});

test('a failed Movies page can be retried from the tab without a new session', async t => {
	const {browse, view} = fixture(t);
	let reads = 0;
	const offsets = [];
	const session = {blob: async () => new Blob(['image'], {type: 'image/jpeg'})};
	window.Image = class { async decode() {} };
	await browse.live(session, {
		movies: async () => async offset => {
			offsets.push(offset);
			if (++reads === 1) throw Error('unavailable');
			return {Items: [movie('one')], TotalRecordCount: 1};
		}
	});
	assert.match(view.status, /retry/);
	assert.equal(browse.state().pages.failed, true);
	await browse.open(1);
	await flush();
	assert.deepEqual(offsets, [0, 0]);
	assert.equal(view.status, '');
	assert.equal(view.title0, 'Movie one');
	assert.equal(browse.state().bound, true);
	assert.equal(browse.state().pages.exhausted, true);
	browse.reset();
});

test('a burst retargets one animation and binds the eventual card before Details and Back', t => {
	const {browse, view} = fixture(t);
	const frames = new Map();
	let time = 0, serial = 0;
	t.mock.method(performance, 'now', () => time);
	window.requestAnimationFrame = fn => { frames.set(++serial, fn); return serial; };
	window.cancelAnimationFrame = id => frames.delete(id);
	browse.offline(Array.from({length: 60}, (_, i) => ({title: 'Card ' + i, src: 'image:' + i})), 'Sample');
	for (let i = 1; i <= 16; i++) {
		browse.key(40);
		assert.equal(browse.state().index, i * 3);
		assert.equal(frames.size, 1);
	}
	time = 240;
	frames.get(serial)();
	assert.equal(browse.state().scroll, browse.state().target);
	assert.equal(view.title0, 'Card 48');
	assert.equal(view.art0, 'image:48');
	browse.key(13);
	assert.equal(view.heading, 'Card 48');
	browse.key(461);
	assert.equal(browse.state().index, 48);
	browse.key(38);
	browse.reset();
	assert.equal(frames.size, 0);
});
