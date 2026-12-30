jest.mock('../serverManager', () => ({
	__esModule: true,
	default: {
		addServer: jest.fn(),
		clearActive: jest.fn(),
		getActiveServer: jest.fn(),
		listServers: jest.fn(),
		removeUser: jest.fn(),
		setActiveServer: jest.fn(),
		updateUser: jest.fn()
	}
}));

jest.mock('../../utils/appInfo', () => ({
	getAppVersion: jest.fn(() => '1.2.3')
}));

jest.mock('../../utils/deviceIdentity', () => ({
	getDeviceId: jest.fn(() => 'device-from-util')
}));

import serverManager from '../serverManager';
import {
	applySessionFromStore,
	authenticateWithServer,
	connectToServer,
	forgetServiceServer,
	getCurrentServiceUser,
	logoutSession,
	restoreServiceSession,
	setActiveServiceServer
} from '../jellyfin/sessionApi';
import {createJsonResponse, createTextResponse} from '../../testUtils/fetchResponse';

const createService = () => ({
	jellyfin: {
		createApi: jest.fn((url, accessToken) => ({url, accessToken}))
	},
	api: null,
	userId: null,
	serverUrl: null,
	accessToken: null,
	serverName: null,
	username: null,
	sessionExpiredNotified: true,
	_request: jest.fn()
});

describe('sessionApi', () => {
	let errorSpy;
	let warnSpy;

	beforeEach(() => {
		jest.clearAllMocks();
		localStorage.clear();
		global.fetch = jest.fn();
		serverManager.setActiveServer.mockReturnValue({id: 'srv-1'});
		errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
		warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
	});

	afterEach(() => {
		errorSpy.mockRestore();
		warnSpy.mockRestore();
	});

	it('applies stored session onto service runtime state', () => {
		const service = createService();

		const applied = applySessionFromStore(service, {
			url: 'http://server.local',
			accessToken: 'token-1',
			userId: 'user-1',
			serverName: 'My Server',
			username: 'Alice'
		});

		expect(applied).toBe(true);
		expect(service.serverUrl).toBe('http://server.local');
		expect(service.accessToken).toBe('token-1');
		expect(service.userId).toBe('user-1');
		expect(service.serverName).toBe('My Server');
		expect(service.username).toBe('Alice');
		expect(service.sessionExpiredNotified).toBe(false);
		expect(service.jellyfin.createApi).toHaveBeenCalledWith('http://server.local', 'token-1');
	});

	it('connects to server and stores resolved metadata', async () => {
		const service = createService();
		service.accessToken = 'expired-token';
		service.userId = 'expired-user';
		service.username = 'Expired User';
		global.fetch.mockResolvedValue(createJsonResponse({Name: 'Server Public Name'}));

		await expect(connectToServer(service, 'http://server.local')).resolves.toEqual({Name: 'Server Public Name'});
		expect(service.jellyfin.createApi).toHaveBeenCalledWith('http://server.local');
		expect(service.serverName).toBe('Server Public Name');
		expect(service.accessToken).toBe(null);
		expect(service.userId).toBe(null);
		expect(service.username).toBe(null);
		expect(service.sessionExpiredNotified).toBe(false);
		expect(global.fetch).toHaveBeenCalledWith('http://server.local/System/Info/Public');
	});

	it('authenticates with resolved version/device metadata without retaining legacy storage', async () => {
		const service = createService();
		service.serverUrl = 'http://server.local';
		service.api = {};
		service.resolveClientVersion = jest.fn().mockResolvedValue('3.4.5');
		service.getClientVersion = jest.fn().mockReturnValue('3.4.5');
		service.getDeviceId = jest.fn().mockReturnValue('service-device-id');
		serverManager.addServer.mockReturnValue({serverId: 'srv-1', userId: 'user-1'});
		global.fetch.mockResolvedValue(
			createJsonResponse({
				AccessToken: 'token-1',
				User: {
					Id: 'user-1',
					Name: 'Alice',
					PrimaryImageTag: 'avatar-1'
				},
				ServerName: 'Living Room'
			})
		);
		localStorage.setItem('jellyfinAuth', JSON.stringify({
			serverUrl: 'http://legacy.local',
			accessToken: 'legacy-token',
			userId: 'legacy-user'
		}));

		await expect(authenticateWithServer(service, 'Alice', 'secret')).resolves.toEqual({
			Id: 'user-1',
			Name: 'Alice',
			PrimaryImageTag: 'avatar-1'
		});

		const authHeader = global.fetch.mock.calls[0]?.[1]?.headers?.Authorization || '';
		expect(authHeader).toContain('Version="3.4.5"');
		expect(authHeader).toContain('DeviceId="service-device-id"');
		expect(service.resolveClientVersion).toHaveBeenCalledTimes(1);
		expect(service.getDeviceId).toHaveBeenCalledTimes(1);
		expect(service.api.accessToken).toBe('token-1');
		expect(serverManager.addServer).toHaveBeenCalledWith(expect.objectContaining({
			serverUrl: 'http://server.local',
			serverName: 'Living Room',
			userId: 'user-1',
			username: 'Alice',
			accessToken: 'token-1',
			avatarTag: 'avatar-1'
		}));
		expect(serverManager.setActiveServer).toHaveBeenCalledWith('srv-1', 'user-1');
		expect(localStorage.getItem('jellyfinAuth')).toBe(null);
	});

	it('submits an empty password when authenticating a passwordless user', async () => {
		const service = createService();
		service.serverUrl = 'http://server.local';
		service.api = {};
		serverManager.addServer.mockReturnValue({serverId: 'srv-1', userId: 'user-1'});
		global.fetch.mockResolvedValue(
			createJsonResponse({
				AccessToken: 'token-1',
				User: {
					Id: 'user-1',
					Name: 'Alice'
				}
			})
		);

		await expect(authenticateWithServer(service, 'Alice', undefined)).resolves.toEqual({
			Id: 'user-1',
			Name: 'Alice'
		});

		const requestBody = JSON.parse(global.fetch.mock.calls[0]?.[1]?.body || '{}');
		expect(requestBody).toEqual({
			Username: 'Alice',
			Pw: ''
		});
	});

	it('reports a status-aware error for a non-JSON authentication failure', async () => {
		const service = createService();
		service.serverUrl = 'http://server.local';
		service.api = {};
		global.fetch.mockResolvedValue(createTextResponse('<html>Bad request</html>', false, 400));

		await expect(authenticateWithServer(service, 'Alice', 'secret')).rejects.toMatchObject({
			name: 'JellyfinRequestError',
			status: 400,
			message: 'Authentication failed with status 400'
		});
		expect(service.accessToken).toBe(null);
	});

	it('reports malformed JSON in an otherwise successful authentication response', async () => {
		const service = createService();
		service.serverUrl = 'http://server.local';
		service.api = {};
		global.fetch.mockResolvedValue(createTextResponse('<html>Unexpected response</html>', true, 200));

		await expect(authenticateWithServer(service, 'Alice', 'secret')).rejects.toThrow(
			'Authentication response was not valid JSON'
		);
		expect(service.accessToken).toBe(null);
	});

	it('restores active session from server manager before legacy storage', () => {
		const service = createService();
		localStorage.setItem('jellyfinAuth', JSON.stringify({
			serverUrl: 'http://legacy.local',
			accessToken: 'legacy-token',
			userId: 'legacy-user'
		}));
		serverManager.getActiveServer.mockReturnValue({
			url: 'http://active.local',
			name: 'Active',
			activeUser: {
				userId: 'user-1',
				username: 'Alice',
				accessToken: 'token-1'
			}
		});

		const restored = restoreServiceSession(service);

		expect(restored).toBe(true);
		expect(service.serverUrl).toBe('http://active.local');
		expect(service.userId).toBe('user-1');
		expect(service.jellyfin.createApi).toHaveBeenCalledWith('http://active.local', 'token-1');
		expect(localStorage.getItem('jellyfinAuth')).toBe(null);
	});

	it('retains a valid legacy session when managed migration cannot be confirmed', () => {
		const service = createService();
		const legacySession = JSON.stringify({
			serverUrl: 'http://legacy.local',
			accessToken: 'legacy-token',
			userId: 'legacy-user'
		});
		serverManager.getActiveServer.mockReturnValue(null);
		serverManager.addServer.mockReturnValue(null);
		localStorage.setItem('jellyfinAuth', legacySession);

		expect(restoreServiceSession(service)).toBe(true);
		expect(localStorage.getItem('jellyfinAuth')).toBe(legacySession);
		expect(serverManager.setActiveServer).not.toHaveBeenCalled();
		expect(service.jellyfin.createApi).toHaveBeenCalledWith('http://legacy.local', 'legacy-token');
	});

	it('removes malformed legacy payload when active session is unavailable', () => {
		const service = createService();
		serverManager.getActiveServer.mockReturnValue(null);
		localStorage.setItem('jellyfinAuth', '{"serverUrl":"http://broken.local"');

		expect(restoreServiceSession(service)).toBe(false);
		expect(localStorage.getItem('jellyfinAuth')).toBe(null);
	});

	describe('current user profile', () => {
		const account = {userId: 'user-1', username: 'Alice', accessToken: 'token-1'};
		const saved = {id: 'srv-1', url: 'http://server.local/', activeUser: account};
		const session = {url: 'http://server.local', ...account};
		const profile = {Id: account.userId, Name: 'Alice Updated', PrimaryImageTag: 'avatar-2'};
		let service;

		beforeEach(() => {
			service = createService();
			applySessionFromStore(service, session);
			serverManager.getActiveServer.mockReturnValue(saved);
			service._request.mockResolvedValue(profile);
		});

		it('updates the matching saved account when the profile loads', async () => {
			await expect(getCurrentServiceUser(service)).resolves.toEqual(profile);
			expect(service._request).toHaveBeenCalledWith('/Users/user-1', {context: 'getCurrentUser'});
			expect(serverManager.updateUser).toHaveBeenCalledWith('srv-1', 'user-1', {
				username: profile.Name,
				avatarTag: profile.PrimaryImageTag
			});
		});

		it('returns a valid legacy profile without a saved account', async () => {
			serverManager.getActiveServer.mockReturnValue(null);
			await expect(getCurrentServiceUser(service)).resolves.toEqual(profile);
			expect(serverManager.updateUser).not.toHaveBeenCalled();
		});

		it('discards a late response after switching accounts', async () => {
			const pending = getCurrentServiceUser(service);
			const other = {userId: 'user-2', username: 'Bob', accessToken: 'token-2'};
			serverManager.getActiveServer.mockReturnValue({...saved, activeUser: other});
			applySessionFromStore(service, {url: saved.url, ...other});

			await expect(pending).resolves.toBeNull();
			expect(serverManager.updateUser).not.toHaveBeenCalled();
		});

		it('discards a response after switching back to the same account and token', async () => {
			const pending = getCurrentServiceUser(service);
			applySessionFromStore(service, {...session, userId: 'user-2', accessToken: 'token-2'});
			applySessionFromStore(service, session);

			await expect(pending).resolves.toBeNull();
			expect(serverManager.updateUser).not.toHaveBeenCalled();
		});

		it('discards a response after logout', async () => {
			const pending = getCurrentServiceUser(service);
			logoutSession(service);

			await expect(pending).resolves.toBeNull();
			expect(serverManager.updateUser).not.toHaveBeenCalled();
		});

		it('discards a response after a runtime token change', async () => {
			const pending = getCurrentServiceUser(service);
			service.accessToken = 'new-token';

			await expect(pending).resolves.toBeNull();
			expect(serverManager.updateUser).not.toHaveBeenCalled();
		});

		it.each([
			['user', {...saved, activeUser: {...account, userId: 'user-2'}}],
			['server ID', {...saved, id: 'srv-2'}],
			['server URL', {...saved, url: 'http://other.local'}],
			['token', {...saved, activeUser: {...account, accessToken: 'token-2'}}],
			['active selection', null]
		])('skips a late response when only the saved %s changes', async (_, next) => {
			const pending = getCurrentServiceUser(service);
			serverManager.getActiveServer.mockReturnValue(next);

			await expect(pending).resolves.toBeNull();
			expect(serverManager.updateUser).not.toHaveBeenCalled();
		});
	});

	it('clears runtime session after forgetting user when no active server remains', () => {
		const service = createService();
		service.api = {accessToken: 'token-1'};
		service.serverUrl = 'http://server.local';
		service.accessToken = 'token-1';
		service.userId = 'user-1';
		service.serverName = 'Server';
		service.username = 'Alice';
		service.sessionExpiredNotified = true;
		serverManager.getActiveServer.mockReturnValue(null);

		forgetServiceServer(service, 'srv-1', 'user-1');

		expect(serverManager.removeUser).toHaveBeenCalledWith('srv-1', 'user-1');
		expect(service.api).toBe(null);
		expect(service.serverUrl).toBe(null);
		expect(service.accessToken).toBe(null);
		expect(service.userId).toBe(null);
		expect(service.serverName).toBe(null);
		expect(service.username).toBe(null);
		expect(service.sessionExpiredNotified).toBe(false);
	});

	it('applies selected active server and throws when selection is missing', () => {
		const service = createService();
		serverManager.setActiveServer.mockReturnValue({
			url: 'http://server.local',
			name: 'Main',
			activeUser: {
				userId: 'user-1',
				username: 'Alice',
				accessToken: 'token-1'
			}
		});

		expect(setActiveServiceServer(service, 'srv-1', 'user-1')).toBe(true);
		expect(service.serverUrl).toBe('http://server.local');
		expect(service.jellyfin.createApi).toHaveBeenCalledWith('http://server.local', 'token-1');

		serverManager.setActiveServer.mockReturnValueOnce(null);
		expect(() => setActiveServiceServer(service, 'missing', 'missing')).toThrow('Server selection failed: not found');
	});
});
