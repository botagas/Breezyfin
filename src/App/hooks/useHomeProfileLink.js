import {useCallback, useEffect, useRef} from 'react';
import jellyfinService from '../../services/jellyfinService';
import {captureRuntimeSessionIdentity, isRuntimeSessionIdentityCurrent} from '../../utils/savedSessionIdentity';
import {linkId, returnToHome} from '../utils/homeProfileLink';

export const useHomeProfileLink = ({inbox, request, ready, player, setNotice, cancel, sessionKey, visibilityRevision}) => {
	const operation = useRef(null);
	const admitted = useRef(null);
	const dismiss = useCallback(() => {
		const link = inbox.getSnapshot().request;
		const canReturn = link?.action === 'authorizeProfile' && !document.hidden;
		operation.current?.abort();
		cancel();
		if (canReturn) {
			returnToHome(link).catch(() => {
				if (!inbox.getSnapshot().request) setNotice({message: 'Press Home to return to the launcher.'});
			});
		}
	}, [inbox, cancel, setNotice]);

	useEffect(() => {
		if (request?.action !== 'authorizeProfile' || !ready || document.hidden) return undefined;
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
	}, [inbox, request, ready, player, sessionKey, visibilityRevision, setNotice, cancel]);
	return dismiss;
};
