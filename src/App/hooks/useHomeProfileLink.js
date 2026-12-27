import {homeFingerprint, pairedHome} from '../../services/homeSwitchPolicy';
import {getHomePairingKey} from '../utils/homePlaybackIntent';
import {authorizeProfileBatch} from '../utils/authorizeProfileBatch';
import {useCallback, useEffect, useRef} from 'react';
import jellyfinService from '../../services/jellyfinService';
import {captureRuntimeSessionIdentity, isRuntimeSessionIdentityCurrent} from '../../utils/savedSessionIdentity';
import {linkId, returnToHome} from '../utils/homeProfileLink';

export const useHomeProfileLink = ({inbox, request, ready, player, setNotice, cancel, sessionKey, visibilityRevision}) => {
	const panelBack = useRef(null);
	const registerBackHandler = useCallback((handler) => { panelBack.current = handler; }, []);
	const operation = useRef(null);
	const admitted = useRef(null);
	const pending = useRef(null);
	const clearPending = useCallback(() => {
		clearTimeout(pending.current?.timer);
		pending.current = null;
	}, []);
	useEffect(() => clearPending, [clearPending]);
	const dismiss = useCallback((fromPanel = false) => {
		const link = inbox.getSnapshot().request;
		if (!fromPanel && link?.slots && panelBack.current) {
			panelBack.current();
			return;
		}
		const canReturn = (link?.action === 'authorizeProfile' || link?.slots) && !document.hidden;
		operation.current?.abort();
		cancel();
		if (canReturn) {
			returnToHome(link).catch(() => {
				if (!inbox.getSnapshot().request) setNotice({message: 'Press Home to return to the launcher.'});
			});
		}
	}, [inbox, cancel, setNotice]);

	useEffect(() => {
		if (request && request.action !== 'profilesSaved') clearPending();
		if ((request?.action !== 'authorizeProfile' && !request?.slots) || !ready || document.hidden) return undefined;
		if (admitted.current?.request === request && admitted.current.key !== sessionKey) {
			cancel();
			return undefined;
		}
		admitted.current = {request, key: sessionKey};
		const controller = new AbortController();
		operation.current = controller;
		const identity = captureRuntimeSessionIdentity(jellyfinService);
		const current = () => !controller.signal.aborted && !document.hidden && inbox.getSnapshot().request === request;
		const valid = () => current() && Date.now() < request.expiresAt && isRuntimeSessionIdentityCurrent(identity, jellyfinService);
		const fail = (message) => {
			if (current()) setNotice({message});
		};
		const timeout = setTimeout(() => {
			fail('Profile link expired. Start again in Home.');
			controller.abort();
		}, Math.max(0, request.expiresAt - Date.now()));
		let submitted = false;
		const approve = async () => {
			if (submitted || !valid()) return;
			submitted = true;
			setNotice({message: 'Linking to Home…', loading: true});
			try {
				const approved = await jellyfinService.approveHomeCode(identity, request.code, controller.signal);
				if (!approved || !valid()) {
					fail('Approval failed. Start again in Home.');
					return;
				}
				await returnToHome(request, linkId(identity.userId));
				if (current()) cancel();
			} catch { fail('Could not complete the link. Return to Home and try again.'); }
		};
		const inspect = async () => {
			if (request.action === 'profilesSaved') {
				const finish = pending.current?.finish;
				clearPending();
				setNotice({message: 'Checking playback permissions…', loading: true});
				let slots = [];
				try {
					if (finish && !player && valid()) slots = await finish(request, controller.signal, valid);
				} catch { /* Saved Home profiles remain usable without permissions. */ }
				if (current()) {
					try { await returnToHome(request, slots); if (current()) cancel(); }
					catch { fail('Check playback permissions in Settings → Integrations.'); }
				}
				return;
			}
			if (player || !identity) {
				fail('Stop playback and sign in to the desired Breezyfin account before linking. Then retry in Home.');
				return;
			}
			setNotice({message: 'Checking your Breezyfin account…', loading: true});
			try {
				const server = await jellyfinService.getPublicServerInfo();
				if (!valid()) return;
				if (linkId(server?.Id) !== request.serverId) {
					fail('Choose the same Jellyfin server in both apps and retry.');
					return;
				}
				if (request.slots) {
					const batch = await jellyfinService.prepareProfileAccounts(controller.signal);
					if (!valid()) return;
					const publicKey = request.version === 3 ? await getHomePairingKey() : null;
					const pin = pairedHome();
					const code = await homeFingerprint(publicKey).catch(() => '');
					const pairing = code && (!pin || pin === publicKey) ? {code, paired: Boolean(pin)} : null;
					if (!valid()) return;
					let stop = false;
					const submit = async (keys, progress, consent = false) => {
						if (submitted || !valid()) return;
						submitted = true;
						try {
							const results = await authorizeProfileBatch({...batch, keys, slots: request.slots, valid, progress, stopped: () => stop});
							if (!valid() || !results) return;
							if (request.version === 3) {
								const optedIn = consent === true && pairing && pin === pairedHome();
								for (const result of results) {
									if (!result.userId) continue;
									const allowed = pairing?.paired && pin === pairedHome() && batch.allowed(result.userId, request.serverId);
									result.switching = allowed ? 'automatic' : optedIn ? 'pending' : 'ask';
								}
								if (results.some((r) => r.switching === 'pending')) {
									pending.current = {
										finish: batch.stage({service: jellyfinService, identity, request, publicKey}, results),
										timer: setTimeout(clearPending, request.expiresAt - Date.now())
									};
								}
							}
							await returnToHome(request, results);
							if (current()) cancel();
						} catch { fail('Could not return the linked profiles. Retry in Home.'); }
					};
					setNotice({batch: {pairing, supportsSwitching: request.version === 3, accounts: batch.accounts, registerBackHandler, dismiss: () => dismiss(true), slots: request.slots, submit, stop: () => { stop = true; },
						host: new URL(identity.serverUrl).host, id: request.requestId}});
					return;
				}
				const user = await jellyfinService.getHomeLinkUser(controller.signal);
				if (!valid()) return;
				if (!user?.Name || !/^[a-f0-9]{32}$/.test(linkId(user.Id)) || linkId(user.Id) !== linkId(identity.userId)) {
					fail('Sign in again before linking this account.');
					return;
				}
				setNotice({message: 'Link ' + user.Name + ' on ' + new URL(identity.serverUrl).host +
					' to Home? Approve only if you started this request in Home and saw code ' + request.code +
					'. Anyone with the remote can use this account in Home.', approve});
			} catch { fail('Could not verify the account. Retry in Home.'); }
		};
		inspect();
		return () => { controller.abort(); clearTimeout(timeout); };
	}, [inbox, request, ready, player, sessionKey, visibilityRevision, setNotice, cancel, registerBackHandler, dismiss, clearPending]);
	return dismiss;
};
