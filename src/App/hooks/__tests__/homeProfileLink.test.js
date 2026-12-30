import {Buffer} from 'buffer';
import {webcrypto} from 'crypto';
import {TextEncoder as Encoder} from 'util';
import {setPairedHome} from '../../../services/homeSwitchPolicy';
import {hasHomeAuthorization, revokeAllHomeAuthorizations} from '../../../services/homeAuthorizationStore';
import serverManager from '../../../services/serverManager';
import {act, renderHook, waitFor} from '@testing-library/react';
import jellyfinService from '../../../services/jellyfinService';
import {createHomeLaunchInbox} from '../../utils/homeLaunch';
import {useHomePlaybackLaunch} from '../useHomePlaybackLaunch';

jest.mock('@jellyfin/sdk/lib/utils/api/playstate-api', () => ({getPlaystateApi: jest.fn()}));
jest.mock('@jellyfin/sdk', () => ({Jellyfin: jest.fn().mockImplementation(() => ({}))}));

const serverId = 'a'.repeat(32);
const userId = 'b'.repeat(32);
const requestId = 'c'.repeat(32);
const payload = (overrides = {}) => ({breezyfinProfileLink: {
	version: 1, action: 'authorizeProfile', serverId, requestId, expiresAt: Date.now() + 120000,
	code: '123456', ...overrides
}});
const originalFetch = global.fetch;
let inbox, launch, options;

beforeEach(() => {
	jest.clearAllMocks();
	for (const method of ['getPublicServerInfo', 'getHomeLinkUser', 'getItem']) jest.spyOn(jellyfinService, method);
	Object.defineProperty(document, 'hidden', {configurable: true, value: false});
	Object.assign(jellyfinService, {serverUrl: 'https://local.test', accessToken: 'test-local', userId, sessionGeneration: 1});
	jellyfinService.getPublicServerInfo.mockResolvedValue({Id: serverId});
	jellyfinService.getHomeLinkUser.mockResolvedValue({Id: userId, Name: 'Alex'});
	global.fetch = jest.fn().mockResolvedValue({ok: true, json: async () => true});
	launch = jest.fn();
	window.PalmServiceBridge = class {
		call(uri, body) {
			launch(uri, JSON.parse(body));
			this.onservicecallback('{"returnValue":true}');
		}
	};
	inbox = createHomeLaunchInbox();
	options = {inbox, authenticated: true, currentView: 'home', onPlay: jest.fn()};
});
afterEach(() => {
	jest.restoreAllMocks();
	global.fetch = originalFetch;
	delete window.PalmServiceBridge;
});

it('approves only after comparison and returns identity to the fixed launcher', async () => {
	inbox.receive(payload({serverUrl: 'https://untrusted.test'}));
	const view = renderHook(() => useHomePlaybackLaunch(options));
	await waitFor(() => expect(view.result.current.notice?.approve).toBeDefined());
	expect(view.result.current.notice.message).toMatch(/Alex.*123456/);
	expect(global.fetch).not.toHaveBeenCalled();
	const approve = view.result.current.notice.approve;
	await act(async () => { await Promise.all([approve(), approve()]); });
	expect(global.fetch).toHaveBeenCalledTimes(1);
	expect(global.fetch).toHaveBeenCalledWith('https://local.test/QuickConnect/Authorize?code=123456',
		expect.objectContaining({method: 'POST', redirect: 'error'}));
	expect(launch.mock.calls[0][1]).toEqual({id: 'tld.my.minimalhome', params: {
		breezyfinProfileLink: {version: 1, action: 'profileAuthorized', requestId, serverId, userId}
	}});
	expect(options.onPlay).not.toHaveBeenCalled();
	expect(jellyfinService.getItem).not.toHaveBeenCalled();
	inbox.receive(payload());
	expect(inbox.getSnapshot().request).toBeNull();
});

it.each([{code: 'x'}, {expiresAt: 0}, {version: 2}, {action: 'play'}, {requestId: 'x'}])('rejects invalid handoffs %j', (invalid) => {
	inbox.receive(payload(invalid));
	expect(inbox.getSnapshot().error).toBeTruthy();
});

it('rejects mismatched servers and returns cancellation without authorizing', async () => {
	inbox.receive(payload({serverId: 'e'.repeat(32)}));
	const view = renderHook(() => useHomePlaybackLaunch(options));
	await waitFor(() => expect(view.result.current.notice?.message).toMatch(/same Jellyfin/));
	await act(async () => { view.result.current.cancel(); });
	expect(launch.mock.calls[0][1].params.breezyfinProfileLink.action).toBe('cancelProfileLink');
	expect(global.fetch).not.toHaveBeenCalled();
});

it('invalidates pending approval on account change', async () => {
	inbox.receive(payload());
	const view = renderHook(() => useHomePlaybackLaunch(options));
	await waitFor(() => expect(view.result.current.notice?.approve).toBeDefined());
	const approve = view.result.current.notice.approve;
	jellyfinService.sessionGeneration++;
	view.rerender();
	await act(async () => { await approve(); });
	expect(inbox.getSnapshot().request).toBeNull();
	expect(global.fetch).not.toHaveBeenCalled();
});

it.each([{authenticated: false}, {currentView: 'player'}])('does not offer approval while unavailable %j', (state) => {
	inbox.receive(payload());
	const view = renderHook(() => useHomePlaybackLaunch({...options, ...state}));
	expect(view.result.current.notice.message).toMatch(/Stop playback/);
	expect(jellyfinService.getHomeLinkUser).not.toHaveBeenCalled();
	expect(global.fetch).not.toHaveBeenCalled();
});

it('drops an in-flight approval when hidden', async () => {
	let resolve;
	global.fetch.mockImplementation(() => new Promise((done) => { resolve = done; }));
	inbox.receive(payload());
	const view = renderHook(() => useHomePlaybackLaunch(options));
	await waitFor(() => expect(view.result.current.notice?.approve).toBeDefined());
	let pending;
	act(() => { pending = view.result.current.notice.approve(); });
	await act(async () => {
		Object.defineProperty(document, 'hidden', {configurable: true, value: true});
		document.dispatchEvent(new Event('visibilitychange'));
		resolve({ok: true, json: async () => true});
		await pending;
	});
	expect(launch).not.toHaveBeenCalled();
	expect(inbox.getSnapshot().request).toBeNull();
});

it('routes v2 Back through the open panel, then dismisses to Home without recursion', async () => {
	jest.spyOn(jellyfinService, 'prepareProfileAccounts').mockResolvedValue({accounts: []});
	inbox.receive(payload({version: 2, action: 'authorizeProfiles', slots: [{slotId: '1', code: '123456'}]}));
	const view = renderHook(() => useHomePlaybackLaunch(options));
	await waitFor(() => expect(view.result.current.notice?.batch).toBeDefined());
	const batch = view.result.current.notice.batch;
	const back = jest.fn();
	batch.registerBackHandler(back);
	act(() => { view.result.current.cancel(); });
	expect(back).toHaveBeenCalledTimes(1);
	expect(launch).not.toHaveBeenCalled();
	await act(async () => { batch.dismiss(); });
	expect(launch.mock.calls[0][1].params.breezyfinProfileLink).toMatchObject({version: 2, action: 'cancelProfileLink'});
});

describe('integrated linking', () => {
	const original = window.crypto.subtle;
	const encoder = global.TextEncoder;
	const second = 'd'.repeat(32);
	const slots = [{slotId: '1', code: '123456'}, {slotId: '2', code: '234567'}];
	afterEach(() => {
		Object.defineProperty(window.crypto, 'subtle', {value: original});
		global.TextEncoder = encoder;
		localStorage.clear();
	});
	it.each([
		'success', 'partial', 'unchecked', 'revoked', 'changed', 'altered', 'expired', 'subset', 'mismatch', 'paired', 'evicted'
	])('applies only signed saved approvals, %s', async (mode) => {
		Object.defineProperty(window.crypto, 'subtle', {configurable: true, value: webcrypto.subtle});
		global.TextEncoder = Encoder;
		const keys = await webcrypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign', 'verify']);
		const publicKey = Buffer.from(await webcrypto.subtle.exportKey('raw', keys.publicKey)).toString('hex');
		if (mode === 'paired') setPairedHome(publicKey);
		if (mode === 'mismatch') setPairedHome('04' + '1'.repeat(128));
		const serverUrl = jellyfinService.serverUrl;
		const active = serverManager.addServer({serverUrl, userId, username: 'Alex', accessToken: 'test-local'});
		serverManager.addServer({serverUrl, userId: second, username: 'Sam', accessToken: 'test-second'});
		serverManager.setActiveServer(active.serverId, userId);
		window.PalmServiceBridge = class {
			call(uri, body) {
				if (!uri.endsWith('homePairingKey')) launch(uri, JSON.parse(body));
				this.onservicecallback(JSON.stringify({returnValue: true, publicKey}));
			}
		};
		let finalizing = false;
		global.fetch = jest.fn(async (url, opts) => {
			const other = opts.headers.Authorization.includes('test-second');
			if (finalizing && other && mode === 'partial') return {status: 401};
			return {ok: true, json: async () => url.endsWith('/Users/Me') ?
				{Id: other ? second : userId, Name: other ? 'Sam' : 'Alex'} : true};
		});
		const expiresAt = Date.now() + 120000;
		inbox.receive(payload({version: 3, action: 'authorizeProfiles', slots, expiresAt}));
		const view = renderHook(() => useHomePlaybackLaunch(options));
		await waitFor(() => expect(view.result.current.notice?.batch).toBeDefined());
		const batch = view.result.current.notice.batch;
		expect(Boolean(batch.pairing)).toBe(mode !== 'mismatch');
		await act(async () => { await batch.submit([userId, second], jest.fn(), mode !== 'unchecked'); });
		const results = launch.mock.calls[0][1].params.breezyfinProfileLink.results;
		expect(results.map((r) => r.switching)).toEqual(Array(2).fill(['unchecked', 'mismatch'].includes(mode) ? 'ask' : 'pending'));
		const grants = () => serverManager.listServers().filter((entry) => hasHomeAuthorization(entry, serverId)).map((e) => e.userId);
		expect(grants()).toEqual([]);
		finalizing = true;
		if (mode === 'changed') jellyfinService.sessionGeneration++;
		if (mode === 'revoked') revokeAllHomeAuthorizations();
		const id = 'e'.repeat(32);
		const pairs = mode === 'subset' ? [['2', second]] : [['1', userId], ['2', second]];
		const data = JSON.stringify([3, 'profilesSaved', id, requestId, serverId, expiresAt, pairs]);
		const signature = Buffer.from(await webcrypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, keys.privateKey, Buffer.from(data))).toString('hex');
		const receipt = {version: 3, action: 'profilesSaved', requestId: id, linkId: requestId, serverId,
			expiresAt: mode === 'expired' ? Date.now() - 1 : expiresAt,
			slots: mode === 'altered' ? ['1'] : pairs.map(([slot]) => slot), signature};
		const visibility = (hidden) => act(() => {
			Object.defineProperty(document, 'hidden', {configurable: true, value: hidden});
			document.dispatchEvent(new Event('visibilitychange'));
		});
		visibility(true);
		if (mode === 'evicted') {
			view.unmount();
			inbox = createHomeLaunchInbox();
			renderHook(() => useHomePlaybackLaunch({...options, inbox}));
		}
		act(() => inbox.receive({breezyfinProfileLink: receipt}));
		expect(launch).toHaveBeenCalledTimes(1);
		visibility(false);
		await waitFor(() => expect(launch).toHaveBeenCalledTimes(mode === 'expired' ? 1 : 2));
		const expected = ['success', 'paired'].includes(mode) ? [userId, second] :
			mode === 'partial' ? [userId] : mode === 'subset' ? [second] : [];
		expect(grants().sort()).toEqual(expected.sort());
		const reply = launch.mock.calls[1]?.[1].params.breezyfinProfileLink;
		expect(reply).toEqual(mode === 'expired' ? undefined : {
			version: 3, action: 'switchingResults', requestId: id, serverId,
			slots: pairs.filter(([, user]) => expected.includes(user)).map(([slot]) => slot)
		});
		expect(serverManager.getActiveServer().activeUser.userId).toBe(userId);
		expect(options.onPlay).not.toHaveBeenCalled();
		expect(jellyfinService.getItem).not.toHaveBeenCalled();
		act(() => inbox.receive({breezyfinProfileLink: receipt}));
		expect(launch.mock.calls.length).toBe(mode === 'expired' ? 1 : 2);
	});
});
