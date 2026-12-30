import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as flush} from 'node:timers/promises';
import {videoProbe} from './probe.mjs';

const item = {id: 'item', type: 'Movie', title: 'Sample'};
const data = {MediaSources: [{Id: 'source', Protocol: 'File', MediaStreams: [
	{Type: 'Video', VideoRangeType: 'HDR10'}, {Type: 'Subtitle', Codec: 'srt', Index: 4}
]}]};

function deferred() {
	let resolve;
	const promise = new Promise(done => { resolve = done; });
	return {promise, resolve};
}

function setup(t, config) {
	const nodes = [], exits = [], view = {};
	const revoked = t.mock.method(URL, 'revokeObjectURL', () => {});
	t.mock.method(URL, 'createObjectURL', () => 'blob:lab');
	globalThis.document = {
		createElement(name) {
			if (name === 'track') return Object.assign(new EventTarget(), {track: new EventTarget()});
			return Object.assign(new EventTarget(), {
				loads: 0, currentTime: 3, paused: true, readyState: 4,
				pause() { this.paused = true; },
				async play() { this.paused = false; this.dispatchEvent(new Event('playing')); },
				load() { this.loads++; },
				appendChild(child) { this.caption = child; },
				replaceChildren() { delete this.caption; },
				removeAttribute(key) { delete this[key]; },
				remove() { this.removed = true; }
			});
		},
		body: {prepend: node => nodes.push(node)}
	};
	const session = {
		userId: 'user', json: async () => data, mediaUrl: path => path,
		blob: async () => new Blob(['WEBVTT'])
	};
	const probe = videoProbe(view, reason => exits.push(reason), config);
	t.after(() => { probe.stop(); delete globalThis.document; });
	return {probe, session, view, nodes, exits, revoked};
}

test('muted original-file playback handles pause, seeks, text cues and Back without leaving a track', async t => {
	const {probe, session, view, nodes, exits, revoked} = setup(t);
	assert.ok(await probe.start(session, item, true));
	const [video] = nodes;
	assert.equal(video.src, '/Videos/item/stream?static=true&mediaSourceId=source');
	assert.equal(video.muted, true);
	assert.equal(view.browse, 0);
	assert.equal(probe.state().range, 'HDR10');
	assert.equal(await probe.start(session, item), false);
	const {track} = video.caption;
	assert.equal(track.mode, 'hidden');
	track.activeCues = [{getCueAsHTML: () => ({textContent: 'Sample text'})}];
	track.dispatchEvent(new Event('cuechange'));
	assert.equal(view.caption, 'Sample text');
	assert.equal(probe.state().cues, 1);
	probe.key(13);
	probe.key(37);
	assert.equal(video.paused, true);
	assert.equal(video.currentTime, 0);
	probe.key(39);
	assert.equal(video.currentTime, 10);
	probe.key(13);
	assert.equal(video.paused, false);
	probe.key(461);
	probe.stop();
	track.dispatchEvent(new Event('cuechange'));
	assert.equal(view.caption, '');
	assert.equal(view.browse, 1);
	assert.equal(video.loads, 1);
	assert.equal(video.src, undefined);
	assert.ok(video.removed);
	assert.equal(probe.state(), null);
	assert.equal(exits.length, 1);
	assert.deepEqual(revoked.mock.calls.map(call => call.arguments), [['blob:lab']]);
});

test('closing during metadata lookup prevents a late start and leaves the replacement intact', async t => {
	const {probe, session, nodes, exits} = setup(t);
	const metadata = deferred();
	const pending = probe.start({...session, json: () => metadata.promise}, item);
	probe.key(27);
	assert.ok(await probe.start(session, item));
	metadata.resolve(data);
	assert.equal(await pending, false);
	assert.equal(nodes[0].src, undefined);
	assert.equal(nodes[1].paused, false);
	assert.equal(exits.length, 1);
});

test('a late subtitle response or error cannot change the active video', async t => {
	const {probe, session, nodes, exits, revoked} = setup(t);
	const cues = deferred();
	await probe.start({...session, blob: () => cues.promise}, item, true);
	probe.stop();
	await probe.start(session, item);
	cues.resolve(new Blob(['WEBVTT']));
	nodes[0].dispatchEvent(new Event('error'));
	await flush();
	assert.equal(nodes[0].caption, undefined);
	assert.equal(nodes[1].caption, undefined);
	assert.equal(revoked.mock.callCount(), 0);
	assert.ok(probe.active);
	nodes[1].dispatchEvent(new Event('ended'));
	assert.deepEqual(exits, [undefined, 'Ended']);
	assert.equal(probe.active, false);
});

test('Off cancels only the current caption request and never reattaches old cues', async t => {
	const {probe, session, view, nodes, revoked} = setup(t);
	const pending = deferred();
	let signal;
	const blob = async (path, owner) => {
		assert.ok(path.endsWith('/4/Stream.vtt'));
		if (signal) return new Blob(['WEBVTT']);
		signal = owner;
		return pending.promise;
	};
	await probe.start({...session, blob}, item, {subtitle: 4});
	assert.equal(probe.select(1, -1), true);
	assert.equal(signal.aborted, true);
	assert.equal(probe.select(1, 4), true);
	await flush();
	const [video] = nodes;
	const old = video.caption;
	pending.resolve(new Blob(['WEBVTT']));
	await flush();
	assert.equal(video.caption, old);
	assert.ok(probe.select(1, -1));
	assert.equal(view.caption, '');
	assert.equal(video.caption, undefined);
	assert.equal(revoked.mock.callCount(), 1);
	old.track.activeCues = [{getCueAsHTML: () => ({textContent: 'Late'})}];
	old.track.dispatchEvent(new Event('cuechange'));
	assert.equal(view.caption, '');
	assert.equal(video.loads, 0);
	assert.ok(video.muted);
});

test('native matching receives the selected stream index and prepared seeks stay within duration', async t => {
	const match = t.mock.fn(() => ({applied: true}));
	const {probe, session, nodes} = setup(t, {selectNative: match});
	const metadata = deferred();
	const start = probe.start({...session, json: () => metadata.promise}, item, {audio: 7, seconds: 30});
	const [video] = nodes;
	video.readyState = 0;
	video.duration = 90;
	assert.ok(probe.seek(44));
	assert.ok(probe.select(0, 9));
	const streams = [{Type: 'Audio', Index: 7}, {Type: 'Audio', Index: 9}];
	metadata.resolve({MediaSources: [{Id: 'source', Protocol: 'File', MediaStreams: streams}]});
	await start;
	video.readyState = 1;
	video.dispatchEvent(new Event('loadedmetadata'));
	assert.equal(video.currentTime, 44);
	assert.deepEqual(match.mock.calls[0].arguments[0], {video, mediaTracks: streams, selectedTrackIndex: 9});
	assert.equal(probe.state().audioStatus, 'applied');
	assert.equal(probe.select(1, 5), false);
	assert.ok(probe.seek(99));
	assert.equal(video.currentTime, 90);
	assert.ok(probe.seek(-5));
	assert.equal(video.currentTime, 0);
	assert.ok(video.muted);
	probe.stop();
	assert.equal(probe.select(0, 9), false);
	assert.equal(probe.seek(9), false);
});
