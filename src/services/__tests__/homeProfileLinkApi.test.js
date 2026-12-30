import serverManager from '../serverManager';
import {prepareProfileAccounts} from '../jellyfin/homeProfileLinkApi';

const originalFetch = global.fetch;
afterEach(() => {
	global.fetch = originalFetch;
	localStorage.clear();
});
it('validates saved accounts in isolation and refuses changed or expired sessions', async () => {
	const server = 'https://local.test';
	const add = (i, url = server) => serverManager.addServer({serverUrl: url, userId: String(i).repeat(32), username: 'Test' + i, accessToken: 'local-' + i});
	const current = add(1);
	serverManager.setActiveServer(current.serverId, current.userId);
	const other = add(2);
	add(3);
	add(4, 'https://other.test');
	global.fetch = jest.fn(async (url, opts) => {
		const id = opts.headers.Authorization.match(/local-(\d)/)[1];
		return {ok: id !== '3', status: id === '3' ? 401 : 200,
			json: async () => url.endsWith('/Users/Me') ? {Name: 'Test' + id, Id: id.repeat(32)} : true};
	});
	const {accounts, approve} = await prepareProfileAccounts(server, new AbortController().signal);
	expect(accounts).toHaveLength(3);
	expect(JSON.stringify(accounts)).not.toContain('local-');
	expect(accounts.find((a) => a.name === 'Test3').error).toBe('Sign in again');
	expect(await approve(other.userId, '123456')).toBe(true);
	expect(global.fetch.mock.calls[3][1].headers.Authorization).toContain('local-2');
	serverManager.removeUser(other.serverId, other.userId);
	expect(await approve(other.userId, '123456')).toBe(false);
	expect(global.fetch).toHaveBeenCalledTimes(4);
	expect(serverManager.getActiveServer().activeUser.userId).toBe(current.userId);
});
