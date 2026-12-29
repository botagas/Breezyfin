import test from 'node:test';
import assert from 'node:assert/strict';
import {cardFixture} from '../card-fixture.mjs';

const homeCard = t => cardFixture(t, 'MediaRow', `
	<div class="card cardCinematic spottable" tabindex="0">
		<div class="cardImage"><img><div class="progressBar"></div><div class="episodeBadge"></div></div>
		<div class="cardInfo">Title</div>
	</div>`, {
	'card-surface-gradient': 'navy',
	'card-placeholder-gradient': 'gray',
	'card-border-rest': 'silver',
	'card-border-focus': 'white'
});

// jsdom does not resolve pseudo-elements or selector specificity for the focus border.
function matchingStyles(element, suffix = '') {
	const doc = element.ownerDocument;
	return [...doc.styleSheets[0].cssRules].filter(rule =>
		rule.selectorText?.split(',').some(selector =>
			selector.endsWith(suffix) && element.matches(suffix ? selector.slice(0, -suffix.length) : selector)
		)
	).map(rule => rule.style);
}

function backingStyle(card, property) {
	const values = matchingStyles(card, '::before').map(style => style.getPropertyValue(property)).filter(Boolean);
	return values[values.length - 1];
}

test('cinematic Home separates the themed backing from the rounded focus border', async t => {
	const {browser, doc, card, image} = await homeCard(t);
	const check = () => {
		const style = browser.getComputedStyle(image);
		assert.equal(style.background, 'none');
		assert.equal(style.overflow, 'hidden');
		assert.equal(style.borderRadius, '1rem');
		assert.equal(backingStyle(card, 'background'), 'navy');
		assert.equal(backingStyle(card, 'pointer-events'), 'none');
		assert.equal(backingStyle(card, 'position'), 'absolute');
		assert.equal(backingStyle(card, 'padding'), style.borderTopWidth);
		assert.equal(backingStyle(card, 'border-radius'), style.borderRadius);
		assert.equal(backingStyle(card, 'width'), style.width);
		assert.equal(backingStyle(card, 'aspect-ratio'), '16 / 9');
		const [fade] = matchingStyles(image, '::after');
		assert.equal(fade.background, 'var(--bf-theme-card-bottom-fade-gradient)');
	};
	for (const [animations, all] of [['on', 'on'], ['off', 'on'], ['off', 'off']]) {
		doc.documentElement.dataset.bfAnimations = animations;
		doc.documentElement.dataset.bfAllAnimations = all;
		check();
		assert.equal(browser.getComputedStyle(image).borderColor, 'silver');
		card.focus();
		check();
		assert.ok(matchingStyles(image).some(style => style.getPropertyValue('border-color') === 'white'));
		card.blur();
	}
	const placeholder = doc.createElement('div');
	placeholder.className = 'placeholder';
	image.replaceChildren(placeholder);
	check();
	assert.equal(browser.getComputedStyle(placeholder).background, 'gray');
});

test('the backing follows the explicit compact dimensions on legacy TVs', async t => {
	const {browser, doc, card, image} = await homeCard(t);
	for (const attr of ['data-bf-webos-v6-compat', 'data-bf-webos-legacy']) {
		doc.documentElement.setAttribute(attr, 'on');
		const style = browser.getComputedStyle(image);
		assert.equal(backingStyle(card, 'width'), '24rem');
		assert.equal(backingStyle(card, 'height'), '13.5rem');
		assert.equal(backingStyle(card, 'aspect-ratio'), 'auto');
		assert.equal(style.width, backingStyle(card, 'width'));
		assert.equal(style.height, backingStyle(card, 'height'));
		doc.documentElement.removeAttribute(attr);
	}
});

test('the regular MediaRow used by Watchlist and Calendar keeps its original surface', async t => {
	const {browser, card, image} = await homeCard(t);
	card.classList.remove('cardCinematic');
	assert.equal(browser.getComputedStyle(image).background, 'navy');
	assert.equal(matchingStyles(card, '::before').length, 0);
});
