import serverManager from '../serverManager';
import {grantHomeAuthorization, hasHomeAuthorization, revokeHomeAuthorization, revokeAllHomeAuthorizations} from '../jellyfin/homeAuthorization';
import {expireActiveHomeAuthorization} from '../homeAuthorizationStore';
import {inspectSavedProfile} from '../jellyfin/savedProfile';
import {logoutSession, switchUserSession} from '../jellyfin/sessionApi';
import {wipeAllAppCache} from '../../utils/cacheMaintenance';

const serverUrl = 'https://server.example.test';
const server = 'a'.repeat(32);
const userId = '1'.repeat(32);
const other = '2'.repeat(32);
const key = 'breezyfin_servers';
const original = global.fetch;
const add = (id = userId, url = serverUrl) => {
	const saved = serverManager.addServer({serverUrl: url, userId: id, accessToken: 'test-' + id});
	serverManager.setActiveServer(saved.serverId, id);
	return serverManager.listServers().find((item) => item.isActive);
};
const runtime = (entry) => ({
	serverUrl: entry.url, userId: entry.userId, accessToken: entry.accessToken, sessionGeneration: 1,
	getPublicServerInfo: async () => ({Id: server})
});
const grant = (entry, service = runtime(entry), signal = new AbortController().signal) =>
	grantHomeAuthorization(service, entry, server, signal);
const allowed = (entry) => hasHomeAuthorization(entry, server);
const edit = (entry, fn) => {
	const data = JSON.parse(localStorage.getItem(key));
	fn(data[entry.serverId].users[entry.userId]);
	localStorage.setItem(key, JSON.stringify(data));
};

beforeEach(() => {
	global.fetch = jest.fn(async () => ({ok: true, json: async () => ({Id: serverManager.getActiveServer().activeUser.userId, Name: 'Viewer'})}));
});
afterEach(() => {
	jest.restoreAllMocks();
	global.fetch = original;
	localStorage.clear();
});

it('migrates old sign-ins without inheriting consent and preserves the identifier across reloads', () => {
	const entry = add();
	edit(entry, (user) => { delete user.sessionId; user.homeAuthorization = {version: 1}; });
	const migrated = serverManager.listServers()[0];
	expect(migrated.sessionId).toBeTruthy();
	expect(migrated.accessToken).toBe(entry.accessToken);
	expect(migrated.isActive).toBe(true);
	expect(allowed(migrated)).toBe(false);
	expect(serverManager.getActiveServer().activeUser.homeAuthorization).toBeUndefined();
	expect(serverManager.listServers()[0].sessionId).toBe(migrated.sessionId);
});

it('persists only local consent metadata and survives switching, metadata edits and keep-login wipes', async () => {
	const a = add();
	expect(await grant(a)).toBe(true);
	const stored = serverManager.getActiveServer().activeUser.homeAuthorization;
	expect(JSON.stringify(stored)).not.toContain(a.accessToken);
	expect(stored.sessionId).toBe(a.sessionId);
	switchUserSession(runtime(a));
	const b = add(other);
	expect(allowed(b)).toBe(false);
	expect(allowed(a)).toBe(true);
	expect(hasHomeAuthorization(a, 'c'.repeat(32))).toBe(false);
	expect(await grant(a)).toBe(false);
	serverManager.updateUser(a.serverId, userId, {username: 'Renamed', avatarTag: 'new', homeAuthorization: null});
	await wipeAllAppCache({preserveLocalStorageKeys: [key]});
	jest.isolateModules(() => {
		const registry = require('../jellyfin/homeAuthorization');
		expect(registry.hasHomeAuthorization(a, server)).toBe(true);
	});
	await wipeAllAppCache();
	expect(allowed(a)).toBe(false);
});

it('isolates servers and profiles for single and bulk revocation', async () => {
	const a = add();
	await grant(a);
	const b = add(other);
	await grant(b);
	const c = add(userId, 'https://other.example.test');
	expect(allowed(c)).toBe(false);
	await grant(c);
	expect(revokeHomeAuthorization(a)).toBe(true);
	expect([a,b,c].map(allowed)).toEqual([false,true,true]);
	expect(revokeAllHomeAuthorizations()).toBe(true);
	expect([a,b,c].map(allowed)).toEqual([false,false,false]);
});

it.each(['reauthenticate','replace','remove','logout'])('discards grants on %s', async (operation) => {
	const a = add();
	await grant(a);
	if (operation === 'logout') logoutSession(runtime(a));
	if (operation === 'remove') serverManager.removeUser(a.serverId, a.userId);
	if (operation === 'replace') serverManager.updateUser(a.serverId, a.userId, {accessToken: 'replacement'});
	else add();
	const next = serverManager.listServers()[0];
	expect(next.sessionId).not.toBe(a.sessionId);
	expect(allowed(next)).toBe(false);
	expect(allowed(a)).toBe(false);
});

it('rejects mismatched server or user and cancels stale approvals', async () => {
	const a = add();
	const service = runtime(a);
	expect(await grant(a, {...service, getPublicServerInfo: async () => ({Id: other})})).toBe(false);
	expect(global.fetch).not.toHaveBeenCalled();
	global.fetch.mockResolvedValueOnce({ok: true, json: async () => ({Id: other, Name: 'Other'})});
	expect(await grant(a)).toBe(false);
	const pending = grant(a, service);
	service.sessionGeneration++;
	expect(await pending).toBe(false);
	const abort = new AbortController();
	const cancelled = grant(a, service, abort.signal);
	abort.abort();
	expect(await cancelled).toBe(false);
	for (const change of [() => revokeHomeAuthorization(a), revokeAllHomeAuthorizations, () => add()]) {
		const result = grant(a);
		await Promise.resolve();
		change();
		expect(await result).toBe(false);
	}
	expect(allowed(a)).toBe(false);
});

it('retains consent on transient failure and invalidates only the expired session', async () => {
	const a = add();
	await grant(a);
	const b = add(other);
	await grant(b);
	const inspect = () => inspectSavedProfile(a, new AbortController().signal);
	global.fetch.mockRejectedValueOnce(new Error('offline'));
	await inspect();
	expect(allowed(a)).toBe(true);
	global.fetch.mockResolvedValueOnce({ok:false, status:401});
	await inspect();
	expect(allowed(a)).toBe(false);
	expect(allowed(b)).toBe(true);
	expireActiveHomeAuthorization({...runtime(b), accessToken: 'old'});
	expect(allowed(b)).toBe(true);
	expireActiveHomeAuthorization(runtime(b));
	expect(allowed(b)).toBe(false);
});

it.each(['one','all'])('blocks failed revocations in memory and retries persistence for %s', async (scope) => {
	const a = add();
	const fail = () => jest.spyOn(Storage.prototype,'setItem').mockImplementation(() => { throw new Error('quota'); });
	const write = fail();
	expect(await grant(a)).toBe(false);
	write.mockRestore();
	expect(allowed(a)).toBe(false);
	await grant(a);
	const revoke = fail();
	expect(scope === 'one' ? revokeHomeAuthorization(a) : revokeAllHomeAuthorizations()).toBe(false);
	expect(allowed(a)).toBe(false);
	revoke.mockRestore();
	serverManager.updateUser(a.serverId, userId, {username: 'Viewer'});
	expect(serverManager.getActiveServer().activeUser.homeAuthorization).toBeUndefined();
});

it('fails closed on malformed grants or unreadable storage', async () => {
	const a = add();
	await grant(a);
	edit(a, (user) => { user.homeAuthorization.version = 2; });
	expect(allowed(a)).toBe(false);
	await grant(a);
	const read = jest.spyOn(Storage.prototype,'getItem').mockImplementation(() => {throw new Error('blocked');});
	expect(allowed(a)).toBe(false);
	expect(revokeAllHomeAuthorizations()).toBe(false);
	read.mockRestore();
	expect(allowed(a)).toBe(false);
	localStorage.setItem(key, '{');
	expect(await grant(a)).toBe(false);
	expect(revokeHomeAuthorization(a)).toBe(false);
	expect(localStorage.getItem(key)).toBe('{');
});

it('ignores a delayed expiry for a replaced login with the same token', async () => {
	const old = add();
	const next = add();
	expect(await grant(next)).toBe(true);
	global.fetch.mockResolvedValueOnce({ok: false, status: 403});
	await inspectSavedProfile(old, new AbortController().signal);
	expect(allowed(next)).toBe(true);
});

it('blocks a grant when the write succeeds but verification of the write fails', async () => {
	const entry = add();
	const write = Storage.prototype.setItem;
	let read;
	jest.spyOn(Storage.prototype, 'setItem').mockImplementation(function (name, value) {
		write.call(this, name, value);
		read = jest.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => { throw new Error('unavailable'); });
	});
	expect(await grant(entry)).toBe(false);
	read.mockRestore();
	expect(allowed(entry)).toBe(false);
});

it('keeps unmigrated accounts usable without enabling grants when storage is read-only', async () => {
	const entry = add();
	edit(entry, (user) => { delete user.sessionId; });
	jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
	const saved = serverManager.listServers()[0];
	expect(saved.sessionId).toBeUndefined();
	expect(serverManager.getActiveServer().activeUser.accessToken).toBe(entry.accessToken);
	expect(await grant(saved)).toBe(false);
	expect(await inspectSavedProfile(saved, new AbortController().signal)).toMatchObject({error: ''});
});
