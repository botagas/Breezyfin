import {grantHomeAuthorization, hasHomeAuthorization} from './homeAuthorization';
import serverManager from '../serverManager';
import {getSavedSessionKey} from '../../utils/savedSessionIdentity';
import {inspectSavedProfile, profileAddress, profileAvatar, profileId, savedProfileCurrent} from './savedProfile';

const lookup = (identity, userId) => {
	const entries = serverManager.listServers().filter((entry) => profileAddress(entry.url) === identity.serverUrl);
	const current = entries.find((entry) => entry.isActive && entry.userId === identity.userId && entry.accessToken === identity.accessToken);
	const matches = entries.filter((entry) => profileId(entry.userId) === userId);
	return {current, target: matches.length === 1 && matches[0].serverId === current?.serverId ? matches[0] : null};
};

export const resolvePlaybackAccount = (identity, userId) => {
	const {current, target} = lookup(identity, userId);
	if (!current || !target) return null;
	const stillSaved = (signal) => {
		const saved = lookup(identity, userId);
		return saved.current?.serverId === current.serverId && saved.target?.userId === target.userId &&
			savedProfileCurrent(target, signal);
	};
	return {
		authorizationSaved: (serverId) => hasHomeAuthorization(target, serverId),
		grant: (service, serverId, signal, ownsRequest) => grantHomeAuthorization(service, target, serverId, signal, ownsRequest),
		current: {name: current.username, avatar: profileAvatar(current, current.avatarTag)},
		reauthenticationKey: getSavedSessionKey(target),
		inspect: async (signal) => {
			if (!stillSaved(signal)) return {error: 'Account changed'};
			const result = await inspectSavedProfile(target, signal);
			return stillSaved(signal) ? result : {error: 'Account changed'};
		},
		activate: (service, signal) => {
			if (!stillSaved(signal)) return false;
			try {
				if (service.setActiveServer(target.serverId, target.userId) && service.userId === target.userId &&
					service.accessToken === target.accessToken && profileAddress(service.serverUrl) === identity.serverUrl) return true;
			} catch { /* Restore the previous session if activation failed after updating storage. */ }
			service.setActiveServer(current.serverId, current.userId);
			return false;
		}
	};
};
