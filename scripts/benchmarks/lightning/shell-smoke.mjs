import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve as fromCwd} from 'node:path';
import {pathToFileURL} from 'node:url';
import {movieOrder} from './comparison.mjs';
import {browseChecks} from './panel-smoke.mjs';
import {detailChecks} from './player-smoke.mjs';
import {sectionChecks} from './section-smoke.mjs';
import {artworkChecks} from './artwork-smoke.mjs';

// Pass a separately installed playwright-core entry, a Chrome binary and the built app.
const args = process.argv.slice(2);
const [mod, executablePath, app, output] = args.filter(arg => !arg.startsWith('--'));
const comparison = args.find(arg => arg.startsWith('--compare='))?.slice('--compare='.length);
const journey = args.find(arg => arg.startsWith('--journey='))?.slice('--journey='.length);
const retention = args.find(arg => arg.startsWith('--retention='))?.slice('--retention='.length);
if (args.includes('--pressure') && !retention) throw Error('--pressure requires --retention');
const {chromium} = await import(pathToFileURL(fromCwd(mod)));
const browser = await chromium.launch({executablePath, headless: true, chromiumSandbox: true});
try {
	const page = await browser.newPage({viewport: {width: 1920, height: 1080}, deviceScaleFactor: 0.5});
	const errors = [];
	page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
	page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
	if (process.argv.includes('--legacy')) {
		await page.addInitScript(() => {
			for (const [owner, name] of [[window.crypto, 'randomUUID'], [AbortSignal, 'timeout'],
				[AbortSignal, 'any'], [AbortSignal.prototype, 'throwIfAborted']]) {
				Object.defineProperty(owner, name, {value: undefined, configurable: true});
			}
		});
	}
	await page.addInitScript(fakeServer);
	if (comparison) {
		const bundle = await readFile(fromCwd(comparison), 'utf8');
		await page.addInitScript({content: bundle + '\nwindow.RouteCompare = RouteCompare;'});
	}
	if (journey) {
		const bundle = await readFile(fromCwd(journey), 'utf8');
		await page.addInitScript({content: bundle + '\nwindow.PanelCheck = PanelCheck;'});
	}
	if (retention) {
		const bundle = await readFile(fromCwd(retention), 'utf8');
		await page.addInitScript({content: bundle + '\nwindow.LabelCheck = LabelCheck;'});
	}
	await page.goto(pathToFileURL(fromCwd(app)).href);
	const state = () => page.evaluate(() => window.lightningLab.state());
	const bitmaps = () => page.evaluate(() => window.lightningLab.bitmapStats());
	const movieStats = () => page.evaluate(() => window.lightningLab.movieStats());
	const labels = () => page.evaluate(() => window.lightningLab.labelStats());
	const retain = enabled => page.evaluate(value => window.lightningLab.setLabelRetention(value), enabled);
	const configure = values => page.evaluate(v => window.lightningLab.setMovieOptions(v), values);
	const original = {defer: false, slots: false, layout: false};
	const optimized = {defer: true, slots: true, layout: true};
	const restart = (enabled, policy) => page.evaluate(([on, options]) => window.lightningLab.restartArtwork(on, options),
		[enabled, policy]);
	const wait = fn => page.waitForFunction(fn, undefined, {timeout: 10000});
	const key = async k => { await page.keyboard.press(k); await page.waitForTimeout(90); };
	const click = async (x, y) => { await page.mouse.click(x, y); await page.waitForTimeout(180); };
	async function snap(name) {
		if (!output) return;
		await page.waitForTimeout(450);
		await page.screenshot({path: fromCwd(output, name + '.png')});
	}
	const ready = async route => page.waitForFunction(value => {
		const s = window.lightningLab.state();
		return s.phase === 'connected' && s.route === value && s.drawn && !s.art.pending && s.art.ready === s.art.wanted;
	}, route, {timeout: 10000});
	await wait(() => window.lightningLab?.state().drawn);
	assert.equal(await configure(optimized), false);
	assert.equal(await retain(true), false);
	assert.equal(await restart(true), false);
	if (args.includes('--panels')) {
		const active = () => page.evaluate(() => document.activeElement?.id);
		await key('ArrowUp');
		await key('ArrowUp');
		await key('ArrowLeft');
		assert.equal((await state()).focused, 8);
		await key('Enter');
		assert.equal(await active(), 'address');
		await snap('connect');
		await page.keyboard.type('https://test.invalid');
		await key('ArrowDown');
		await key('ArrowRight');
		assert.equal(await active(), 'cancel');
		await key('Enter');
		assert.equal(await page.locator('#address').inputValue(), '');
		assert.equal((await state()).focused, 8);
		await key('Enter');
		await page.keyboard.type('https://test.invalid');
		await key('ArrowDown');
		assert.equal(await active(), 'connect');
		await key('Enter');
	} else await page.evaluate(() => window.lightningLab.connect('https://test.invalid'));
	await ready('home');
	assert.equal((await state()).art.maxEntries, 84);
	assert.equal((await state()).preload, true);
	assert.equal((await state()).mode, 'adaptive');
	const initial = await bitmaps();
	assert.ok(initial.transferred > 0);
	assert.equal(initial.sources, (await state()).art.entries);
	assert.ok(initial.waiting <= 6 && initial.peakBytes <= 8388608);
	assert.equal(await restart(false), true);
	await ready('home');
	assert.equal(await bitmaps(), null);
	assert.equal(await restart(true, {handles: 1}), false);
	assert.equal(await restart(true, {handles: true, crop: true}), false);
	assert.equal(await restart(true, {handles: true, crop: true, schedule: true}), true);
	await ready('home');
	assert.equal((await state()).art.keys, (await state()).art.loaded);
	assert.equal((await state()).textureErrors, 0);
	assert.equal((await bitmaps()).policy.handles, true);
	assert.equal((await bitmaps()).crop.cropped, 0);
	if (args.includes('--artwork')) await artworkChecks({page, key, click, state, ready, bitmaps, restart});
	assert.equal(await restart(true), true);
	await ready('home');
	assert.ok((await bitmaps()).transferred > 0);
	assert.equal(await configure({...original, layout: 'yes'}), false);
	assert.equal(await retain('yes'), false);
	assert.equal(await retain(false), true);
	assert.equal(await retain(true), true);
	assert.equal(await configure(original), true);
	assert.equal(await configure(optimized), true);
	if (retention) {
		await checkReversal(page, wait, ready, args.includes('--pressure'));
		assert.equal(await restart(true), true);
		await ready('home');
	}
	if (journey) {
		await page.evaluate(() => {
			window.labTest.interruption = window.PanelCheck.panelJourney({scenario: 'controls', pace: 500})
				.then(() => 'not interrupted', error => error.message);
		});
		await wait(() => window.lightningLab.state().editing);
		await page.keyboard.press('Escape');
		assert.equal(await page.evaluate(() => window.labTest.interruption), 'Inactive TestUser route');
		await click(530, 65);
		await ready('home');
		for (const scenario of ['browse', 'controls']) {
			const run = await page.evaluate(test => window.PanelCheck.panelJourney({scenario: test}), scenario);
			assert.ok(run.events.length > 25 && run.fps.callbacks > 0);
			assert.ok(run.events.every(event => !event.message));
			assert.ok(run.events.every(event => event.failures === 0));
			if (scenario === 'browse') assert.ok(await page.evaluate(() => window.labTest.seriesPoster));
			assert.equal(run.events.at(-1).route, 'home');
			assert.ok((await labels()).entries === 0);
			await ready('home');
			console.log('Panel journey:', scenario, run.events.length, 'actions passed');
		}
		assert.equal(await restart(true), true);
		await ready('home');
	}
	// Run after the last restart so the Movies check below can verify its retained pages.
	if (comparison) await comparePreload(page);
	const driver = {page, key, click, state, ready, wait, snap};
	if (args.includes('--panels')) await browseChecks(driver);
	if (args.includes('--player')) await detailChecks(driver);
	if (args.includes('--sections')) await sectionChecks(driver);
	await snap('home');
	await click(1712, 65);
	assert.equal((await state()).popup, 'libraries');
	assert.equal(await restart(false), false);
	await key('Escape');
	assert.equal((await state()).popup, '');
	await key('Enter');
	await key('Enter');
	await ready('movies');
	assert.equal((await state()).pages.pages, comparison ? 4 : 1);
	assert.equal(await configure(original), false);
	const beforeHover = await movieStats();
	await page.mouse.move(160, 410);
	await page.mouse.move(360, 420, {steps: 10});
	assert.equal((await movieStats()).windows, beforeHover.windows);
	await page.mouse.move(740, 410);
	assert.equal((await state()).index, 1);
	await page.mouse.move(155, 410);
	assert.equal((await state()).index, 0);
	const entry = await movieStats();
	assert.equal(entry.windows, beforeHover.windows + 2);
	assert.equal(await retain(false), false);
	const held = await labels();
	assert.ok(held.peakCount > 0 && held.peakCount <= 192 && held.peakBytes <= 4194304);
	assert.equal(await restart(false), false);
	assert.equal(await page.evaluate(() => window.lightningLab.setRetention(36)), false);
	await snap('movies');
	for (let i = 0; i < 10; i++) await key('ArrowDown');
	await ready('movies');
	const before = await state();
	assert.ok(before.preload);
	assert.equal(await page.evaluate(() => window.lightningLab.setPreload(false)), false);
	assert.equal(before.index, 30);
	assert.equal(before.scroll, before.target);
	assert.equal(before.imageY, 502);
	// Movies retains pages from the optional 36-row comparison.
	assert.equal(before.pages.pages, comparison ? 4 : 2);
	const scrolled = await movieStats();
	const end = await labels();
	assert.ok(end.peakCount <= 192 && end.peakBytes <= 4194304);
	if (end.fallback) assert.equal(end.entries, 0);
	assert.equal(scrolled.windows - entry.windows, comparison ? 10 : 11);
	assert.ok(scrolled.updates > 0 || comparison);
	assert.ok(scrolled.text.entries > 0 && scrolled.text.entries <= 192);
	assert.ok(scrolled.text.hits > 0);
	if (!comparison) {
		await page.evaluate(() => {
			window.labTest.hold = new Promise(resolve => { window.labTest.release = resolve; });
		});
		await key('ArrowDown');
		await wait(() => window.lightningLab.state().art.pending === 3);
		// The first Up keeps the trailing row in the preload window.
		await key('ArrowUp');
		await key('ArrowUp');
		await key('ArrowDown');
		await page.evaluate(() => {
			window.labTest.release();
			delete window.labTest.hold;
		});
		await ready('movies');
		const reversed = await state();
		assert.equal(reversed.index, before.index);
		assert.equal(reversed.scroll, reversed.target);
		assert.equal(reversed.art.cancelled - before.art.cancelled, 3);
		assert.equal((await movieStats()).updates, scrolled.updates);
	}
	const returnPoint = await state();
	await page.evaluate(() => { window.labTest.delay = 500; });
	await key('Enter');
	assert.equal((await state()).pending, true);
	await key('Escape');
	await page.waitForTimeout(630);
	assert.equal((await state()).route, 'movies');
	await page.evaluate(() => { window.labTest.delay = 0; });
	await key('Enter');
	await ready('details');
	await snap('details');
	assert.equal((await state()).control, 'audio');
	await key('ArrowUp');
	assert.equal((await state()).control, 'back');
	await key('ArrowDown');
	await key('ArrowRight');
	await key('ArrowRight');
	assert.equal((await state()).control, 'play');
	await key('Enter');
	await key('Escape');
	assert.equal((await state()).control, 'play');
	await key('ArrowDown');
	await wait(() => window.lightningLab.state().castDrawn);
	await wait(() => window.lightningLab.state().settled);
	assert.equal((await state()).shader, 'plainScene');
	await snap('cast');
	await key('ArrowDown');
	for (let i = 0; i < 6; i++) await key('ArrowRight');
	assert.equal((await state()).person, 6);
	await key('ArrowUp');
	await key('ArrowUp');
	assert.equal((await state()).control, 'play');
	await key('Escape');
	await ready('movies');
	assert.equal((await state()).index, returnPoint.index);
	assert.equal((await state()).scroll, returnPoint.scroll);
	await click(548, 69);
	await ready('home');
	assert.equal((await labels()).entries, 0);
	assert.equal((await labels()).active, false);
	assert.equal(await page.evaluate(() => window.lightningLab.setRetention(36)), true);
	assert.equal(await page.evaluate(() => window.lightningLab.setPreload(false)), true);
	assert.ok((await state()).art.entries <= 36);
	await page.evaluate(() => { window.labTest.logo = true; });
	await click(854, 351);
	await ready('details');
	await wait(() => window.lightningLab.state().logoSize);
	assert.deepEqual((await state()).logoSize, [409, 230]);
	await snap('logo');
	await click(71, 51);
	await ready('home');
	assert.equal((await state()).index, 1);
	assert.equal((await state()).textureErrors, 0);
	await page.evaluate(() => window.lightningLab.reset());
	await wait(() => window.lightningLab.state().phase === 'offline');
	assert.equal((await state()).recent, 0);
	assert.equal(await bitmaps(), null);
	assert.equal(await restart(true), false);
	assert.deepEqual((await movieStats()).text, {entries: 0, hits: 0, misses: 0});
	assert.equal((await labels()).peakBytes, 0);
	assert.equal(await configure(optimized), false);
	assert.equal((await state()).preload, false);
	await page.evaluate(() => { window.labTest.pattern = 'stripes'; window.lightningLab.connect('https://test.invalid'); });
	await ready('home');
	assert.equal((await state()).preload, true);
	assert.equal((await state()).art.maxEntries, 84);
	for (const [style, mode] of [['lens','live'], ['reference','live'], ['lens','static']]) {
		await page.evaluate(([s, m]) => {
			window.lightningLab.setStyle(s);
			window.lightningLab.setGlass(m);
		}, [style, mode]);
		await snap(style + '-' + mode);
	}
	await page.evaluate(() => window.lightningLab.reset());
	await wait(() => window.lightningLab.state().phase === 'offline');
	await page.evaluate(() => { window.labTest.pattern = 'white'; window.lightningLab.connect('https://test.invalid'); });
	await ready('home');
	await key('ArrowDown');
	await key('ArrowDown');
	await ready('home');
	for (const mode of ['live','static']) {
		await page.evaluate(m => window.lightningLab.setGlass(m), mode);
		await page.waitForTimeout(450);
		await brightHeader(page);
	}
	await page.evaluate(() => window.lightningLab.reset());
	assert.deepEqual(await page.evaluate(() => [window.labTest.logout, window.labTest.bad, document.querySelectorAll('video').length]), [3,0,0]);
	assert.deepEqual(errors, []);
	console.log('Shell: navigation, cancellation, cache, styling and sign out passed');
} finally {
	await browser.close();
}

async function brightHeader(page) {
	// Read the composited WebGL output, not the shader's requested color.
	const png = await page.screenshot({clip: {x: 0, y: 0, width: 1920, height: 128}});
	const pixels = await page.evaluate(async data => {
		const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
		const image = await window.createImageBitmap(new Blob([bytes], {type: 'image/png'}));
		const ctx = document.createElement('canvas').getContext('2d');
		ctx.canvas.width = image.width;
		ctx.canvas.height = image.height;
		ctx.drawImage(image, 0, 0);
		image.close();
		const light = x => ctx.getImageData(Math.floor(x / 2), 32, 1, 1).data[1];
		return {poster: light(430), besideTitle: light(65), icons: [1495, 1584, 1673, 1762].map(light)};
	}, png.toString('base64'));
	assert.ok(pixels.poster > 220, 'White card must be behind the header');
	assert.ok(pixels.besideTitle < 128 && pixels.icons.every(value => value < 150),
		'The title and each icon need a dark backing: ' + JSON.stringify(pixels));
}

async function checkReversal(page, wait, ready, pressure) {
	const home = '0|1|2|3|4|5|6|7|8|9'.split('').reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 0);
	const options = {home, expected: movieOrder(['0','1','2']), enabled: true};
	const run = params => page.evaluate(p => window.LabelCheck.retentionJourney(p), params);
	await assert.rejects(run({...options, home: 0}), /matching Home/);
	await page.evaluate(params => {
		window.labTest.sustained = true;
		window.labTest.interruption = window.LabelCheck.retentionJourney(params)
			.then(() => 'not interrupted', error => error.message);
	}, options);
	await wait(() => window.lightningLab.state().route === 'movies' && window.lightningLab.state().index >= 3);
	await page.keyboard.press('Escape');
	assert.equal(await page.evaluate(() => window.labTest.interruption), 'Inactive retention route');
	await ready('home');
	assert.equal(await page.evaluate(() => window.lightningLab.state().focused), 7);
	await page.keyboard.press('ArrowDown');
	await wait(() => window.lightningLab.state().focused === -1);
	await assert.rejects(run(options), /Movies card zero/);
	await page.keyboard.press('Escape');
	await ready('home');
	assert.equal(await page.evaluate(() => window.lightningLab.restartArtwork(true)), true);
	await ready('home');
	for (const [depth, enabled] of [[36, false], [96, true]]) {
		const result = await run({...options, depth, enabled});
		assert.equal(result.steps.length, depth * 2);
		assert.equal(result.steps[depth-1].index, depth * 3);
		assert.equal(result.steps.at(-1).index, 0);
		assert.equal(result.end.bitmap.sources, result.end.entries);
		assert.ok(result.end.bitmap.transferred > result.before.bitmap.transferred);
		assert.ok(result.end.evictions > result.before.evictions);
		assert.ok(result.turn.pages >= Math.ceil((depth * 3 + 1) / 30));
		assert.equal(result.end.labels.active, enabled);
		if (enabled) assert.ok(result.end.labels.releases > 0);
		assert.equal(result.after.labels.entries, 0);
		assert.ok(result.fps.callbacks > 0);
		assert.equal(await page.evaluate(() => window.lightningLab.labelStats().enabled), true);
		console.log('Retention:', result.steps.length, 'steps, protection', enabled ? 'on' : 'off');
	}
	if (pressure) {
		await page.evaluate(() => { window.labTest.oversized = true; });
		assert.equal(await page.evaluate(() => window.lightningLab.restartArtwork(true)), true);
		await ready('home');
		await assert.rejects(run(options), /Label fallback: criticalCleanupFailed/);
		assert.equal(await page.evaluate(() => window.lightningLab.labelStats().entries), 0);
		console.log('Retention: oversized posters forced a safe release');
		// Expire oversized cached posters without resetting the label owner or renderer.
		const trimmed = await page.evaluate(() => {
			window.labTest.oversized = false;
			const lab = window.lightningLab;
			return lab.setRetention(36) && lab.setRetention(84) && lab.labelStats().fallback;
		});
		assert.equal(trimmed, 'criticalCleanupFailed');
		const recovery = await run(options);
		assert.ok(recovery.end.labels.active && recovery.end.labels.entries > 0);
		console.log('Retention: recovered on the next visit');
	}
	await page.evaluate(() => { window.labTest.sustained = false; });
}

async function comparePreload(page) {
	const expected = movieOrder(['0','1','2']);
	for (const enabled of [false, true, true, false]) {
		const result = await page.evaluate(async params => {
			if (!window.lightningLab.setPreload(params.enabled)) throw Error('Preload change requires idle Home');
			return window.RouteCompare.compare({expected: params.expected, cycles: 1, depth: 10, pace: 160});
		}, {enabled, expected});
		const [check] = result.checkpoints;
		assert.equal(result.events.length, 31);
		assert.equal(check.preload, enabled);
		assert.equal(check.errors, 0);
		const down = result.events.filter(e => e.name === 'down');
		assert.equal(down.length, 10);
		console.log(JSON.stringify({enabled, down: down.map(e => e.ready), drawn: down.filter(e => e.drawn).length,
			frames: result.fps, mem: check.memory.memUsed, requests: check.art.requests}));
	}
	assert.equal(await page.evaluate(() => window.lightningLab.setPreload(true)), true);
	const run = await page.evaluate(order => window.RouteCompare.compare({
		expected: order, cycles: 1, depth: 36, pace: 120
	}), expected);
	const [turn] = run.turns;
	assert.equal(turn.index, 108);
	assert.equal(turn.pages, 4);
	assert.equal(turn.art.entries, 84);
	assert.ok(turn.art.evictions > 0);
	const [end] = run.checkpoints;
	assert.equal(end.index, 0);
	assert.ok(end.art.evictions > turn.art.evictions);
	assert.equal(end.art.entries, 84);
	assert.equal(end.art.failures + end.errors, 0);
	assert.equal(end.art.pending, 0);
	assert.equal(end.shader, 'navLens');
}

function fakeServer() {
	const image = document.createElement('canvas');
	image.width = 960;
	image.height = 540;
	const ctx = image.getContext('2d');
	const blob = () => new Promise(resolve => image.toBlob(resolve, 'image/webp'));
	function pattern(index) {
		const bg = ctx.createLinearGradient(0, 0, 890, 360);
		const palette = [['#11204c','#ee9376'],['#355a94','#79d4d8'],['#633758','#f5b88a'],['#31406d','#b0c9ff']];
		const [night, day] = palette[index % palette.length];
		bg.addColorStop(0, night);
		bg.addColorStop(1, day);
		ctx.fillStyle = bg;
		ctx.fillRect(0, 0, 960, 540);
		ctx.fillStyle = '#fffad4';
		ctx.beginPath();
		ctx.arc(670 - 120 * (index % 4), 170, 125 - 30 * (index % 3), 0, 2 * Math.PI);
		ctx.fill();
		for (let j = 0; j < 5; j++) {
			ctx.fillStyle = night;
			ctx.globalAlpha = 0.32 + 0.15 * j;
			ctx.beginPath();
			ctx.moveTo(0, 540);
			for (let x = 0; x < 990; x += 16) {
				ctx.lineTo(x, 245 + 56*j + 80*Math.sin(0.006*x + 0.69*j + index) + 32*Math.cos(0.009*x+j));
			}
			ctx.lineTo(960, 540);
			ctx.fill();
		}
		ctx.globalAlpha = 1;
		return blob();
	}
	const art = Array.from({length: 6}, (_, i) => pattern(i));
	const posters = [], portraits = [];
	async function scaled(source, height = 225) {
		const poster = document.createElement('canvas');
		poster.width = 400;
		poster.height = height;
		const bitmap = await window.createImageBitmap(await source);
		try {
			poster.getContext('2d').drawImage(bitmap, 0, 0, 400, height);
		} finally {
			bitmap.close();
		}
		return new Promise(resolve => poster.toBlob(resolve, 'image/webp'));
	}
	for (let x = 0; x < 960; x += 15) {
		ctx.fillStyle = x % 30 ? '#fefefe' : '#203251';
		ctx.fillRect(x, 0, 15, 540);
	}
	const stripes = blob();
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(0, 0, 960, 540);
	const patterns = {stripes, white: blob()};
	window.labTest = {bad: 0, logout: 0, delay: 0, pattern: '', logo: false};
	const state = window.labTest;
	const names = ['After Sundown', 'The Inland Sea', 'Trail of Light', 'Northern Skies', 'Coastline', 'Distant Signals'];
	const film = i => ({Id: String(i), Name: names[i % names.length] + (state.sustained ? ' ' + i : ''), Type: 'Movie', ProductionYear: 2026,
		BackdropImageTags: ['tag'], ImageTags: {Primary: 'tag'}, UserData: {PlayedPercentage: 30}});
	const episode = i => ({...film(i), Type: 'Episode', SeriesId: '500', SeasonId: '501', IndexNumber: i - 509,
		SeriesName: 'Expedition', ParentIndexNumber: 1});
	const streams = [
		{Type: 'Audio', Index: 2, Language: 'en', Title: 'English', Codec: 'aac'},
		{Type: 'Audio', Index: 4, Language: 'sv', Title: 'Swedish', Codec: 'ac3'},
		{Type: 'Subtitle', Index: 5, Title: 'Spanish', Codec: 'pgs'},
		{Type: 'Subtitle', Index: 6, Title: 'English', Codec: 'srt'}
	];
	window.fetch = async (url, opts) => {
		const path = url.pathname;
		const reply = value => new Response(JSON.stringify(value), {headers: {'Content-Type': 'application/json'}});
		if (url.origin !== 'https://test.invalid') { state.bad++; throw Error('Unexpected origin'); }
		if (path === '/QuickConnect/Initiate') return reply({Code: 'TEST', Secret: 'mock'});
		if (path === '/QuickConnect/Connect') return reply({Authenticated: true});
		if (path === '/Users/AuthenticateWithQuickConnect') return reply({User: {Name: 'TestUser', Id: 'fake'}, AccessToken: 'synthetic'});
		if (path === '/Sessions/Logout') { state.logout++; return reply({}); }
		if (opts.method !== 'GET') { state.bad++; throw Error('Unexpected write'); }
		if (path === '/SyncPlay/List') return reply([{GroupName: 'Sample group', Participants: [{}, {}]}]);
		if (path === '/Shows/500/Seasons') return reply({Items: [{Id: '501', Name: 'Season One', ChildCount: 2}]});
		if (path === '/Shows/500/Episodes') return reply({Items: [episode(510), episode(511)]});
		if (path.endsWith('/Similar')) return reply({Items: [film(13)], TotalRecordCount: 1});
		if (path.startsWith('/Videos/') && path.endsWith('/Subtitles/6/Stream.vtt')) {
			return new Response('WEBVTT\n\n00:00:00.000 --> 00:01:00.000\nA local test cue\n', {headers: {'Content-Type': 'text/vtt'}});
		}
		if (path === '/Breezyfin/Capabilities') {
			return reply({
				PluginVersion: '1', ContractVersion: '1.0', ServerAbi: '1',
				Features: ['calendar', 'discovery', 'myRequests'].map(id => ({Id: id + '.v1', Enabled: !state.disabled}))
			});
		}
		if (path === '/Breezyfin/MyRequests') return reply({Items: [film(8)], TotalRecordCount: 1});
		if (path === '/Items/Filters2') return reply({Tags: ['17 - Other', '18 - TestUser', 'Not a request']});
		if (path === '/Breezyfin/Calendar' || path === '/Breezyfin/Discovery') {
			if (path === '/Breezyfin/Calendar') {
				const start = url.searchParams.get('start'), end = url.searchParams.get('end');
				const dateOnly = /^\d{4}-\d{2}-\d{2}$/;
				if (![start, end].every(date => dateOnly.test(date)) || Date.parse(end) - Date.parse(start) !== 6 * 86400000) {
					state.bad++;
					return new Response('', {status: 400});
				}
			}
			state.feed = url.searchParams.get('feed');
			return reply({Items: [
				{Id: 'external', Title: 'Distant Signals', UtcDate: '2026-01-20T12:00:00Z', Monitored: true,
					HasFile: false, Type: 'Movie', ProviderIds: {}, Overview: 'Coming soon', CanPlay: false,
					InstanceName: 'Cinema', JellyfinImageItemId: '1', ImageUrl: null}
			], TotalRecordCount: 1});
		}
		if (path.includes('/Images/')) {
			if (state.hold) await state.hold;
			const i = Number(path.split('/')[2]) || 0;
			if (i >= 700 && i < 712) return new Response('', {status: 404});
			if (i === 500 && url.searchParams.get('tag') === 'series') state.seriesPoster = true;
			if (state.portraits && url.searchParams.get('width') === '400') {
				const slot = i % art.length;
				portraits[slot] ??= scaled(art[slot], 600 + slot % 2);
				return new Response(await portraits[slot]);
			}
			if (state.sustained && !state.oversized && url.searchParams.get('width') === '400') {
				const slot = i % art.length;
				posters[slot] ??= scaled(art[slot]);
				return new Response(await posters[slot]);
			}
			return new Response(await (patterns[state.pattern] || art[i % art.length]));
		}
		if (path === '/Users/fake/Views') {
			return reply({Items: [
				{Name: 'Movies', CollectionType: 'movies', Id: 'films'},
				{Name: 'Shows', CollectionType: 'tvshows', Id: 'shows'}
			]});
		}
		if (path.startsWith('/Users/fake/Items/') && path !== '/Users/fake/Items/Resume') {
			if (!url.search) return reply({MediaSources: [{Id: 'file', Protocol: 'File', MediaStreams: streams}]});
			if (url.searchParams.get('fields') !== 'Overview,Genres,People,Studios,MediaStreams') {
				throw Error('Unexpected detail fields');
			}
			const i = Number(path.split('/').pop());
			if (state.delay) await new Promise(resolve => setTimeout(resolve, state.delay));
			const item = i === 500 ? {...film(i), Type: 'Series'} : i >= 510 ? episode(i) : film(i);
			return reply({...item, ImageTags: state.logo ? {Logo: 'logo'} : {}, Genres: ['Adventure', 'Drama'],
				RunTimeTicks: 64200000000, CommunityRating: 8.3, OfficialRating: 'PG',
				Overview: 'When an old signal returns, a small expedition follows the last of the winter light to a village at the edge of the sea.',
				MediaStreams: streams, People: [
					{Name: 'River Ellis', Type: 'Director'},
					...Array.from({length: 8}, (_, n) => ({Type: 'Actor', Name: 'Actor ' + (n+1), Id: String(60+n), PrimaryImageTag: 'tag'}))
				]});
		}
		if (['/Shows/NextUp','/Users/fake/Items','/Users/fake/Items/Resume'].includes(path)) {
			if (url.searchParams.has('tags')) {
				state.tags = url.searchParams.get('tags');
				return reply({Items: [film(24)], TotalRecordCount: 1});
			}
			if (url.searchParams.get('parentId') === 'shows') return reply({Items: [{...film(500), Type: 'Series'}], TotalRecordCount: 1});
			const offset = Number(url.searchParams.get('startIndex'));
			const limit = Number(url.searchParams.get('limit'));
			const term = url.searchParams.get('searchTerm');
			if (term === 'the') {
				const items = Array.from({length: 12}, (_, i) => ({
					...episode(700 + i), ImageTags: {}, BackdropImageTags: [], SeriesPrimaryImageTag: 'series'
				}));
				return reply({Items: items, TotalRecordCount: items.length});
			}
			state.filter = url.searchParams.get('filters');
			state.types = url.searchParams.get('includeItemTypes');
			if (term && state.delay) await new Promise(resolve => setTimeout(resolve, state.delay));
			const total = term === 'nothing' ? 0 : state.sustained ? 360 : 120;
			return reply({Items: Array.from({length: Math.min(total - offset, limit)}, (_, i) => film(offset + i)), TotalRecordCount: total});
		}
		state.bad++;
		throw Error('Unknown request');
	};
}
