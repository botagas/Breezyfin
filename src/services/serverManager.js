import {blockAllAuthorizations, invalidateAuthorization, newSessionId, readServers, saveServers} from './savedSessionStore';

const ACTIVE_SERVER_KEY = 'breezyfin_active_server';
const ACTIVE_USER_KEY = 'breezyfin_active_user';
let fallbackIdSequence = 0;

const loadServers = () => readServers() || {};

const persistActive = (serverId, userId) => {
	if (typeof localStorage === 'undefined') return;
	localStorage.setItem(ACTIVE_SERVER_KEY, serverId || '');
	localStorage.setItem(ACTIVE_USER_KEY, userId || '');
};

const generateId = (prefix) => {
	const cryptoProvider = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
	if (cryptoProvider?.getRandomValues) {
		const randomValues = new Uint32Array(2);
		cryptoProvider.getRandomValues(randomValues);
		const randomSuffix = Array.from(randomValues, (value) => value.toString(36)).join('');
		return `${prefix}_${Date.now().toString(36)}_${randomSuffix}`;
	}

	// Legacy webOS fallback: uniqueness is required here, not unpredictability.
	fallbackIdSequence = (fallbackIdSequence + 1) >>> 0;
	return `${prefix}_${Date.now().toString(36)}_${fallbackIdSequence.toString(36)}`;
};

const getActiveIds = () => {
	if (typeof localStorage === 'undefined') return { serverId: null, userId: null };
	return {
		serverId: localStorage.getItem(ACTIVE_SERVER_KEY),
		userId: localStorage.getItem(ACTIVE_USER_KEY)
	};
};

const getActiveServer = (serverIdOverride, userIdOverride) => {
	const servers = loadServers();
	const { serverId: storedServerId, userId: storedUserId } = getActiveIds();
	const serverId = serverIdOverride || storedServerId;
	const userId = userIdOverride || storedUserId;

	if (!serverId || !userId) return null;
	const server = servers[serverId];
	if (!server || !server.users || !server.users[userId]) return null;

	const user = server.users[userId];
	return {
		...server,
		activeUser: {
			...user
		}
	};
};

const addServer = ({ serverUrl, serverName, userId, username, accessToken, avatarTag = null }) => {
	if (!serverUrl || !userId || !accessToken) {
		console.warn('[serverManager] Missing required fields to add server');
		return null;
	}

	const servers = readServers();
	if (!servers) { blockAllAuthorizations(); return null; }

	let serverId = Object.keys(servers).find((key) => servers[key].url === serverUrl) || null;
	if (!serverId) {
		serverId = generateId('srv');
		servers[serverId] = {
			id: serverId,
			url: serverUrl,
			name: serverName || serverUrl,
			addedDate: new Date().toISOString(),
			users: {}
		};
	}

	const previous = servers[serverId].users?.[userId];
	if (previous) invalidateAuthorization(previous.sessionId);
	const userEntry = {
		sessionId: newSessionId(),
		userId,
		username: username || 'User',
		accessToken,
		avatarTag: avatarTag || servers[serverId]?.users?.[userId]?.avatarTag || null,
		addedDate: servers[serverId]?.users?.[userId]?.addedDate || new Date().toISOString(),
		lastConnected: new Date().toISOString()
	};

	servers[serverId].name = serverName || servers[serverId].name || serverUrl;
	servers[serverId].users = servers[serverId].users || {};
	servers[serverId].users[userId] = userEntry;

	return saveServers(servers) ? { serverId, userId } : null;
};

const updateUser = (serverId, userId, patch = {}) => {
	const servers = readServers();
	if (!servers) { blockAllAuthorizations(); return false; }
	if (!servers[serverId] || !servers[serverId].users[userId]) return false;

	const user = servers[serverId].users[userId];
	for (const key of ['username', 'avatarTag']) {
		if (Object.prototype.hasOwnProperty.call(patch, key)) user[key] = patch[key];
	}
	if (Object.prototype.hasOwnProperty.call(patch, 'accessToken') && patch.accessToken !== user.accessToken) {
		invalidateAuthorization(user.sessionId);
		delete user.homeAuthorization;
		user.sessionId = newSessionId();
		user.accessToken = patch.accessToken;
	}
	user.lastConnected = new Date().toISOString();
	return saveServers(servers);
};

const setActiveServer = (serverId, userId) => {
	const servers = loadServers();
	if (!servers[serverId] || !servers[serverId].users[userId]) {
		return null;
	}
	servers[serverId].users[userId].lastConnected = new Date().toISOString();
	saveServers(servers);
	persistActive(serverId, userId);
	return getActiveServer(serverId, userId);
};

const clearActive = () => {
	persistActive('', '');
};

const removeUser = (serverId, userId) => {
	const servers = readServers();
	if (!servers) { blockAllAuthorizations(); return false; }
	if (!servers[serverId] || !servers[serverId].users[userId]) return false;

	invalidateAuthorization(servers[serverId].users[userId].sessionId);
	delete servers[serverId].users[userId];
	if (Object.keys(servers[serverId].users).length === 0) {
		delete servers[serverId];
	}
	const removed = saveServers(servers);

	const { serverId: activeId, userId: activeUserId } = getActiveIds();
	if (activeId === serverId && activeUserId === userId) {
		clearActive();
	}
	return removed;
};

const listServers = () => {
	const servers = loadServers();
	const { serverId: activeServerId, userId: activeUserId } = getActiveIds();
	const result = [];

	Object.keys(servers).forEach((sid) => {
		const server = servers[sid];
		Object.keys(server.users || {}).forEach((uid) => {
			const user = server.users[uid];
				result.push({
					serverId: sid,
					sessionId: user.sessionId,
					serverName: server.name,
					url: server.url,
					userId: uid,
					username: user.username,
					accessToken: user.accessToken,
					avatarTag: user.avatarTag || null,
					addedDate: user.addedDate,
					lastConnected: user.lastConnected,
					isActive: sid === activeServerId && uid === activeUserId
				});
		});
	});

	return result.sort((a, b) => (b.lastConnected || '').localeCompare(a.lastConnected || ''));
};

const getServerById = (serverId) => {
	const servers = loadServers();
	return servers[serverId] || null;
};

export default {
	addServer,
	clearActive,
	getActiveServer,
	getServerById,
	listServers,
	loadServers,
	removeUser,
	setActiveServer,
	updateUser
};
