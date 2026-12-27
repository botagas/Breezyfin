import {sessionAuthorizationRevision} from '../savedSessionStore';
import {hasHomeAuthorization, saveVerifiedGrant} from '../homeAuthorizationStore';
import {pairedHome, setPairedHome, verifyHomeData} from '../homeSwitchPolicy';
import {inspectSavedProfile, savedProfileCurrent} from './savedProfile';
import {normalizeJellyfinGuid} from '../../utils/jellyfinGuid';
import {isRuntimeSessionIdentityCurrent} from '../../utils/savedSessionIdentity';

// Keep consent in memory across the deliberate visit to Home. Only an authenticated
// receipt for the exact saved subset can finish it, before the original expiry.
export const stageLinkedPermissions = ({request, service, identity, publicKey, approved, revisions}) => {
	const pin = pairedHome();
	const unchanged = (entry) => revisions.get(entry) === sessionAuthorizationRevision(entry.sessionId);
	let used = false;
	return async (receipt, signal, current) => {
		const valid = () => current() && !signal.aborted && Date.now() < request.expiresAt &&
			pairedHome() === pin &&
			isRuntimeSessionIdentityCurrent(identity, service);
		if (used || !valid() || (pin && pin !== publicKey) || receipt.linkId !== request.requestId ||
			receipt.serverId !== request.serverId || receipt.expiresAt !== request.expiresAt) return [];
		used = true;
		const {requestId, linkId, serverId, expiresAt, slots, signature} = receipt;
		const targets = slots.map((slot) => approved.get(slot));
		if (targets.some((entry) => !entry)) return [];
		const pairs = targets.map((entry, i) => [slots[i], normalizeJellyfinGuid(entry.userId)]);
		const data = [3, 'profilesSaved', requestId, linkId, serverId, expiresAt, pairs];
		if (!await verifyHomeData(publicKey, signature, data) || !valid()) return [];
		const info = await service.getPublicServerInfo();
		if (!valid() || normalizeJellyfinGuid(info?.Id) !== serverId) return [];
		const checked = await Promise.all(targets.map(async (entry) => {
			if (!unchanged(entry) || !savedProfileCurrent(entry, signal)) return false;
			const result = await inspectSavedProfile(entry, signal);
			return !result.error;
		}));
		if (!valid()) return [];
		const ready = targets.map((entry, i) => checked[i] && unchanged(entry) && savedProfileCurrent(entry, signal));
		if (!ready.some(Boolean) || (!pin && !setPairedHome(publicKey))) return [];
		return slots.filter((slot, i) => {
			const entry = targets[i];
			return ready[i] && (hasHomeAuthorization(entry, serverId) || saveVerifiedGrant(entry, serverId, entry));
		});
	};
};
