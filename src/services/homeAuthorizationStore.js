import {blockAllAuthorizations, invalidateAuthorization, readServers, saveServers, validSessionId} from './savedSessionStore';

export const validJellyfinServerId = (id) => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
const permission = 'home-auto-switch';

const findUser = (servers, entry) => {
	if (!entry?.serverId || !entry.userId || !validSessionId(entry.sessionId)) return null;
	const server = servers?.[entry.serverId];
	const user = server?.users?.[entry.userId];
	if (server?.id !== entry.serverId || server.url !== entry.url || user?.userId !== entry.userId ||
		user.sessionId !== entry.sessionId || !user.accessToken) return null;
	return user;
};

// A stored choice is not a playback decision. Callers must still validate the live session.
const matchesGrant = (entry, grant, jellyfinServerId) => {
	return Boolean(grant && grant.version === 1 && grant.permission === permission &&
		validJellyfinServerId(jellyfinServerId) && grant.jellyfinServerId === jellyfinServerId &&
		grant.serverId === entry.serverId && grant.userId === entry.userId && grant.sessionId === entry.sessionId &&
		Number.isSafeInteger(grant.grantedAt) && grant.grantedAt > 0);
};

export const hasHomeAuthorization = (entry, jellyfinServerId) =>
	matchesGrant(entry, findUser(readServers(), entry)?.homeAuthorization, jellyfinServerId);

// Settings can revoke saved permissions on other servers without connecting to them.
export const readHomePermissions = (entries) => {
	const servers = readServers();
	if (!servers) return null;
	return entries.map((entry) => {
		const grant = findUser(servers, entry)?.homeAuthorization;
		return matchesGrant(entry, grant, grant?.jellyfinServerId);
	});
};

export const revokeHomeAuthorization = (entry) => {
	const servers = readServers();
	const user = findUser(servers, entry);
	if (!user) {
		if (!servers) invalidateAuthorization(entry?.sessionId);
		return false;
	}
	invalidateAuthorization(user.sessionId);
	delete user.homeAuthorization;
	return saveServers(servers);
};

export const revokeAllHomeAuthorizations = () => {
	const servers = readServers();
	invalidateAuthorization();
	if (!servers) { blockAllAuthorizations(); return false; }
	for (const server of Object.values(servers)) {
		for (const user of Object.values(server.users)) {
			invalidateAuthorization(user.sessionId);
			delete user.homeAuthorization;
		}
	}
	return saveServers(servers);
};

export const expireActiveHomeAuthorization = (runtime) => {
	if (!runtime.userId || !runtime.accessToken || typeof runtime.serverUrl !== 'string') return;
	invalidateAuthorization();
	const servers = readServers();
	if (!servers) {
		blockAllAuthorizations();
		return;
	}
	for (const server of Object.values(servers)) {
		const user = server.users[runtime.userId];
		if (user?.accessToken === runtime.accessToken && user.homeAuthorization &&
			typeof server.url === 'string' && server.url.replace(/\/+$/, '') === runtime.serverUrl.replace(/\/+$/, '')) {
			revokeHomeAuthorization({serverId: server.id, url: server.url, userId: runtime.userId, sessionId: user.sessionId});
		}
	}
};

export const saveVerifiedGrant = (entry, jellyfinServerId, identity) => {
	const servers = readServers();
	const user = findUser(servers, entry);
	if (!user || !validJellyfinServerId(jellyfinServerId) ||
		user.accessToken !== identity.accessToken || user.userId !== identity.userId) return false;
	user.homeAuthorization = {
		version: 1, permission, jellyfinServerId, serverId: entry.serverId,
		userId: entry.userId, sessionId: user.sessionId, grantedAt: Date.now()
	};
	if (saveServers(servers)) return true;
	invalidateAuthorization(user.sessionId);
	return false;
};
