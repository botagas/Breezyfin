import {normalizeJellyfinGuid} from '../../utils/jellyfinGuid';
import serverManager from '../serverManager';
import {authorizationRevision} from '../savedSessionStore';
import {saveVerifiedGrant, validJellyfinServerId} from '../homeAuthorizationStore';
import {captureRuntimeSessionIdentity, isRuntimeSessionIdentityCurrent} from '../../utils/savedSessionIdentity';
import {inspectSavedProfile, profileAddress} from './savedProfile';

export {hasHomeAuthorization, revokeHomeAuthorization, revokeAllHomeAuthorizations} from '../homeAuthorizationStore';

// Only after explicit consent and activation. Never use a launch-supplied server address.
export const grantHomeAuthorization = async (service, entry, jellyfinServerId, signal, ownsRequest = () => true) => {
	if (!validJellyfinServerId(jellyfinServerId) || !entry?.sessionId || !signal || signal.aborted) return false;
	const revision = authorizationRevision();
	const identity = captureRuntimeSessionIdentity(service);
	if (!identity || identity.userId !== entry.userId) return false;
	const current = () => !signal.aborted && ownsRequest() && revision === authorizationRevision() &&
		isRuntimeSessionIdentityCurrent(identity, service);
	try {
		const saved = serverManager.listServers().find((item) => item.isActive && item.serverId === entry.serverId &&
			item.sessionId === entry.sessionId && item.userId === identity.userId && item.accessToken === identity.accessToken &&
			profileAddress(item.url) === identity.serverUrl);
		if (!saved) return false;
		const info = await service.getPublicServerInfo();
		if (!current() || normalizeJellyfinGuid(info?.Id) !== jellyfinServerId) return false;
		const verified = await inspectSavedProfile(saved, signal);
		if (!current() || verified.error) return false;
		const active = serverManager.getActiveServer();
		if (active?.id !== saved.serverId || active.activeUser.sessionId !== saved.sessionId ||
			active.activeUser.userId !== saved.userId) return false;
		return saveVerifiedGrant(saved, jellyfinServerId, identity);
	} catch {
		return false;
	}
};
