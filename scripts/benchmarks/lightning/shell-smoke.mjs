import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve as fromCwd} from 'node:path';
import {pathToFileURL} from 'node:url';
import {movieOrder} from './comparison.mjs';

// Pass a separately installed playwright-core entry, a Chrome binary and the built app.
const args = process.argv.slice(2);
const [mod, executablePath, app, output] = args.filter(arg => !arg.startsWith('--'));
const comparison = args.find(arg => arg.startsWith('--compare='))?.slice('--compare='.length);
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
	await page.goto(pathToFileURL(fromCwd(app)).href);
	const state = () => page.evaluate(() => window.lightningLab.state());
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
	await page.evaluate(() => window.lightningLab.connect('https://test.invalid'));
	await ready('home');
	assert.equal(await page.evaluate(() => window.lightningLab.setRetention(84)), true);
	assert.equal((await state()).art.maxEntries, 84);
	assert.equal(await page.evaluate(() => window.lightningLab.setPreload(true)), true);
	if (comparison) await comparePreload(page);
	await snap('home');
	await click(1712, 65);
	assert.equal((await state()).popup, 'libraries');
	await key('Escape');
	assert.equal((await state()).popup, '');
	await key('Enter');
	await key('Enter');
	await ready('movies');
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
	assert.equal(before.pages.pages, 2);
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
	assert.equal((await state()).index, before.index);
	assert.equal((await state()).scroll, before.scroll);
	await click(548, 69);
	await ready('home');
	assert.equal(await page.evaluate(() => window.lightningLab.setRetention(36)), true);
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
	assert.equal((await state()).preload, false);
	await page.evaluate(() => { window.labTest.pattern = 'stripes'; window.lightningLab.connect('https://test.invalid'); });
	await ready('home');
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
	for (let x = 0; x < 960; x += 15) {
		ctx.fillStyle = x % 30 ? '#fefefe' : '#203251';
		ctx.fillRect(x, 0, 15, 540);
	}
	const stripes = blob();
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(0, 0, 960, 540);
	const patterns = {stripes, white: blob()};
	const names = ['After Sundown', 'The Inland Sea', 'Trail of Light', 'Northern Skies', 'Coastline', 'Distant Signals'];
	const film = i => ({Id: String(i), Name: names[i % names.length], Type: 'Movie', ProductionYear: 2026,
		BackdropImageTags: ['tag'], ImageTags: {Primary: 'tag'}, UserData: {PlayedPercentage: 30}});
	window.labTest = {bad: 0, logout: 0, delay: 0, pattern: '', logo: false};
	const state = window.labTest;
	window.fetch = async (url, opts) => {
		const path = url.pathname;
		const reply = value => new Response(JSON.stringify(value), {headers: {'Content-Type': 'application/json'}});
		if (url.origin !== 'https://test.invalid') throw Error('Unexpected origin');
		if (path === '/QuickConnect/Initiate') return reply({Code: 'TEST', Secret: 'mock'});
		if (path === '/QuickConnect/Connect') return reply({Authenticated: true});
		if (path === '/Users/AuthenticateWithQuickConnect') return reply({User: {Name: 'TestUser', Id: 'fake'}, AccessToken: 'synthetic'});
		if (path === '/Sessions/Logout') { state.logout++; return reply({}); }
		if (opts.method !== 'GET') throw Error('Unexpected write');
		if (path.includes('/Images/')) {
			const i = Number(path.split('/')[2]) || 0;
			return new Response(await (patterns[state.pattern] || art[i % art.length]));
		}
		if (path === '/Users/fake/Views') return reply({Items: [{Name: 'Movies', CollectionType: 'movies', Id: 'films'}]});
		if (path.startsWith('/Users/fake/Items/') && path !== '/Users/fake/Items/Resume') {
			if (url.searchParams.get('fields') !== 'Overview,Genres,People,Studios,MediaStreams') {
				throw Error('Unexpected detail fields');
			}
			const i = Number(path.split('/').pop());
			if (state.delay) await new Promise(resolve => setTimeout(resolve, state.delay));
			return reply({...film(i), ImageTags: state.logo ? {Logo: 'logo'} : {}, Genres: ['Adventure', 'Drama'],
				RunTimeTicks: 64200000000, CommunityRating: 8.3, OfficialRating: 'PG',
				Overview: 'When an old signal returns, a small expedition follows the last of the winter light to a village at the edge of the sea.',
				MediaStreams: [{Type: 'Audio'}, {Type: 'Subtitle'}], People: [
					{Name: 'River Ellis', Type: 'Director'},
					...Array.from({length: 8}, (_, n) => ({Type: 'Actor', Name: 'Actor ' + (n+1), Id: String(60+n), PrimaryImageTag: 'tag'}))
				]});
		}
		if (['/Shows/NextUp','/Users/fake/Items','/Users/fake/Items/Resume'].includes(path)) {
			const offset = Number(url.searchParams.get('startIndex'));
			const limit = Number(url.searchParams.get('limit'));
			return reply({Items: Array.from({length: Math.min(60 - offset, limit)}, (_, i) => film(offset + i)), TotalRecordCount: 60});
		}
		state.bad++;
		throw Error('Unknown request');
	};
}
