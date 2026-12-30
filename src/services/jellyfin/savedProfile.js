import {revokeHomeAuthorization} from '../homeAuthorizationStore';
import serverManager from '../serverManager';
import {buildTokenAuthHeaders} from '../../utils/auth';

export const profileId = (id) => String(id || '').replace(/-/g, '').toLowerCase();
export const profileAddress = (url) => url.replace(/\/+$/, '');

export const savedProfileCurrent = (entry, signal) => !signal.aborted && serverManager.listServers().some((saved) =>
	saved.serverId === entry.serverId && saved.userId === entry.userId &&
	saved.sessionId === entry.sessionId && saved.accessToken === entry.accessToken && profileAddress(saved.url) === profileAddress(entry.url));

export const profileAvatar = (entry, tag) => tag ?
	profileAddress(entry.url) + '/Users/' + profileId(entry.userId) + '/Images/Primary?maxWidth=240&tag=' + encodeURIComponent(tag) : null;

// Never activate a candidate or send its credentials to a launch-supplied address.
export const inspectSavedProfile = async (entry, signal) => {
	if (!entry.accessToken) return {error: 'Sign in again'};
	const unavailable = {error: 'Could not verify'};
	const controller = new AbortController();
	const abort = () => controller.abort();
	if (signal.aborted) return unavailable;
	signal.addEventListener('abort', abort);
	const timeout = setTimeout(abort, 10000);
	try {
		const res = await fetch(profileAddress(entry.url) + '/Users/Me', {
			headers: buildTokenAuthHeaders(entry.accessToken), redirect: 'error', signal: controller.signal
		});
		if (res.status === 401 || res.status === 403) {
			if (!signal.aborted && entry.sessionId) revokeHomeAuthorization(entry);
			return {error: 'Sign in again'};
		}
		if (!res.ok) return unavailable;
		const user = await res.json();
		if (!savedProfileCurrent(entry, signal) || profileId(user.Id) !== profileId(entry.userId) || !user.Name) return unavailable;
		return {name: user.Name, error: '', avatar: profileAvatar(entry, user.PrimaryImageTag)};
	} catch { return unavailable; } finally {
		clearTimeout(timeout);
		signal.removeEventListener('abort', abort);
	}
};
