import test from 'node:test';
import assert from 'node:assert/strict';
import {createSession, normalizeServer} from './session.mjs';

function fixture(name = 'TestUser') {
	const calls = [];
	const request = async (url, options) => {
		calls.push({url, options});
		if (url.pathname.endsWith('/Initiate')) return Response.json({Code: '999999', Secret: 'temporary'});
		if (url.pathname.endsWith('/Connect')) return Response.json({Authenticated: true});
		if (url.pathname.endsWith('/AuthenticateWithQuickConnect')) {
			return Response.json({User: {Id: 'test', Name: name}, AccessToken: 'example'});
		}
		return Response.json({Items: []});
	};
	return {calls, request, wait: async () => {}, deviceId: 'lab'};
}

test('server must be an HTTP origin or base path, not an embedded credential or query', () => {
	assert.equal(normalizeServer('https://host.invalid/base///'), 'https://host.invalid/base');
	for (const url of ['file:///tmp/item', 'https://host.invalid?x', 'https://user@host.invalid', 'https://host.invalid/#session']) {
		assert.throws(() => normalizeServer(url));
	}
});

test('Quick Connect is single use and limits token-bearing requests to the configured path', async () => {
	const config = fixture();
	const session = createSession('https://host.invalid/base/', config);
	await session.authenticate(code => assert.equal(code, '999999'));
	assert.equal(session.userId, 'test');
	await assert.rejects(session.authenticate(assert.fail));
	await session.json('/Users/test/Views');
	await session.blob('/Items/1/Images/Primary');
	for (const path of ['//bad.invalid', '/..//bad', 'https://host.invalid/', '/%2E%2E/escape']) {
		await assert.rejects(session.json(path));
	}
	assert.equal(config.calls.length, 5);
	for (const {url, options} of config.calls) {
		assert.equal(url.origin, 'https://host.invalid');
		assert.ok(url.pathname.startsWith('/base/'));
		assert.equal(url.href.includes('example'), false);
		assert.equal(options.redirect, 'error');
		assert.equal(options.credentials, 'omit');
	}
	assert.equal(config.calls[3].options.headers.Authorization, 'MediaBrowser Token="example"');
	assert.throws(() => session.mediaUrl('/Items/1'));
	await session.close();
	await session.close();
	assert.equal(config.calls.length, 6);
	assert.equal(config.calls[5].url.pathname, '/base/Sessions/Logout');
	await assert.rejects(session.json('/Users/test/Views'));
	assert.throws(() => session.mediaUrl('/Videos/1/stream'));
});

test('a different account is logged out before catalog access', async () => {
	const config = fixture('Other');
	const session = createSession('https://host.invalid', config);
	await assert.rejects(session.authenticate(() => {}), /Only TestUser/);
	assert.equal(session.userId, undefined);
	assert.equal(config.calls.at(-1).url.pathname, '/Sessions/Logout');
	await assert.rejects(session.json('/Users/other/Views'));
});

test('cancel during polling cannot initiate an authentication exchange', async () => {
	const config = fixture();
	const session = createSession('https://host.invalid', config);
	await assert.rejects(session.authenticate(() => session.close()), {name: 'AbortError'});
	assert.equal(config.calls.length, 1);
});

test('a late successful exchange is revoked after cancellation', async () => {
	const config = fixture();
	const session = createSession('https://host.invalid', {
		...config, async request(url, options) {
			if (url.pathname.endsWith('AuthenticateWithQuickConnect')) await session.close();
			return config.request(url, options);
		}
	});
	await assert.rejects(session.authenticate(() => {}), {name: 'AbortError'});
	assert.equal(session.userId, undefined);
	assert.equal(config.calls.at(-1).url.pathname, '/Sessions/Logout');
});
