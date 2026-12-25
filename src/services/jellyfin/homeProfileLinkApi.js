import serverManager from '../serverManager';
import {profileId as normalize, profileAddress as address, inspectSavedProfile, savedProfileCurrent} from './savedProfile';
import {approveHomeCode} from './quickConnectApi';

// Credentials stay in this closure. The view receives presentation data and opaque selection keys.
export const prepareProfileAccounts = async (serverUrl, signal) => {
	const url = address(serverUrl);
	const selected = new Map();
	const accounts = [];
	const unchanged = (entry) => savedProfileCurrent(entry, signal);
	const inspect = async (entry) => {
		const key = normalize(entry.userId);
		if (!/^[a-f0-9]{32}$/.test(key) || selected.has(key)) return;
		const card = {key, name: entry.username, active: entry.isActive, error: 'Could not verify'};
		selected.set(key, entry);
		accounts.push(card);
		Object.assign(card, await inspectSavedProfile(entry, signal));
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
