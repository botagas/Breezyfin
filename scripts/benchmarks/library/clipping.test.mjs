import test from 'node:test';
import assert from 'node:assert/strict';
import {cardFixture as compileCard} from '../card-fixture.mjs';

const cardFixture = t => compileCard(t, 'PosterMediaCard',
	'<div class="card landscapeGrid" tabindex="0"><div class="image"><img></div></div>');

test('landscape artwork keeps the same rounded clip at rest, on focus, and after recycling', async t => {
	const {browser, doc, card, image} = await cardFixture(t);
	const checkImage = () => {
		const style = browser.getComputedStyle(image);
		assert.equal(style.borderRadius, '1rem');
		assert.equal(style.overflow, 'hidden');
	};
	doc.body.dataset.bfLibrarySurface = 'static';
	for (const [animations, all] of [['on', 'on'], ['off', 'on'], ['off', 'off']]) {
		doc.documentElement.dataset.bfAnimations = animations;
		doc.documentElement.dataset.bfAllAnimations = all;
		checkImage();
		assert.equal(browser.getComputedStyle(image).boxSizing, 'border-box');
		assert.match(browser.getComputedStyle(card).borderRadius, /^0(px)?$/);
		card.focus();
		checkImage();
		card.blur();
		image.replaceChildren(doc.createElement('img'));
		checkImage();
	}
	card.className = 'card posterGrid';
	checkImage();
	assert.equal(browser.getComputedStyle(card).borderRadius, '1.1rem');
	card.className = 'card landscapeGrid';
	delete doc.body.dataset.bfLibrarySurface;
	checkImage();
	assert.equal(browser.getComputedStyle(card).borderRadius, '1.1rem');
});

test('only the optimized Library drops the surface below a poster and the image fade', async t => {
	const {browser, doc, card, image} = await cardFixture(t);
	const bitmap = image.querySelector('img');
	const transition = () => browser.getComputedStyle(bitmap).transition;
	const background = () => browser.getComputedStyle(image).background;
	const idle = transition();
	assert.match(idle, /opacity/);
	doc.body.dataset.bfLibrarySurface = 'static';
	assert.equal(transition(), 'none');
	assert.equal(background(), 'none');
	image.classList.add('placeholder');
	assert.notEqual(background(), 'none');
	image.classList.remove('placeholder');
	card.className = 'card posterGrid';
	assert.equal(transition(), idle);
	assert.notEqual(background(), 'none');
});

test('the Library layer hint applies only to active landscape bitmaps and stops during suspension', async t => {
	const {browser, doc, card, image} = await cardFixture(t);
	const bitmap = image.querySelector('img');
	const hinted = element => browser.getComputedStyle(element).willChange === 'transform';
	assert.equal(hinted(bitmap), false);
	doc.body.dataset.bfLibraryImageLayers = 'on';
	assert.equal(hinted(bitmap), true);
	assert.equal(hinted(card), false);
	assert.equal(hinted(image), false);
	doc.documentElement.dataset.bfRuntimeSuspended = 'true';
	assert.equal(hinted(bitmap), false);
	doc.documentElement.dataset.bfRuntimeSuspended = 'false';
	assert.equal(hinted(bitmap), true);
	card.className = 'card posterGrid';
	assert.equal(hinted(bitmap), false);
});
