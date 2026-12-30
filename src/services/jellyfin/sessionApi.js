import serverManager from '../serverManager';
import {getAppVersion} from '../../utils/appInfo';
import {getDeviceId} from '../../utils/deviceIdentity';
import {buildClientAuthHeaders} from '../../utils/auth';
import {
	captureRuntimeSessionIdentity,
	getMatchingSavedServerId,
	isRuntimeSessionIdentityCurrent
} from '../../utils/savedSessionIdentity';
import {createJellyfinRequestError} from './requestErrors';

const LEGACY_AUTH_KEY = 'jellyfinAuth';

const advanceSessionGeneration = (service) => {
	if (typeof service._advanceSessionGeneration === 'function') {
		return service._advanceSessionGeneration();
	}
	service.sessionGeneration = Number(service.sessionGeneration || 0) + 1;
	return service.sessionGeneration;
};

const normalizeAuthPassword = (password) => {
	if (password === null || password === undefined) return '';
	return typeof password === 'string' ? password : String(password);
};

const resolveAuthVersion = async (service) => {
	if (typeof service?.resolveClientVersion === 'function') {
		await service.resolveClientVersion();
	}
	if (typeof service?.getClientVersion === 'function') {
		return service.getClientVersion();
	}
	return getAppVersion();
};

const resolveAuthDeviceId = (service) => {
	if (typeof service?.getDeviceId === 'function') {
		return service.getDeviceId();
	}
	if (typeof service?.deviceId === 'string' && service.deviceId.trim()) {
		return service.deviceId.trim();
	}
	return getDeviceId();
};

export const resolveClientAuthHeaders = async (service) => {
	const appVersion = await resolveAuthVersion(service);
	const deviceId = resolveAuthDeviceId(service);
	return buildClientAuthHeaders(deviceId, appVersion);
};

const clearRuntimeSession = (service) => {
	advanceSessionGeneration(service);
	service.api = null;
	service.userId = null;
	service.serverUrl = null;
	service.accessToken = null;
	service.serverName = null;
	service.username = null;
	service.sessionExpiredNotified = false;
};

const readAuthenticationResponse = async (response) => {
	const bodyText = await response.text();
	if (!response.ok) {
		throw createJellyfinRequestError({
			status: response.status,
			context: 'Authentication',
			bodyText
		});
	}
	try {
		return JSON.parse(bodyText);
	} catch (_) {
		throw new Error('Authentication response was not valid JSON');
	}
};

export const applySessionFromStore = (service, entry) => {
	if (!entry) return false;
	advanceSessionGeneration(service);
	service.serverUrl = entry.url;
	service.accessToken = entry.accessToken;
	service.userId = entry.userId;
	service.serverName = entry.serverName;
	service.username = entry.username;
	service.api = service.jellyfin.createApi(entry.url, entry.accessToken);
	service.sessionExpiredNotified = false;
	return true;
};

export const connectToServer = async (service, serverUrl) => {
	try {
		advanceSessionGeneration(service);
		service.accessToken = null;
		service.userId = null;
		service.username = null;
		service.sessionExpiredNotified = false;
		service.serverUrl = serverUrl;
		service.api = service.jellyfin.createApi(serverUrl);
		const response = await fetch(`${serverUrl}/System/Info/Public`);
		if (!response.ok) throw new Error('Server not reachable');

		const info = await response.json();
		service.serverName = info?.ServerName || info?.Name || serverUrl;
		return info;
	} catch (error) {
		console.error('Failed to connect to server:', error);
		throw error;
	}
};

export const authenticateWithServer = async (service, username, password) => {
	try {
		const clientAuthHeaders = await resolveClientAuthHeaders(service);
		const normalizedPassword = normalizeAuthPassword(password);
		const response = await fetch(
			`${service.serverUrl}/Users/AuthenticateByName`,
			{
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					...clientAuthHeaders
				},
				body: JSON.stringify({
					Username: username,
					Pw: normalizedPassword
				})
			}
		);

		const data = await readAuthenticationResponse(response);

		return commitAuthenticationResult(service, data, {fallbackUsername: username});
	} catch (error) {
		console.error('Authentication failed:', error);
		throw error;
	}
};

export function commitAuthenticationResult (service, data, options = {}) {
	const accessToken = data?.AccessToken;
	const userId = data?.User?.Id;
	if (!accessToken || !userId) {
		throw new Error('Authentication response did not include an access token and user');
	}

	advanceSessionGeneration(service);
	service.accessToken = accessToken;
	service.userId = userId;
	service.username = data.User?.Name || options.fallbackUsername || 'User';
	service.serverName = data?.ServerName || service.serverName || service.serverUrl;
	service.sessionExpiredNotified = false;
	if (service.api) {
		service.api.accessToken = accessToken;
	}

	const saved = serverManager.addServer({
		serverUrl: service.serverUrl,
		serverName: service.serverName,
		userId,
		username: service.username,
		accessToken,
		avatarTag: data.User?.PrimaryImageTag || null
	});
	if (saved) {
		const active = serverManager.setActiveServer(saved.serverId, saved.userId);
		if (active) {
			localStorage.removeItem(LEGACY_AUTH_KEY);
		}
	}

	return data.User;
}

export const restoreServiceSession = (service, serverId = null, userId = null) => {
	const active = serverManager.getActiveServer(serverId, userId);
	if (active && active.activeUser) {
		localStorage.removeItem(LEGACY_AUTH_KEY);
		return applySessionFromStore(service, {
			url: active.url,
			accessToken: active.activeUser.accessToken,
			userId: active.activeUser.userId,
			serverName: active.name,
			username: active.activeUser.username
		});
	}

	const stored = localStorage.getItem(LEGACY_AUTH_KEY);
	if (stored) {
		let parsedLegacySession = null;
		try {
			parsedLegacySession = JSON.parse(stored);
		} catch (error) {
			console.warn('[jellyfinService] Failed to parse legacy jellyfinAuth payload:', error);
			localStorage.removeItem(LEGACY_AUTH_KEY);
			return false;
		}
		const { serverUrl, accessToken, userId: storedUserId } = parsedLegacySession || {};
		if (!serverUrl || !accessToken || !storedUserId) {
			localStorage.removeItem(LEGACY_AUTH_KEY);
			return false;
		}
		service.serverUrl = serverUrl;
		advanceSessionGeneration(service);
		service.accessToken = accessToken;
		service.userId = storedUserId;
		service.api = service.jellyfin.createApi(serverUrl, accessToken);

		const saved = serverManager.addServer({
			serverUrl,
			serverName: serverUrl,
			userId: storedUserId,
			username: 'User',
			accessToken: accessToken,
			avatarTag: null
		});
		if (saved) {
			const activeSession = serverManager.setActiveServer(saved.serverId, saved.userId);
			if (activeSession) {
				localStorage.removeItem(LEGACY_AUTH_KEY);
			}
		}
		return true;
	}
	return false;
};

export const logoutSession = (service) => {
	localStorage.removeItem(LEGACY_AUTH_KEY);
	const active = serverManager.getActiveServer();
	if (active?.id && active?.activeUser?.userId) {
		serverManager.removeUser(active.id, active.activeUser.userId);
	}
	serverManager.clearActive();
	clearRuntimeSession(service);
};

export const switchUserSession = (service) => {
	localStorage.removeItem(LEGACY_AUTH_KEY);
	serverManager.clearActive();
	clearRuntimeSession(service);
};

export const setActiveServiceServer = (service, serverId, userId) => {
	const active = serverManager.setActiveServer(serverId, userId);
	if (!active || !active.activeUser) {
		throw new Error('Server selection failed: not found');
	}
	return applySessionFromStore(service, {
		url: active.url,
		accessToken: active.activeUser.accessToken,
		userId: active.activeUser.userId,
		serverName: active.name,
		username: active.activeUser.username
	});
};

export const listSavedServers = () => {
	return serverManager.listServers();
};

export const forgetServiceServer = (service, serverId, userId) => {
	serverManager.removeUser(serverId, userId);
	const active = serverManager.getActiveServer();
	if (!active || !active.activeUser) {
		clearRuntimeSession(service);
	}
};

export const getCurrentServiceUser = async (service) => {
	const identity = captureRuntimeSessionIdentity(service);
	if (!identity) return null;
	try {
		const serverId = getMatchingSavedServerId(identity, serverManager.getActiveServer());
		const user = await service._request(`/Users/${identity.userId}`, {
			context: 'getCurrentUser'
		});
		if (!isRuntimeSessionIdentityCurrent(identity, service)) return null;
		if (!serverId) return user;

		const active = serverManager.getActiveServer();
		if (getMatchingSavedServerId(identity, active) !== serverId) return null;
		serverManager.updateUser(serverId, identity.userId, {
			username: user?.Name || active.activeUser.username || 'User',
			avatarTag: user?.PrimaryImageTag || null
		});
		return user;
	} catch (err) {
		console.error('Failed to get current user:', err);
		return null;
	}
};
