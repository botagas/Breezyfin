import serverManager from '../serverManager';
import {buildTokenAuthHeaders} from '../../utils/auth';
import {approveHomeCode} from './quickConnectApi';

const normalize = (id) => String(id || '').replace(/-/g, '').toLowerCase();
const address = (url) => url.replace(/\/+$/, '');

// Credentials stay in this closure. The view receives presentation data and opaque selection keys.
export const prepareProfileAccounts = async (serverUrl, signal) => {
	const url = address(serverUrl);
	const selected = new Map();
	const accounts = [];
	const unchanged = (entry) => !signal.aborted && serverManager.listServers().some((saved) =>
		saved.serverId === entry.serverId && saved.userId === entry.userId &&
		saved.accessToken === entry.accessToken && address(saved.url) === url);
	const inspect = async (entry) => {
		const key = normalize(entry.userId);
		if (!/^[a-f0-9]{32}$/.test(key) || selected.has(key)) return;
		const card = {key, name: entry.username, active: entry.isActive, error: 'Could not verify'};
		selected.set(key, entry);
		accounts.push(card);
		if (!entry.accessToken) { card.error = 'Sign in again'; return; }
		try {
			const res = await fetch(url + '/Users/Me', {headers: buildTokenAuthHeaders(entry.accessToken), redirect: 'error', signal});
			if (res.status === 401 || res.status === 403) card.error = 'Sign in again';
			if (!res.ok) return;
			const user = await res.json();
			if (!unchanged(entry) || normalize(user.Id) !== key || !user.Name) return;
			card.name = user.Name;
			card.error = '';
			if (user.PrimaryImageTag) card.avatar = url + '/Users/' + key + '/Images/Primary?maxWidth=240&tag=' + encodeURIComponent(user.PrimaryImageTag);
		} catch { /* Leave unavailable accounts disabled. */ }
	};
	const entries = serverManager.listServers().filter((entry) => address(entry.url) === url);
	for (let i = 0; i < entries.length && !signal.aborted; i += 3) {
		await Promise.all(entries.slice(i, i + 3).map(inspect));
	}
	const approve = async (key, code) => {
		const entry = selected.get(key);
		if (!entry || !unchanged(entry) || !accounts.some((a) => a.key === key && !a.error)) return false;
		const ok = await approveHomeCode({serverUrl: url, accessToken: entry.accessToken}, code, signal);
		return ok && unchanged(entry);
	};
	return {accounts, approve};
};
