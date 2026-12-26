import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import Spotlight from '@enact/spotlight';
import {accountSwitchBlock} from '../../../App/utils/homeAccountPrompt';
import {checkHomeHelper} from '../../../App/utils/homePlaybackIntent';
import jellyfinService from '../../../services/jellyfinService';
import {readHomePermissions, revokeAllHomeAuthorizations, revokeHomeAuthorization} from '../../../services/homeAuthorizationStore';
import {normalizeJellyfinGuid} from '../../../utils/jellyfinGuid';
import {SETTINGS_DISCLOSURE_KEYS} from '../constants';

const key = SETTINGS_DISCLOSURE_KEYS.HOME_PERMISSION;

export const useHomePermissions = ({
	isActive, disclosures, openDisclosure, closeDisclosure, savedServers, serverInfo, refreshSavedServers, onSwitch, onReauthenticate
}) => {
	const [helper, setHelper] = useState('Checking…');
	const [choice, setChoice] = useState(null);
	const [expired, setExpired] = useState(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState('');
	const pending = useRef(null);
	const trigger = useRef(null);
	const open = Boolean(isActive && disclosures[key] && choice);
	const serverId = normalizeJellyfinGuid(serverInfo?.Id);
	const grants = readHomePermissions(savedServers);

	const stop = useCallback(() => {
		pending.current?.abort();
		pending.current = null;
	}, []);
	const close = useCallback(() => {
		stop();
		closeDisclosure(key);
	}, [closeDisclosure, stop]);
	useLayoutEffect(() => {
		if (!open) setBusy(false);
		return stop;
	}, [open, stop, isActive]);
	useEffect(() => {
		if (!isActive) { close(); return undefined; }
		let revision = 0;
		const check = () => {
			const checkId = ++revision;
			if (document.hidden) { close(); setMessage(''); return; }
			refreshSavedServers();
			checkHomeHelper().then((ok) => { if (revision === checkId) setHelper(ok ? 'Connected' : 'Unavailable'); });
		};
		check();
		document.addEventListener('visibilitychange', check);
		return () => {
			revision++;
			document.removeEventListener('visibilitychange', check);
		};
	}, [close, isActive, refreshSavedServers]);

	const switchProfile = useCallback(async (event) => {
		if (pending.current || document.hidden || !isActive) return;
		const {index, serverKey} = event.currentTarget.dataset;
		const entry = savedServers[index];
		const blocked = accountSwitchBlock(jellyfinService, 'settings');
		if (blocked) { setMessage(blocked); return; }
		if (expired === entry.sessionId) { onReauthenticate(serverKey); return; }
		const controller = new AbortController();
		pending.current = controller;
		const generation = jellyfinService.sessionGeneration;
		setMessage('Checking the saved sign-in…');
		const result = await jellyfinService.inspectSavedProfile(entry, controller.signal);
		if (controller.signal.aborted) return;
		pending.current = null;
		if (document.hidden || generation !== jellyfinService.sessionGeneration) { setMessage(''); return; }
		if (result.error === 'Sign in again') {
			setExpired(entry.sessionId);
			setMessage('Sign in again before allowing this account.');
			return;
		}
		const conflict = accountSwitchBlock(jellyfinService, 'settings');
		if (conflict || result.error) {
			setMessage(conflict || 'Could not verify the saved account. Try again.');
			return;
		}
		setMessage('');
		onSwitch(entry);
	}, [expired, isActive, onReauthenticate, onSwitch, savedServers]);
	const ask = useCallback((event) => {
		stop();
		const {index, operation} = event.currentTarget.dataset;
		const entry = savedServers[index];
		if (!entry && operation !== 'all') return;
		trigger.current = event.currentTarget;
		setChoice({operation, entry, serverId});
		setMessage('');
		openDisclosure(key);
	}, [savedServers, serverId, openDisclosure, stop]);
	const restore = useCallback(() => {
		if (isActive && !document.hidden && trigger.current?.isConnected) Spotlight.focus(trigger.current);
		trigger.current = null;
	}, [isActive]);
	const confirm = useCallback(async () => {
		if (!open || pending.current || document.hidden) return;
		const controller = new AbortController();
		pending.current = controller;
		const {operation, entry} = choice;
		const granting = operation === 'allow';
		setBusy(true);
		const ok = granting ?
			await jellyfinService.grantHomeAuthorization(entry, choice.serverId, controller.signal) :
			operation === 'all' ? revokeAllHomeAuthorizations() : revokeHomeAuthorization(entry);
		if (controller.signal.aborted) return;
		if (ok) {
			setMessage(granting ? 'Permission saved. Automatic switching is still off.' : 'Permission revoked.');
		} else {
			setMessage(granting ? 'Permission was not saved. Check your connection and sign in again if needed.' :
				'Could not save revocation. Retry Revoke all before restarting Breezyfin.');
		}
		close();
		refreshSavedServers();
	}, [choice, close, open, refreshSavedServers]);

	return {expired, helper, grants, serverId, switchProfile, ask, open, close, confirm, busy, choice, message, restore};
};
