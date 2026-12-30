const SERVERS_KEY = 'breezyfin_servers';
const blocked = new Set();
let blockAll = false;
let revision = 0;
let globalRevision = 0;
const sessionRevisions = new Map();
export const sessionAuthorizationRevision = (id) => Math.max(globalRevision, sessionRevisions.get(id) || 0);
let sequence = 0;

export const authorizationRevision = () => revision;
export const invalidateAuthorization = (sessionId) => {
	revision += 1;
	if (sessionId) {
		blocked.add(sessionId);
		sessionRevisions.set(sessionId, revision);
		if (sessionRevisions.size > 128) {
			globalRevision = revision;
			sessionRevisions.clear();
		}
	} else {
		globalRevision = revision;
		sessionRevisions.clear();
	}
};

export const blockAllAuthorizations = () => {
	blockAll = true;
	invalidateAuthorization();
};

export const newSessionId = () => {
	const provider = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
	if (provider?.getRandomValues) {
		return Array.from(provider.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
	}
	// Local identity only. A replacement user record never inherits a grant.
	return 'local-' + Date.now() + '-' + (++sequence);
};

export const validSessionId = (id) => typeof id === 'string' && /^(?:[a-f0-9]{32}|local-\d+-\d+)$/.test(id);

const record = (value) => value && typeof value === 'object' && !Array.isArray(value);

export const saveServers = (servers) => {
	try {
		const serialized = JSON.stringify(servers);
		localStorage.setItem(SERVERS_KEY, serialized);
		if (localStorage.getItem(SERVERS_KEY) !== serialized) return false;
		blocked.clear();
		blockAll = false;
		return true;
	} catch {
		return false;
	}
};

export const readServers = () => {
	try {
		const raw = localStorage.getItem(SERVERS_KEY);
		const servers = raw === null ? {} : JSON.parse(raw);
		if (!record(servers)) return null;
		const migrated = [];
		for (const server of Object.values(servers)) {
			if (!record(server?.users)) return null;
			for (const user of Object.values(server.users)) {
				if (!record(user)) return null;
				if (!validSessionId(user.sessionId)) {
					user.sessionId = newSessionId();
					delete user.homeAuthorization;
					migrated.push(user);
				}
				// Failed revocations must also survive unrelated writes in this runtime.
				if (blockAll || blocked.has(user.sessionId)) delete user.homeAuthorization;
			}
		}
		// A read-only installation can still browse and confirm a legacy login.
		if (migrated.length && !saveServers(servers)) {
			for (const user of migrated) delete user.sessionId;
		}
		return servers;
	} catch {
		return null;
	}
};
