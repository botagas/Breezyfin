jest.mock('@jellyfin/sdk', () => ({
	Jellyfin: jest.fn().mockImplementation(() => ({
		createApi: jest.fn((url, accessToken) => ({url, accessToken}))
	}))
}));

jest.mock('@jellyfin/sdk/lib/utils/api/playstate-api', () => ({
	getPlaystateApi: jest.fn()
}));

jest.mock('../serverManager', () => ({
	__esModule: true,
	default: {
			addServer: jest.fn(),
			setActiveServer: jest.fn(),
			getActiveServer: jest.fn(),
			updateUser: jest.fn(),
			removeUser: jest.fn(),
			clearActive: jest.fn(),
			listServers: jest.fn()
		}
	}));

import jellyfinService from '../jellyfinService';
import serverManager from '../serverManager';
import {getDeviceId} from '../../utils/deviceIdentity';
import {createJsonResponse} from '../../testUtils/fetchResponse';
import {SESSION_EXPIRED_EVENT} from '../../constants/session';

const resetServiceState = () => {
	jellyfinService.api = null;
	jellyfinService.userId = null;
	jellyfinService.serverUrl = null;
	jellyfinService.accessToken = null;
	jellyfinService.serverName = null;
	jellyfinService.username = null;
	jellyfinService.sessionExpiredNotified = false;
	jellyfinService.sessionGeneration = 0;
	jellyfinService.clientVersionPromise = null;
};

const expectLegacySessionCleared = (restored) => {
	expect(restored).toBe(false);
	expect(localStorage.getItem('jellyfinAuth')).toBe(null);
	expect(serverManager.addServer).not.toHaveBeenCalled();
	expect(jellyfinService.serverUrl).toBe(null);
	expect(jellyfinService.accessToken).toBe(null);
	expect(jellyfinService.userId).toBe(null);
};

describe('jellyfinService', () => {
	let errorSpy;
	let warnSpy;

	beforeEach(() => {
		jest.clearAllMocks();
		localStorage.clear();
		resetServiceState();
		global.fetch = jest.fn();
		serverManager.setActiveServer.mockReturnValue({id: 'srv1'});
		errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
		warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
	});

	afterEach(() => {
		jellyfinService.webSocketSession?.stop();
		errorSpy.mockRestore();
		warnSpy.mockRestore();
	});

	it('reuses the shared persisted device id', () => {
		expect(jellyfinService.getDeviceId()).toBe(getDeviceId());
	});

	it('connects to server and stores server metadata', async () => {
		global.fetch.mockResolvedValue(createJsonResponse({ServerName: 'My Jellyfin'}));

		const info = await jellyfinService.connect('http://media.local:8096');

		expect(global.fetch).toHaveBeenCalledWith('http://media.local:8096/System/Info/Public');
		expect(info).toEqual({ServerName: 'My Jellyfin'});
		expect(jellyfinService.serverUrl).toBe('http://media.local:8096');
		expect(jellyfinService.serverName).toBe('My Jellyfin');
		expect(jellyfinService.jellyfin.createApi).toHaveBeenCalledWith('http://media.local:8096');
	});

	it('builds authenticated image urls with optional tag and explicit format', () => {
		jellyfinService.serverUrl = 'http://media.local';
		jellyfinService.accessToken = 'token-123';

		const imageUrl = jellyfinService.getImageUrl('item-1', 'Primary', 320, {
			tag: 'tag-1',
			format: 'Jpg'
		});

		const parsedImageUrl = new URL(imageUrl);
		expect(parsedImageUrl.origin).toBe('http://media.local');
		expect(parsedImageUrl.pathname).toBe('/Items/item-1/Images/Primary');
		expect(parsedImageUrl.searchParams.get('ApiKey')).toBe('token-123');
		expect(parsedImageUrl.searchParams.get('width')).toBe('320');
		expect(parsedImageUrl.searchParams.get('tag')).toBe('tag-1');
		expect(parsedImageUrl.searchParams.get('format')).toBe('Jpg');
	});

	it('adds optional image quality and server blur parameters', () => {
		jellyfinService.serverUrl = 'http://media.local';
		jellyfinService.accessToken = 'token-123';

		const imageUrl = jellyfinService.getBackdropUrl('item-2', 0, 720, {
			quality: 62,
			blur: 8
		});
		const parsedImageUrl = new URL(imageUrl);

		expect(parsedImageUrl.searchParams.get('width')).toBe('720');
		expect(parsedImageUrl.searchParams.get('quality')).toBe('62');
		expect(parsedImageUrl.searchParams.get('blur')).toBe('8');
	});

	it('builds user image urls without requiring an image tag', () => {
		jellyfinService.serverUrl = 'http://media.local';
		jellyfinService.accessToken = 'token-123';

		const imageUrl = jellyfinService.getUserImageUrl('user-1', 96);
		const parsedImageUrl = new URL(imageUrl);

		expect(parsedImageUrl.origin).toBe('http://media.local');
		expect(parsedImageUrl.pathname).toBe('/Users/user-1/Images/Primary');
		expect(parsedImageUrl.searchParams.get('ApiKey')).toBe('token-123');
		expect(parsedImageUrl.searchParams.get('width')).toBe('96');
		expect(parsedImageUrl.searchParams.has('tag')).toBe(false);
	});

	it('returns null image url when required context is missing', () => {
		jellyfinService.serverUrl = null;
		jellyfinService.accessToken = null;
		expect(jellyfinService.getImageUrl('item-1')).toBe(null);
		expect(jellyfinService.getImageUrl(null)).toBe(null);
	});

	it('throws when server is not reachable during connect', async () => {
		global.fetch.mockResolvedValue(createJsonResponse({}, false, 500));

		await expect(jellyfinService.connect('http://bad-host')).rejects.toThrow('Server not reachable');
	});

	it('does not expire a replacement session from an old request failure', async () => {
		jellyfinService.serverUrl = 'http://media.local';
		jellyfinService.accessToken = 'old-token';
		let resolveRequest;
		global.fetch.mockImplementation(() => new Promise((resolve) => {
			resolveRequest = resolve;
		}));
		const expiredListener = jest.fn();
		window.addEventListener(SESSION_EXPIRED_EVENT, expiredListener);
		const request = jellyfinService._request('/Users/old-user', {context: 'stale request'});
		jellyfinService.accessToken = 'new-token';

		resolveRequest(createJsonResponse({}, false, 401));
		await expect(request).rejects.toMatchObject({status: 401});
		expect(expiredListener).not.toHaveBeenCalled();
		window.removeEventListener(SESSION_EXPIRED_EVENT, expiredListener);
	});

	it('does not expire a reauthenticated session when Jellyfin reuses the same token', async () => {
		jellyfinService.serverUrl = 'http://media.local';
		jellyfinService.accessToken = 'reused-token';
		let resolveRequest;
		global.fetch.mockImplementation(() => new Promise((resolve) => {
			resolveRequest = resolve;
		}));
		const expiredListener = jest.fn();
		window.addEventListener(SESSION_EXPIRED_EVENT, expiredListener);
		const request = jellyfinService._request('/Users/old-user', {context: 'stale request'});
		jellyfinService._advanceSessionGeneration();

		resolveRequest(createJsonResponse({}, false, 401));
		await expect(request).rejects.toMatchObject({status: 401});
		expect(expiredListener).not.toHaveBeenCalled();
		window.removeEventListener(SESSION_EXPIRED_EVENT, expiredListener);
	});

	it('expires the session for a failure owned by the active token and server', async () => {
		jellyfinService.serverUrl = 'http://media.local';
		jellyfinService.accessToken = 'active-token';
		global.fetch.mockResolvedValue(createJsonResponse({}, false, 403));
		const expiredListener = jest.fn();
		window.addEventListener(SESSION_EXPIRED_EVENT, expiredListener);

		await expect(jellyfinService._request('/Users/user-1', {context: 'active request'}))
			.rejects.toMatchObject({status: 403});
		expect(expiredListener).toHaveBeenCalledTimes(1);
		window.removeEventListener(SESSION_EXPIRED_EVENT, expiredListener);
	});

	it('does not expire the active session when optional handling is suppressed', async () => {
		jellyfinService.serverUrl = 'http://media.local';
		jellyfinService.accessToken = 'active-token';
		global.fetch.mockResolvedValue(createJsonResponse({}, false, 401));
		const expiredListener = jest.fn();
		window.addEventListener(SESSION_EXPIRED_EVENT, expiredListener);

		await expect(jellyfinService._request('/Breezyfin/Capabilities', {
			context: 'optional capability request',
			suppressAuthHandling: true
		})).rejects.toMatchObject({status: 401});
		expect(expiredListener).not.toHaveBeenCalled();
		window.removeEventListener(SESSION_EXPIRED_EVENT, expiredListener);
	});

	it('authenticates and persists active session', async () => {
		jellyfinService.serverUrl = 'http://media.local';
		jellyfinService.api = {};
		localStorage.setItem('jellyfinAuth', JSON.stringify({
			serverUrl: 'http://legacy.local',
			accessToken: 'legacy-token',
			userId: 'legacy-user'
		}));
		const resolveClientVersionSpy = jest.spyOn(jellyfinService, 'resolveClientVersion').mockResolvedValue('9.9.9');
		const getClientVersionSpy = jest.spyOn(jellyfinService, 'getClientVersion').mockReturnValue('9.9.9');
		serverManager.addServer.mockReturnValue({serverId: 'srv1', userId: 'user1'});
		global.fetch.mockResolvedValue(
			createJsonResponse({
				AccessToken: 'token-123',
				User: {Id: 'user1', Name: 'Alice', PrimaryImageTag: 'avatar-tag-1'},
				ServerName: 'Living Room'
			})
		);
		try {
			const user = await jellyfinService.authenticate('Alice', 'secret');

			expect(global.fetch).toHaveBeenCalledWith(
				'http://media.local/Users/AuthenticateByName',
				expect.objectContaining({
					method: 'POST',
					headers: expect.objectContaining({
						'Authorization': expect.stringContaining(`DeviceId="${jellyfinService.getDeviceId()}"`)
					}),
					body: JSON.stringify({Username: 'Alice', Pw: 'secret'})
				})
			);
			const authHeader = global.fetch.mock.calls[0]?.[1]?.headers?.Authorization || '';
			expect(authHeader).toContain('Version="9.9.9"');
			expect(resolveClientVersionSpy).toHaveBeenCalledTimes(1);
			expect(getClientVersionSpy).toHaveBeenCalled();
			expect(user).toEqual({Id: 'user1', Name: 'Alice', PrimaryImageTag: 'avatar-tag-1'});
			expect(jellyfinService.accessToken).toBe('token-123');
			expect(jellyfinService.userId).toBe('user1');
			expect(jellyfinService.username).toBe('Alice');
			expect(jellyfinService.serverName).toBe('Living Room');
			expect(jellyfinService.api.accessToken).toBe('token-123');
			expect(serverManager.addServer).toHaveBeenCalledWith(
				expect.objectContaining({
					serverUrl: 'http://media.local',
					serverName: 'Living Room',
					userId: 'user1',
					username: 'Alice',
					accessToken: 'token-123',
					avatarTag: 'avatar-tag-1'
				})
			);
			expect(serverManager.setActiveServer).toHaveBeenCalledWith('srv1', 'user1');
			expect(localStorage.getItem('jellyfinAuth')).toBe(null);
		} finally {
			resolveClientVersionSpy.mockRestore();
			getClientVersionSpy.mockRestore();
		}
	});

	it('restores active session from serverManager state', () => {
		serverManager.getActiveServer.mockReturnValue({
			url: 'http://primary.local',
			name: 'Primary',
			activeUser: {
				userId: 'u-1',
				username: 'Bob',
				accessToken: 'active-token'
			}
		});

		const restored = jellyfinService.restoreSession();

		expect(restored).toBe(true);
		expect(jellyfinService.serverUrl).toBe('http://primary.local');
		expect(jellyfinService.accessToken).toBe('active-token');
		expect(jellyfinService.userId).toBe('u-1');
		expect(jellyfinService.serverName).toBe('Primary');
		expect(jellyfinService.username).toBe('Bob');
		expect(jellyfinService.jellyfin.createApi).toHaveBeenCalledWith('http://primary.local', 'active-token');
	});

	it('falls back to legacy jellyfinAuth storage when no active managed session exists', () => {
		serverManager.getActiveServer.mockReturnValue(null);
		serverManager.addServer.mockReturnValue({serverId: 'legacy-srv', userId: 'legacy-user'});
		localStorage.setItem(
			'jellyfinAuth',
			JSON.stringify({
				serverUrl: 'http://legacy.local',
				accessToken: 'legacy-token',
				userId: 'legacy-user'
			})
		);

		const restored = jellyfinService.restoreSession();

		expect(restored).toBe(true);
		expect(jellyfinService.serverUrl).toBe('http://legacy.local');
		expect(jellyfinService.accessToken).toBe('legacy-token');
		expect(jellyfinService.userId).toBe('legacy-user');
		expect(serverManager.addServer).toHaveBeenCalledWith(
			expect.objectContaining({
				serverUrl: 'http://legacy.local',
				userId: 'legacy-user',
				username: 'User',
				accessToken: 'legacy-token'
			})
		);
		expect(serverManager.setActiveServer).toHaveBeenCalledWith('legacy-srv', 'legacy-user');
		expect(localStorage.getItem('jellyfinAuth')).toBe(null);
	});

	it('clears malformed legacy jellyfinAuth payload and does not restore session', () => {
		serverManager.getActiveServer.mockReturnValue(null);
		localStorage.setItem('jellyfinAuth', '{"serverUrl":"http://broken.local"');

		const restored = jellyfinService.restoreSession();

		expectLegacySessionCleared(restored);
	});

	it('clears incomplete legacy jellyfinAuth payload and does not restore session', () => {
		serverManager.getActiveServer.mockReturnValue(null);
		localStorage.setItem(
			'jellyfinAuth',
			JSON.stringify({
				serverUrl: 'http://legacy.local',
				userId: 'legacy-user'
			})
		);

		const restored = jellyfinService.restoreSession();

		expectLegacySessionCleared(restored);
	});

	it('updates saved user metadata when current user profile is loaded', async () => {
		jellyfinService.serverUrl = 'http://media.local';
		jellyfinService.userId = 'user1';
		jellyfinService.accessToken = 'token-123';
		serverManager.getActiveServer.mockReturnValue({
			id: 'srv1',
			url: 'http://media.local',
			activeUser: {userId: 'user1', username: 'Old Name', accessToken: 'token-123'}
		});
		global.fetch.mockResolvedValue(createJsonResponse({
			Id: 'user1',
			Name: 'Alice',
			PrimaryImageTag: 'avatar-tag-2'
		}));

		const user = await jellyfinService.getCurrentUser();

		expect(user).toEqual({
			Id: 'user1',
			Name: 'Alice',
			PrimaryImageTag: 'avatar-tag-2'
		});
		expect(serverManager.updateUser).toHaveBeenCalledWith('srv1', 'user1', {
			username: 'Alice',
			avatarTag: 'avatar-tag-2'
		});
	});

	it('switches user without removing saved accounts', () => {
		jellyfinService.api = {accessToken: 'active-token'};
		jellyfinService.userId = 'u-1';
		jellyfinService.serverUrl = 'http://active.local';
		jellyfinService.accessToken = 'active-token';
		jellyfinService.serverName = 'Active Server';
		jellyfinService.username = 'Current User';
		localStorage.setItem('jellyfinAuth', JSON.stringify({
			serverUrl: 'http://active.local',
			accessToken: 'active-token',
			userId: 'u-1'
		}));

		jellyfinService.switchUser();

		expect(serverManager.clearActive).toHaveBeenCalled();
		expect(serverManager.removeUser).not.toHaveBeenCalled();
		expect(localStorage.getItem('jellyfinAuth')).toBe(null);
		expect(jellyfinService.api).toBe(null);
		expect(jellyfinService.userId).toBe(null);
		expect(jellyfinService.serverUrl).toBe(null);
		expect(jellyfinService.accessToken).toBe(null);
		expect(jellyfinService.serverName).toBe(null);
		expect(jellyfinService.username).toBe(null);
	});
});
