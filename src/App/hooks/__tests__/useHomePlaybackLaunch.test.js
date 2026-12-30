import {Buffer} from 'buffer';
import {webcrypto} from 'crypto';
import {TextEncoder as Encoder} from 'util';
import {setPairedHome} from '../../../services/homeSwitchPolicy';
import {saveVerifiedGrant, revokeAllHomeAuthorizations} from '../../../services/homeAuthorizationStore';
import serverManager from '../../../services/serverManager';
import {act, renderHook, waitFor} from '@testing-library/react';
import jellyfinService from '../../../services/jellyfinService';
import {createHomeLaunchInbox} from '../../utils/homeLaunch';
import {useHomePlaybackLaunch} from '../useHomePlaybackLaunch';

const originalBridge = window.PalmServiceBridge;
const calls = jest.fn();
beforeEach(() => {
	window.PalmServiceBridge = class {
		call(uri, body) {
			const {requestId} = JSON.parse(body);
			calls(uri, body);
			this.onservicecallback(JSON.stringify({returnValue: true, consumed: true, requestId}));
		}
	};
});
afterEach(() => { window.PalmServiceBridge = originalBridge; });

jest.mock('../../../services/jellyfinService', () => ({__esModule: true, default: {
	getPublicServerInfo: jest.fn(), getItem: jest.fn(), getSyncPlayState: jest.fn(),
	resolvePlaybackAccount: jest.requireActual('../../../services/jellyfin/homePlaybackAccount').resolvePlaybackAccount,
	getWatchPartyState: jest.fn(), setActiveServer: jest.fn()
}}));
const itemId = 'a'.repeat(32), serverId = 'b'.repeat(32), userId = 'c'.repeat(32);
const request = (id = 'first', requestedItemId = itemId) => ({breezyfinHome: {
	version: 2, action: 'play', profilePolicy: 'ask', requestId: id, itemId: requestedItemId, serverId, userId, serverUrl: 'https://jellyfin.example.test'
}});
const item = {Id: itemId, Type: 'Episode', UserData: {PlaybackPositionTicks: 123000000}};
const deferred = () => { let resolve, reject; const promise = new Promise((r, j) => { resolve = r; reject = j; }); return {promise, resolve, reject}; };

describe('Home playback admission', () => {
	let inbox, options;
	beforeEach(() => {
		jest.clearAllMocks();
		jellyfinService.getWatchPartyState.mockReturnValue({room: null});
		Object.assign(jellyfinService, {sessionGeneration: 1, serverUrl: 'https://jellyfin.example.test', userId, accessToken: 'local-test-token'});
		jellyfinService.getPublicServerInfo.mockResolvedValue({Id: serverId});
		jellyfinService.getItem.mockResolvedValue(item);
		Object.defineProperty(document, 'hidden', {configurable: true, value: false});
		inbox = createHomeLaunchInbox();
		options = {inbox, authenticated: true, restoring: false, currentView: 'home', selectedItem: null,
			onPrepare: jest.fn(), onPlay: jest.fn().mockResolvedValue(), onChooseAccount: jest.fn(), onRevealPlayer: jest.fn()};
	});
	it.each([true, false])('rejects unverified requests before account lookup or sign-in (authenticated %s)', async (authenticated) => {
		delete window.PalmServiceBridge;
		inbox.receive(request());
		const view = renderHook(() => useHomePlaybackLaunch({...options, authenticated}));
		await waitFor(() => expect(view.result.current.notice?.message).toMatch(/Could not verify/));
		expect(inbox.getSnapshot().request).toBeNull();
		expect(jellyfinService.getPublicServerInfo).not.toHaveBeenCalled();
		expect(options.onChooseAccount).not.toHaveBeenCalled();
	});
	it.each(['cancel', 'newer', 'hidden'])('ignores a late intent response after %s', async (reason) => {
		const pending = [];
		window.PalmServiceBridge = class {
			call(uri, body) {
				pending.push(() => this.onservicecallback(JSON.stringify({returnValue: true, consumed: true, requestId: JSON.parse(body).requestId})));
			}
		};
		inbox.receive(request());
		const view = renderHook(() => useHomePlaybackLaunch(options));
		act(() => {
			if (reason === 'cancel') view.result.current.cancel();
			if (reason === 'newer') inbox.receive(request('newer'));
			if (reason === 'hidden') Object.defineProperty(document, 'hidden', {configurable: true, value: true});
		});
		await act(async () => pending[0]());
		expect(jellyfinService.getPublicServerInfo).not.toHaveBeenCalled();
		if (pending[1]) await act(async () => pending[1]());
		expect(options.onPrepare).toHaveBeenCalledTimes(reason === 'newer' ? 1 : 0);
	});
	it('waits for restore, stages Details and uses normal playback with fresh progress and no track overrides', async () => {
		inbox.receive(request());
		const view = renderHook((props) => useHomePlaybackLaunch(props), {initialProps: {...options, restoring: true}});
		expect(jellyfinService.getItem).not.toHaveBeenCalled();
		view.rerender(options);
		await waitFor(() => expect(options.onPrepare).toHaveBeenCalledWith(item));
		expect(options.onPlay).not.toHaveBeenCalled();
		view.rerender({...options, currentView: 'details', selectedItem: item});
		await waitFor(() => expect(options.onPlay).toHaveBeenCalledWith(item, null, expect.objectContaining({isCurrent: expect.any(Function)})));
		await waitFor(() => expect(inbox.getSnapshot().request).toBeNull());
	});
	it('asks for the matching account and continues after explicit account selection', async () => {
		jellyfinService.userId = 'd'.repeat(32);
		inbox.receive(request());
		const view = renderHook((props) => useHomePlaybackLaunch(props), {initialProps: options});
		await waitFor(() => expect(view.result.current.notice?.account).toBe(true));
		expect(view.result.current.notice.label).toBe('Sign in');
		expect(view.result.current.notice.message).toMatch(/watch history/);
		expect(jellyfinService.getItem).not.toHaveBeenCalled();
		act(() => view.result.current.chooseAccount({hideOnly: true}));
		act(() => view.result.current.chooseAccount());
		expect(options.onChooseAccount).toHaveBeenCalledTimes(1);
		view.rerender({...options, authenticated: false, currentView: 'login'});
		expect(view.result.current.notice).toBeNull();
		jellyfinService.userId = userId; jellyfinService.sessionGeneration += 1;
		view.rerender(options);
		await waitFor(() => expect(options.onPrepare).toHaveBeenCalledWith(item));
	});
	it('rejects another Jellyfin server even when the URL or user matches', async () => {
		jellyfinService.getPublicServerInfo.mockResolvedValue({Id: 'e'.repeat(32)});
		inbox.receive(request());
		const view = renderHook(() => useHomePlaybackLaunch(options));
		await waitFor(() => expect(view.result.current.notice?.account).toBe(true));
		expect(view.result.current.notice.title).toBe('Switch servers to play?');
		expect(jellyfinService.getItem).not.toHaveBeenCalled();
	});
	it('waits for the progress popup to finish hiding before transferring focus to Player', async () => {
		const pending = deferred(); jellyfinService.getItem.mockReturnValue(pending.promise);
		inbox.receive(request());
		const view = renderHook((props) => useHomePlaybackLaunch(props), {initialProps: options});
		await waitFor(() => expect(jellyfinService.getItem).toHaveBeenCalled());
		act(() => view.result.current.noticeShown());
		await act(async () => { pending.resolve(item); await pending.promise; });
		view.rerender({...options, currentView: 'details', selectedItem: item});
		expect(options.onPlay).not.toHaveBeenCalled();
		act(() => view.result.current.noticeHidden());
		await waitFor(() => expect(options.onPlay).toHaveBeenCalledTimes(1));
	});
	it.each(['cancel', 'hide', 'session', 'unmount'])('discards a late item after %s', async (reason) => {
		const pending = deferred(); jellyfinService.getItem.mockReturnValue(pending.promise);
		inbox.receive(request());
		const view = renderHook(() => useHomePlaybackLaunch(options));
		await waitFor(() => expect(jellyfinService.getItem).toHaveBeenCalled());
		act(() => {
			if (reason === 'cancel') view.result.current.cancel();
			if (reason === 'hide') { Object.defineProperty(document, 'hidden', {configurable: true, value: true}); document.dispatchEvent(new Event('visibilitychange')); }
			if (reason === 'session') jellyfinService.sessionGeneration += 1;
			if (reason === 'unmount') view.unmount();
		});
		await act(async () => { pending.resolve(item); await pending.promise; });
		expect(options.onPrepare).not.toHaveBeenCalled();
		expect(options.onPlay).not.toHaveBeenCalled();
	});
	it.each(['server', 'item'])('clears a pending %s lookup when it observes hidden state before the visibility event', async (stage) => {
		const pending = deferred();
		if (stage === 'server') jellyfinService.getPublicServerInfo.mockReturnValue(pending.promise);
		else jellyfinService.getItem.mockReturnValue(pending.promise);
		inbox.receive(request());
		const view = renderHook(() => useHomePlaybackLaunch(options));
		await waitFor(() => expect(stage === 'server' ? jellyfinService.getPublicServerInfo : jellyfinService.getItem).toHaveBeenCalled());
		expect(view.result.current.notice?.loading).toBe(true);
		Object.defineProperty(document, 'hidden', {configurable: true, value: true});
		await act(async () => { pending.resolve(stage === 'server' ? {Id: serverId} : item); await pending.promise; });
		expect(view.result.current.notice).toBeNull();
		expect(inbox.getSnapshot().request).toBeNull();
		act(() => {
			Object.defineProperty(document, 'hidden', {configurable: true, value: false});
			document.dispatchEvent(new Event('visibilitychange'));
		});
		expect(view.result.current.notice).toBeNull();
		expect(options.onPrepare).not.toHaveBeenCalled();
	});
	it('waits for foreground when a relaunch arrives while already hidden', async () => {
		Object.defineProperty(document, 'hidden', {configurable: true, value: true});
		const view = renderHook(() => useHomePlaybackLaunch(options));
		act(() => inbox.receive(request()));
		expect(view.result.current.notice).toBeNull();
		expect(jellyfinService.getPublicServerInfo).not.toHaveBeenCalled();
		act(() => {
			Object.defineProperty(document, 'hidden', {configurable: true, value: false});
			document.dispatchEvent(new Event('visibilitychange'));
		});
		await waitFor(() => expect(options.onPrepare).toHaveBeenCalledWith(item));
	});
	it('does not let an old hidden completion cancel a newer queued relaunch', async () => {
		const pending = deferred(); jellyfinService.getItem.mockReturnValueOnce(pending.promise);
		inbox.receive(request()); renderHook(() => useHomePlaybackLaunch(options));
		await waitFor(() => expect(jellyfinService.getItem).toHaveBeenCalledTimes(1));
		Object.defineProperty(document, 'hidden', {configurable: true, value: true});
		act(() => inbox.receive(request('newer')));
		await act(async () => { pending.resolve(item); await pending.promise; });
		expect(inbox.getSnapshot().request?.requestId).toBe('newer');
		act(() => {
			Object.defineProperty(document, 'hidden', {configurable: true, value: false});
			document.dispatchEvent(new Event('visibilitychange'));
		});
		await waitFor(() => expect(options.onPrepare).toHaveBeenCalledWith(item));
	});
	it('clears ownership when playback admission finishes hidden before a visibility event', async () => {
		const pending = deferred(); options.onPlay.mockReturnValue(pending.promise);
		inbox.receive(request());
		const view = renderHook((props) => useHomePlaybackLaunch(props), {initialProps: options});
		await waitFor(() => expect(options.onPrepare).toHaveBeenCalledWith(item));
		view.rerender({...options, currentView: 'details', selectedItem: item});
		await waitFor(() => expect(options.onPlay).toHaveBeenCalled());
		Object.defineProperty(document, 'hidden', {configurable: true, value: true});
		await act(async () => { pending.resolve(); await pending.promise; });
		expect(inbox.getSnapshot().request).toBeNull();
		expect(view.result.current.notice).toBeNull();
	});
	it('keeps the newest request when lookups complete out of order', async () => {
		const old = deferred(); jellyfinService.getItem.mockReturnValueOnce(old.promise);
		inbox.receive(request()); renderHook(() => useHomePlaybackLaunch(options));
		await waitFor(() => expect(jellyfinService.getItem).toHaveBeenCalledTimes(1));
		const newer = {...item, Id: 'f'.repeat(32)}; jellyfinService.getItem.mockResolvedValue(newer);
		act(() => inbox.receive(request('second', newer.Id)));
		await waitFor(() => expect(options.onPrepare).toHaveBeenCalledWith(newer));
		await act(async () => { old.resolve(item); await old.promise; });
		expect(options.onPrepare).toHaveBeenCalledTimes(1);
	});
	it('reveals matching playback without restarting and gives crash recovery precedence', async () => {
		inbox.receive(request());
		const view = renderHook((props) => useHomePlaybackLaunch(props), {initialProps: {...options, currentView: 'player', selectedItem: item}});
		await waitFor(() => expect(options.onRevealPlayer).toHaveBeenCalledTimes(1));
		expect(jellyfinService.getItem).not.toHaveBeenCalled();
		act(() => inbox.receive(request('second')));
		view.rerender({...options, crashRecoveryPending: true});
		await waitFor(() => expect(inbox.getSnapshot().request).toBeNull());
		expect(options.onPlay).not.toHaveBeenCalled();
	});
	it.each([null, {...item, Type: 'Series'}, {...item, Id: 'f'.repeat(32)}])('explains why an invalid Home item cannot open: %j', async (invalidItem) => {
		jellyfinService.getItem.mockResolvedValue(invalidItem); inbox.receive(request());
		const view = renderHook(() => useHomePlaybackLaunch(options));
		await waitFor(() => expect(view.result.current.notice).toEqual({
			message: 'This Home item is unavailable to the selected account. Refresh Home and try again.'
		}));
		expect(options.onPrepare).not.toHaveBeenCalled();
		expect(options.onPlay).not.toHaveBeenCalled();
	});
	it.each([null, {}])('explains when server identity is unavailable: %j', async (server) => {
		jellyfinService.getPublicServerInfo.mockResolvedValue(server); inbox.receive(request());
		const view = renderHook(() => useHomePlaybackLaunch(options));
		await waitFor(() => expect(view.result.current.notice).toEqual({
			message: 'The server could not be verified. Check the connection and try the Home card again.'
		}));
		expect(jellyfinService.getItem).not.toHaveBeenCalled();
		expect(options.onPrepare).not.toHaveBeenCalled();
	});
	it.each(['server', 'item'])('keeps unexpected %s failures behind the generic notice', async (stage) => {
		const lookup = stage === 'server' ? jellyfinService.getPublicServerInfo : jellyfinService.getItem;
		lookup.mockRejectedValue(new Error('Unexpected upstream response')); inbox.receive(request());
		const view = renderHook(() => useHomePlaybackLaunch(options));
		await waitFor(() => expect(view.result.current.notice).toEqual({
			message: 'The Home item could not be opened. Check access and the server connection, then try again.'
		}));
		expect(options.onPrepare).not.toHaveBeenCalled();
		expect(options.onPlay).not.toHaveBeenCalled();
	});
	it.each(['cancel', 'newer'])('ignores a late lookup rejection after %s', async (reason) => {
		const old = deferred(); jellyfinService.getItem.mockReturnValueOnce(old.promise);
		inbox.receive(request());
		const view = renderHook(() => useHomePlaybackLaunch(options));
		await waitFor(() => expect(jellyfinService.getItem).toHaveBeenCalledTimes(1));
		if (reason === 'cancel') act(() => view.result.current.cancel());
		else act(() => inbox.receive(request('newer')));
		await waitFor(() => expect(options.onPrepare).toHaveBeenCalledTimes(reason === 'newer' ? 1 : 0));
		await act(async () => { old.reject(new Error('Late upstream failure')); await old.promise.catch(() => undefined); });
		expect(view.result.current.notice).toBeNull();
		expect(inbox.getSnapshot().request?.requestId || null).toBe(reason === 'cancel' ? null : 'newer');
		expect(options.onPlay).not.toHaveBeenCalled();
	});
	describe('confirmed switch', () => {
		const originalFetch = global.fetch;
		const fromId = 'd'.repeat(32);
		let from, target;
		const response = () => ({ok: true, json: async () => ({Id: userId, Name: 'Alex', PrimaryImageTag: 'target'})});
		beforeEach(() => {
			const serverUrl = jellyfinService.serverUrl;
			from = serverManager.addServer({serverUrl, userId: fromId, username: 'Sam', accessToken: 'local-test-token'});
			target = serverManager.addServer({serverUrl, userId, username: 'Alex', accessToken: 'target-token'});
			serverManager.setActiveServer(from.serverId, fromId);
			jellyfinService.userId = fromId;
			jellyfinService.setActiveServer.mockImplementation((key, id) => {
				const active = serverManager.setActiveServer(key, id);
				Object.assign(jellyfinService, {userId: id, accessToken: active.activeUser.accessToken});
				jellyfinService.sessionGeneration++;
				return true;
			});
			global.fetch = jest.fn(async () => response());
			options.onSwitched = jest.fn();
			inbox.receive(request());
		});
		afterEach(() => {
			global.fetch = originalFetch;
			localStorage.clear();
			jellyfinService.getSyncPlayState.mockReset();
		});
		const prompt = async () => {
			const view = renderHook((props) => useHomePlaybackLaunch(props), {initialProps: options});
			await waitFor(() => expect(view.result.current.notice?.label).toBe('Switch account'));
			return view;
		};
		describe('paired Home', () => {
			const original = window.crypto.subtle;
			const encoder = global.TextEncoder;
			afterEach(() => {
				Object.defineProperty(window.crypto, 'subtle', {value: original});
				global.TextEncoder = encoder;
			});
			const signed = async (mode) => {
				Object.defineProperty(window.crypto, 'subtle', {configurable: true, value: webcrypto.subtle});
				global.TextEncoder = Encoder;
				const keys = await webcrypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign', 'verify']);
				const publicKey = Buffer.from(await webcrypto.subtle.exportKey('raw', keys.publicKey)).toString('hex');
				if (mode === 'replay') localStorage.setItem('breezyfin_home_switch_receipts_v1', JSON.stringify(['1'.repeat(32)]));
				if (mode !== 'off') expect(setPairedHome(publicKey)).toBe(true);
				const entry = serverManager.listServers().find((u) => u.userId === userId);
				if (mode !== 'ungranted') expect(saveVerifiedGrant(entry, serverId, entry)).toBe(true);
				const payload = request('1'.repeat(32));
				const r = payload.breezyfinHome;
				r.profilePolicy = mode === 'ask' ? 'ask' : 'match-home';
				const time = Date.now() - (mode === 'expired' ? 31000 : 0);
				const data = JSON.stringify([2, 'play', r.profilePolicy, r.requestId, serverId, userId, itemId, r.serverUrl, time]);
				const signature = Buffer.from(await webcrypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, keys.privateKey, Buffer.from(data))).toString('hex');
				if (mode === 'altered') r.itemId = '9'.repeat(32);
				window.PalmServiceBridge = class {
					call() {
						this.onservicecallback(JSON.stringify({returnValue: true, consumed: true, requestId: r.requestId,
							proof: mode === 'missing' ? undefined : {signature, time}}));
					}
				};
				inbox.receive(payload);
			};
			it('activates the granted session and continues through normal Details playback', async () => {
				await signed();
				const view = renderHook((props) => useHomePlaybackLaunch(props), {initialProps: options});
				await waitFor(() => expect(options.onPrepare).toHaveBeenCalledWith(item));
				expect(jellyfinService.setActiveServer).toHaveBeenCalledTimes(1);
				expect(jellyfinService.userId).toBe(userId);
				view.rerender({...options, currentView: 'details', selectedItem: item});
				await waitFor(() => expect(options.onPlay).toHaveBeenCalledTimes(1));
			});
			it.each(['off', 'ungranted', 'ask', 'expired', 'altered', 'missing', 'disabled', 'revoked', 'replay'])('requires confirmation when %s', async (mode) => {
				await signed(mode);
				global.fetch.mockImplementationOnce(async () => {
					if (mode === 'disabled') setPairedHome(null);
					if (mode === 'revoked') revokeAllHomeAuthorizations();
					return response();
				});
				await prompt();
				expect(jellyfinService.setActiveServer).not.toHaveBeenCalled();
				expect(jellyfinService.getItem).not.toHaveBeenCalled();
			});
		});

		it('persists consent only after the confirmed switch and still asks next time', async () => {
			const view = await prompt();
			const saved = () => serverManager.getActiveServer(target.serverId, userId).activeUser.homeAuthorization;
			expect(saved()).toBeUndefined();
			await act(async () => { await view.result.current.notice.action(true); });
			await waitFor(() => expect(options.onPrepare).toHaveBeenCalledWith(item));
			expect(saved()).toMatchObject({userId, jellyfinServerId: serverId});
			act(() => {
				view.result.current.cancel();
				jellyfinService.setActiveServer(from.serverId, fromId);
				inbox.receive(request('another'));
			});
			await waitFor(() => expect(view.result.current.notice?.authorizationSaved).toBe(true));
			expect(jellyfinService.userId).toBe(fromId);
			expect(view.result.current.notice.label).toBe('Switch account');
		});

		it('offers playback without a grant if post-switch verification fails', async () => {
			const view = await prompt();
			global.fetch.mockResolvedValueOnce(response()).mockRejectedValueOnce(new Error('offline'));
			await act(async () => { await view.result.current.notice.action(true); });
			await waitFor(() => expect(view.result.current.notice?.label).toBe('Continue playback'));
			expect(serverManager.getActiveServer().activeUser.homeAuthorization).toBeUndefined();
			act(() => view.result.current.notice.action());
			await waitFor(() => expect(options.onPrepare).toHaveBeenCalledWith(item));
		});

		it('does not save a grant after a newer request replaces a post-switch check', async () => {
			const view = await prompt();
			const pending = deferred();
			global.fetch.mockResolvedValueOnce(response()).mockReturnValueOnce(pending.promise);
			await act(async () => { await view.result.current.notice.action(true); });
			await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(3));
			await act(async () => {
				inbox.receive(request('superseding'));
				pending.resolve(response());
			});
			expect(serverManager.getActiveServer().activeUser.homeAuthorization).toBeUndefined();
		});

		it('switches once and prepares the requested item under the target session', async () => {
			const view = await prompt();
			const notice = view.result.current.notice;
			expect(notice.profiles).toMatchObject({from: {name: 'Sam'}, to: {name: 'Alex'}});
			expect(JSON.stringify(notice)).not.toContain('target-token');
			expect(jellyfinService.getItem).not.toHaveBeenCalled();
			expect(jellyfinService.userId).toBe(fromId);
			await act(async () => { await Promise.all([notice.action(), notice.action()]); });
			await waitFor(() => expect(options.onPrepare).toHaveBeenCalledWith(item));
			expect(jellyfinService.setActiveServer).toHaveBeenCalledTimes(1);
			expect(jellyfinService.setActiveServer).toHaveBeenCalledWith(target.serverId, userId);
			expect(options.onChooseAccount).not.toHaveBeenCalled();
			expect(options.onSwitched).toHaveBeenCalledTimes(1);
			expect(calls).toHaveBeenCalledTimes(1);
			expect(jellyfinService.userId).toBe(userId);
			expect(global.fetch).toHaveBeenCalledTimes(2);
			view.rerender({...options, currentView: 'details', selectedItem: item});
			await waitFor(() => expect(options.onPlay).toHaveBeenCalledWith(item, null, expect.any(Object)));
		});
		it.each(['cancel', 'hidden', 'newer', 'removed', 'expired', 'changed', 'group'])('keeps stale work from activating a session after %s', async (reason) => {
			const view = await prompt();
			const pending = deferred();
			global.fetch.mockReturnValueOnce(pending.promise);
			let confirmation;
			await act(async () => { confirmation = view.result.current.notice.action(); });
			act(() => {
				if (reason === 'cancel') view.result.current.cancel();
				if (reason === 'newer') inbox.receive(request('newer'));
				if (reason === 'hidden') {
					Object.defineProperty(document, 'hidden', {configurable: true, value: true});
					document.dispatchEvent(new Event('visibilitychange'));
				}
				if (reason === 'removed') serverManager.removeUser(target.serverId, userId);
				if (reason === 'changed') jellyfinService.sessionGeneration++;
				if (reason === 'group') jellyfinService.getSyncPlayState.mockReturnValue({GroupId: 'group'});
			});
			await act(async () => {
				pending.resolve(reason === 'expired' ? {status: 401} : response());
				await confirmation;
			});
			expect(view.result.current.notice?.label === 'Sign in again').toBe(reason === 'expired');
			expect(jellyfinService.setActiveServer).not.toHaveBeenCalled();
			expect(jellyfinService.getItem).not.toHaveBeenCalled();
			expect(serverManager.getActiveServer().activeUser.userId).toBe(fromId);
		});
		it.each(['player', 'party'])('preserves active %s before inspecting the requested account', async (mode) => {
			if (mode === 'player') options.currentView = 'player';
			else jellyfinService.getWatchPartyState.mockReturnValueOnce({room: {id: 'test'}});
			const view = renderHook(() => useHomePlaybackLaunch(options));
			await waitFor(() => expect(view.result.current.notice?.message).toMatch(/Stop playback|Leave SyncPlay/));
			expect(global.fetch).not.toHaveBeenCalled();
			expect(jellyfinService.setActiveServer).not.toHaveBeenCalled();
		});
		it('retries network failure without clearing the current account', async () => {
			global.fetch.mockRejectedValueOnce(new Error('offline'));
			const view = renderHook(() => useHomePlaybackLaunch(options));
			await waitFor(() => expect(view.result.current.notice?.label).toBe('Retry'));
			act(() => view.result.current.notice.action());
			await waitFor(() => expect(view.result.current.notice?.label).toBe('Switch account'));
			expect(jellyfinService.userId).toBe(fromId);
		});
		it('restores the original account when activation fails', async () => {
			const view = await prompt();
			jellyfinService.setActiveServer.mockImplementationOnce(() => { throw new Error('Failed'); });
			await act(async () => { await view.result.current.notice.action(); });
			expect(jellyfinService.setActiveServer).toHaveBeenLastCalledWith(from.serverId, fromId);
			expect(view.result.current.notice.message).toMatch(/Could not switch/);
			expect(options.onPrepare).not.toHaveBeenCalled();
		});
	});
});
