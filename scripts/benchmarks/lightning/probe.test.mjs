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

function setup(t) {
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
	const probe = videoProbe(view, reason => exits.push(reason));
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
