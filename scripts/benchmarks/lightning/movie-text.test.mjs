import test from 'node:test';
import assert from 'node:assert/strict';
import {movieText} from './movie-text.mjs';

const label = (text, props) => ({text, maxWidth: 544, fontFamily: 'sans-serif', ...props});

function fixture() {
	let loaded = true, paints = 0, cleared = 0;
	const cache = movieText({
		font: {isFontLoaded: () => loaded},
		getCacheKey: ({text, maxWidth, fontFamily}) => JSON.stringify([text, maxWidth, fontFamily]),
		renderText: ({text, maxWidth}) => ({
			width: text ? maxWidth : 0, height: 27,
			renderSource: () => ({text, paint: ++paints})
		}),
		clearCache: () => cleared++
	});
	return {cache, render: cache.engine.renderText, ready: value => { loaded = value; }, cleared: () => cleared};
}

test('plain text uses the same spacing for layout and paint without changing source or styled runs', () => {
	const {cache, render} = fixture();
	const stream = Object.freeze(label('#6   English'));
	assert.equal(render(stream).renderSource().text, '#6 English');
	cache.active(true);
	assert.equal(render(stream), render(label('#6 English')));
	assert.equal(render({...stream, richText: true}).renderSource().text, '#6   English');
	assert.equal(stream.text, '#6   English');
});

test('only active Movies reuse a layout, never the bitmap or a recycled label', () => {
	const {cache, render} = fixture();
	const props = label('First');
	assert.notEqual(render(props), render(props));
	cache.active(true);
	const first = render(props);
	props.text = 'Second';
	assert.notEqual(render(props), first);
	assert.equal(render(label('First')), first);
	assert.notEqual(render(label('First', {maxWidth: 360})), first);
	assert.deepEqual(first.renderSource(), {text: 'First', paint: 1});
	assert.deepEqual(first.renderSource(), {text: 'First', paint: 2});
	cache.active(false);
	assert.notEqual(render(label('First')), first);
	cache.active(true);
	assert.equal(render(label('First')), first);
	assert.deepEqual(cache.stats(), {entries: 3, misses: 3, hits: 2});
});

test('font fallback, rich text, oversized and failed layouts cannot populate the cache', () => {
	const {cache, ready, render} = fixture();
	cache.active(true);
	ready(false);
	const fallback = render(label('Title'));
	ready(true);
	for (const props of [label('Title', {fontFamily: 'Other'}), label('Title', {richText: true}),
		label('a'.repeat(161)), label('')]) assert.notEqual(render(props), render(props));
	assert.equal(cache.stats().entries, 0);
	assert.notEqual(render(label('Title')), fallback);
	assert.equal(cache.stats().entries, 1);
});

test('layout retention is bounded, refreshes on use and clears with the engine and session', () => {
	const {cache, render, cleared} = fixture();
	cache.active(true);
	const initial = Array.from({length: 192}, (_, i) => render(label(String(i))));
	assert.equal(render(label('0')), initial[0]);
	render(label('192'));
	assert.equal(cache.stats().entries, 192);
	assert.equal(render(label('0')), initial[0]);
	assert.notEqual(render(label('1')), initial[1]);
	cache.engine.clearCache();
	assert.equal(cleared(), 1);
	assert.equal(cache.stats().entries, 0);
	render(label('Title'));
	cache.reset();
	assert.notEqual(render(label('Title')), render(label('Title')));
	assert.deepEqual(cache.stats(), {entries: 0, misses: 0, hits: 0});
});
