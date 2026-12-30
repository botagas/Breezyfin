import {callbackFps} from '../measure.mjs';
import {guardedRoute, press, tap} from './comparison.mjs';

// Inspector-only. Do not start playback, change preferences, join groups or return catalog text.
export async function panelJourney({scenario = 'browse', pace = 140} = {}) {
	if (!['browse', 'controls'].includes(scenario) || !Number.isInteger(pace) || pace < 120 || pace > 500) {
		throw Error('Invalid panel journey');
	}
	return guardedRoute(async running => {
		const lab = window.lightningLab;
		const events = [], gaps = [];
		const time = () => performance.now();
		const check = () => {
			const s = lab?.state();
			if (!running() || !document.hasFocus() || document.hidden || s?.source !== 'TestUser' || s.phase !== 'connected' ||
				s.renderer !== 'lightning-shell' || s.video || s.textureErrors || window.innerWidth !== 1920 ||
				window.innerHeight !== 1080) throw Error('Inactive TestUser route');
			return s;
		};
		const first = check();
		if (first.route !== 'home' || first.details || first.pending || first.focused !== -1 || first.index || first.more) {
			throw Error('Start on Home card zero');
		}
		const next = () => new Promise(resolve => window.requestAnimationFrame(resolve));
		const start = time();
		let last = start, frame;
		function tick() {
			const now = time();
			gaps.push(now - last);
			last = now;
			frame = window.requestAnimationFrame(tick);
		}
		async function step(name, send, match) {
			check();
			const begin = time();
			send();
			let s, elapsed, firstMatch;
			do {
				await next();
				s = check();
				elapsed = time() - begin;
				if (elapsed > 8500) throw Error('Unexpected state after ' + name);
				if (!s.pending && match(s)) firstMatch ??= elapsed;
			} while (firstMatch === undefined || elapsed < pace);
			if (!match(s)) throw Error('Focus left ' + name);
			events.push({name, first: Math.round(firstMatch), route: s.route, shader: s.shader,
				empty: s.empty, unavailable: s.unavailable, message: s.message, drawn: s.drawn,
				wanted: s.art.wanted, ready: s.art.ready, pending: s.art.pending, failures: s.art.failures,
				allocated: lab.memory()?.memUsed, labels: lab.labelStats().entries});
		}
		const key = (name, code, match) => step(name, () => press(document, code), match);
		const tapAt = (name, x, y, match) => step(name, () => tap(x, y), match);
		const pop = name => s => s.popup === name && !s.message;
		const route = name => s => s.route === name && !s.popup && !s.message;
		const header = (name, x) => tapAt(name, x, 65, route(name));
		const libraries = () => tapAt('libraries', 1711, 65, pop('libraries'));
		const home = () => header('home', 530);
		const enter = (name, match) => key(name, 13, match);
		const back = match => key('back', 461, match);
		const search = () => tapAt('keyboard', 939, 65, pop('search'));

		async function browse() {
			await key('more', 38, s => s.more);
			await enter('row', route('homeSection'));
			await back(s => route('home')(s) && s.more);
			await key('card', 40, s => !s.more && s.focused === -1);
			await header('favorites', 741);
			await header('watchlist', 1154);
			await header('calendar', 1356);
			for (const [index, target] of [[2, 'requests'], [3, 'discovery'], [1, 'library']]) {
				await libraries();
				await tapAt(target, 1458, 232 + index * 92, index === 1 ? pop('allLibraries') : route(target));
				if (index === 1) await enter('firstLibrary', route('library'));
			}
			await search();
			await step('term', () => {
				for (const c of 'the') press(document, c.toUpperCase().charCodeAt(0), c);
			}, s => s.editing && s.length === 3);
			await enter('results', route('search'));
			await libraries();
			await enter('movies', s => route('movies')(s) && s.focused === -1 && s.index === 0);
			await enter('details', s => route('details')(s) && s.control === 'audio');
			await enter('audio', pop('audio'));
			await back(route('details'));
			await key('subtitle', 39, s => s.control === 'subtitle');
			await enter('subtitles', pop('subtitle'));
			await back(route('details'));
			await key('previewButton', 39, s => s.control === 'play');
			await enter('preview', route('player'));
			await key('skipButton', 39, s => s.focus === 3);
			await key('timeline', 38, s => s.focus === 7);
			await key('seek', 39, s => s.focus === 7 && s.position > 0);
			await back(route('details'));
			await back(route('movies'));
			await home();
		}
		async function controls() {
			await search();
			for (let i = 1; i <= 8; i++) await key('letter', 39, s => s.searchFocus === i);
			for (let i = 7; i >= 0; i--) await key('letter', 37, s => s.searchFocus === i);
			await back(route('home'));
			await tapAt('account', 1799, 65, pop('account'));
			await enter('settings', s => s.route === 'settings' && s.zone === 'tabs');
			for (let i = 1; i <= 5; i++) await key('settingsTab', 40, s => s.section === i);
			await key('diagnostics', 39, s => s.zone === 'rows');
			for (let i = 1; i <= 5; i++) await key('diagnosticRow', 40, s => s.row === i);
			await back(route('home'));
			await tapAt('syncPlay', 1532, 65, s => s.route === 'syncPlay');
			await key('watchParty', 40, s => s.route === 'watchParty');
			await key('room', 39, s => s.zone === 'rows');
			await enter('localHost', s => s.route === 'watchParty' && s.row === 0);
			await key('title', 40, s => s.row === 1);
			await enter('queue', pop('queue'));
			await back(s => s.route === 'watchParty' && s.popup === 'sections');
			await back(route('home'));
			await home();
		}
		try {
			frame = window.requestAnimationFrame(tick);
			await next();
			if (scenario === 'browse') await browse();
			else await controls();
			await next();
			const end = check();
			if (end.index || end.focused !== -1 || end.details || lab.labelStats().active) throw Error('Home not restored');
			return {scenario, pace, mode: first.mode, events, gaps, fps: callbackFps(gaps, [[0, last - start]])};
		} finally {
			window.cancelAnimationFrame(frame);
		}
	});
}
