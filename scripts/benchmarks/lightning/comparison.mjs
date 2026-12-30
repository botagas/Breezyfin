import {transitions} from './transitions.mjs';

const $ = selector => document.querySelector(selector);
const spotlight = id => $('[data-spotlight-id="' + id + '"]');
const detail = name => $('[data-md-nav="' + name + '"]');
const first = () => spotlight('Continue Watching-0');
const card = index => $('#library-grid [data-index="' + index + '"]');
const movies = () => Array.from(document.querySelectorAll('button,[role=button],.spottable'))
	.find(el => el.innerText.trim() === 'Movies' || el.getAttribute('aria-label') === 'Movies');

export function press(target, code, key = {13: 'Enter', 27: 'Escape', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown'}[code]) {
	for (const type of ['keydown', 'keyup']) {
		target.dispatchEvent(new window.KeyboardEvent(type, {
			bubbles: true, cancelable: true, key, code: key, keyCode: code, which: code
		}));
	}
}

export function tap(x, y) {
	document.dispatchEvent(new window.MouseEvent('click', {bubbles: true, clientX: x, clientY: y}));
}

// Compare a local fingerprint, not catalog names, user IDs, artwork URLs or credentials.
export function movieOrder(ids) {
	if (ids.length !== 3 || ids.some(id => !id)) throw Error('Cannot verify movie order');
	return ids.join('|').split('').reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 0);
}

function enact(testUser) {
	let fingerprint;
	const home = () => spotlight('home-row-more-continueWatching');
	function state(goal, index) {
		const el = document.activeElement;
		const loaded = img => Boolean(img?.complete && img.naturalWidth);
		const poster = node => loaded(node?.querySelector('img'));
		if (goal === 'home') return {focus: Boolean(home()) && el === first(), ready: poster(first())};
		if (goal === 'popup') return {focus: Boolean(movies()), ready: Boolean(movies())};
		if (goal === 'grid' || goal === 'card') {
			const tile = card(index);
			return {focus: Boolean(tile) && (goal === 'grid' || el === tile), ready: poster(tile)};
		}
		const image = Array.from(document.querySelectorAll('img')).find(img => img.width >= 1750);
		const nav = el?.dataset.mdNav;
		if (goal === 'details') return {focus: Boolean(detail('audio') && nav), ready: loaded(image)};
		if (goal === 'intro') return {focus: ['audio','subtitle','play','back','intro-action'].includes(nav), ready: loaded(image)};
		return {focus: Boolean(detail(goal)) && detail(goal) === el,
			ready: goal === 'cast-toggle' ? poster(detail('cast')) : loaded(image)};
	}
	function action(name) {
		const el = document.activeElement;
		if (name === 'libraries' && home()) return spotlight('toolbar-libraries').click();
		if (name === 'movies' && home()) return movies().click();
		if (name === 'first' && card(0)) {
			const ids = [0,1,2].map(n => card(n)?.querySelector('img')?.src.match(/\/Items\/([0-9a-f]+)\/Images\//i)?.[1]);
			const next = movieOrder(ids);
			if (fingerprint !== undefined && next !== fingerprint) throw Error('Catalog changed');
			fingerprint = next;
			return card(0).focus();
		}
		if ((name === 'up' || name === 'down') && el.closest('#library-grid [data-index]')) return press(el, name === 'up' ? 38 : 40);
		if (name === 'open' && el === card(0)) return el.click();
		if (name === 'anchor' && detail('audio')) return detail('audio').focus();
		if (name === 'right' && detail('audio')) return press(el, 39);
		if (name === 'more' && el === detail('play')) return press(el, 40);
		if (name === 'overview' && el === detail('cast-toggle')) return press(el, 38);
		if (name === 'back' && detail('cast-toggle')) return press(el, 27);
		if (name === 'home' && card(0)) return spotlight('toolbar-home').click();
		throw Error('Unexpected Enact action: ' + name);
	}
	return {
		active: () => testUser() === true && document.documentElement.dataset.bfRuntimeSuspended !== 'true' &&
			!$('[data-bf-screensaver="true"]'),
		state, action, checkpoint: () => ({order: fingerprint, home: Boolean(home()), nodes: document.querySelectorAll('*').length})
	};
}

function lightning(lab, expected) {
	function state(goal, index) {
		const s = lab.state();
		if (goal === 'popup') return {focus: s.popup === 'libraries', ready: s.popup === 'libraries'};
		if (['home','grid','card'].includes(goal)) {
			const route = goal === 'home' ? 'home' : 'movies';
			return {
				focus: s.route === route && s.focused === -1 && s.index === index && !s.details,
				ready: s.drawn, bound: s.bound, pending: s.art?.pending
			};
		}
		if (s.route !== 'details') return {focus: false, ready: false};
		const focus = goal === 'details' || (goal === 'intro' ? !s.section : s.control === goal);
		return {focus, ready: goal === 'cast-toggle' ? s.castDrawn : s.drawn};
	}
	function action(name) {
		const s = lab.state();
		if (name === 'libraries' && s.route === 'home') return tap(1711, 65);
		if (name === 'movies' && s.popup === 'libraries') return tap(1458, 232);
		if (name === 'first' && s.route === 'movies' && s.index === 0) {
			if (!lab.matchesMovies(expected)) throw Error('Different movie order');
			return;
		}
		if ((name === 'up' || name === 'down') && s.route === 'movies') return press(document, name === 'up' ? 38 : 40);
		if (name === 'open' && s.route === 'movies' && s.index === 0) return tap(200, 414);
		if (name === 'anchor' && s.control === 'audio') return;
		if (name === 'right' && s.route === 'details') return press(document, 39);
		if (name === 'more' && s.control === 'play') return press(document, 40);
		if (name === 'overview' && s.control === 'cast-toggle' && s.settled) return press(document, 38);
		if (name === 'back' && s.route === 'details' && s.settled) return press(document, 27);
		if (name === 'home' && s.route === 'movies') return tap(522, 64);
		throw Error('Unexpected Lightning action: ' + name);
	}
	return {
		state, action,
		active() {
			const s = lab.state();
			return s.renderer === 'lightning-shell' && s.phase === 'connected' && s.source === 'TestUser' && !s.video && !s.textureErrors;
		},
		checkpoint() {
			const {style, mode, shader, art, preload, textureErrors, index, pages} = lab.state();
			return {style, mode, shader, art, preload, index, pages: pages?.pages,
				errors: textureErrors, nodes: document.querySelectorAll('*').length, memory: lab.memory()};
		}
	};
}

export async function compare({testUser, expected, ...options} = {}) {
	const lab = window.lightningLab;
	if (lab ? !Number.isInteger(expected) : typeof testUser !== 'function') throw Error('Missing comparison guard');
	const adapter = lab ? lightning(lab, expected) : enact(testUser);
	return guardedRoute(running => transitions({...adapter, active: () => running() && adapter.active()}, options));
}

export async function guardedRoute(run) {
	let interrupted = false;
	const cancel = () => { interrupted = true; };
	const guard = event => { if (event.isTrusted) cancel(); };
	const events = ['keydown', 'pointerdown', 'wheel', 'visibilitychange'];
	for (const type of events) document.addEventListener(type, guard, true);
	window.addEventListener('lightning-lab-interrupt', cancel);
	try {
		return await run(() => !interrupted && !$('video'));
	} finally {
		for (const type of events) document.removeEventListener(type, guard, true);
		window.removeEventListener('lightning-lab-interrupt', cancel);
	}
}
