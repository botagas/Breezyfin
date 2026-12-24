import {act, renderHook, waitFor} from '@testing-library/react';
import jellyfinService from '../../../services/jellyfinService';
import {createHomeLaunchInbox} from '../../utils/homeLaunch';
import {useHomePlaybackLaunch} from '../useHomePlaybackLaunch';

jest.mock('../../../services/jellyfinService', () => ({__esModule: true, default: {
	approveHomeCode: jest.requireActual('../../../services/jellyfin/quickConnectApi').approveHomeCode,
	getPublicServerInfo: jest.fn(), getHomeLinkUser: jest.fn(), getItem: jest.fn()
}}));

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
	jellyfinService.prepareProfileAccounts = jest.fn().mockResolvedValue({accounts: []});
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
