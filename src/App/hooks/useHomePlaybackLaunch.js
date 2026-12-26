import {requireHomeConfirmation} from '../../services/homeSwitchPolicy';
import {consumePlaybackIntent} from '../utils/homePlaybackIntent';
import {useCallback, useEffect, useRef, useState, useSyncExternalStore} from 'react';
import jellyfinService from '../../services/jellyfinService';
import {captureRuntimeSessionIdentity, isRuntimeSessionIdentityCurrent} from '../../utils/savedSessionIdentity';
import {useHomeProfileLink} from './useHomeProfileLink';
import {accountSwitchBlock, createHomeAccountPrompt} from '../utils/homeAccountPrompt';
import {homeLaunchInbox} from '../utils/homeLaunch';

const runtimeKey = () => `${jellyfinService.sessionGeneration}:${jellyfinService.serverUrl}:${jellyfinService.userId}`;

export const useHomePlaybackLaunch = ({
	authenticated, restoring, currentView, selectedItem, crashRecoveryPending,
	onPrepare, onPlay, onChooseAccount, onSwitched, onRevealPlayer, onWake,
	inbox = homeLaunchInbox
}) => {
	const {request, error} = useSyncExternalStore(inbox.subscribe, inbox.getSnapshot, inbox.getSnapshot);
	const [notice, setNotice] = useState(null);
	const [verified, setVerified] = useState(null);
	const [prepared, setPrepared] = useState(null);
	const [noticeHiddenRevision, setNoticeHiddenRevision] = useState(0);
	const [admissionRevision, setAdmissionRevision] = useState(0);
	const noticeVisible = useRef(false);
	const waitingForForeground = useRef(false);
	const generation = useRef(0);
	const choosingAccount = useRef(null);
	const pendingConsent = useRef(null);
	const admittedSession = useRef(null);
	const latest = useRef(null);
	const sessionKey = runtimeKey();
	latest.current = {request, currentView, selectedItem, onPrepare, onPlay, onChooseAccount, onSwitched, onRevealPlayer, onWake};
	const noticeShown = useCallback(() => { noticeVisible.current = true; }, []);
	const noticeHidden = useCallback(() => {
		noticeVisible.current = false;
		setNoticeHiddenRevision((value) => value + 1);
	}, []);
	const cancel = useCallback(() => {
		generation.current += 1;
		setPrepared(null);
		setNotice(null);
		pendingConsent.current = null;
		choosingAccount.current = null;
		waitingForForeground.current = false;
		inbox.clear();
	}, [inbox]);
	const linking = request?.action === 'authorizeProfile' || request?.action === 'authorizeProfiles';
	const dismissLink = useHomeProfileLink({
		inbox, request, ready: !restoring && !crashRecoveryPending, visibilityRevision: admissionRevision,
		player: currentView === 'player' || !authenticated, setNotice, cancel, sessionKey
	});
	const chooseAccount = useCallback((options = {}) => {
		if (!request || inbox.getSnapshot().request !== request || document.hidden) return;
		if (authenticated) {
			const message = accountSwitchBlock(jellyfinService, latest.current.currentView);
			if (message) { setNotice({message}); return; }
		}
		requireHomeConfirmation(request);
		if (options.hideOnly) choosingAccount.current = request;
		if (choosingAccount.current !== request) return;
		setNotice(null);
		if (options.hideOnly) return;
		latest.current.onChooseAccount(options.reauthenticationKey);
	}, [authenticated, inbox, request]);
	useEffect(() => {
		if (!request) { setVerified(null); setNotice(error ? {message: error} : null); return undefined; }
		if (crashRecoveryPending) { cancel(); return undefined; }
		if (document.hidden) { waitingForForeground.current = true; setNotice(null); return undefined; }
		latest.current.onWake?.();
		if (restoring || linking) return undefined;
		if (admittedSession.current?.request === request && admittedSession.current.key !== sessionKey && choosingAccount.current !== request) {
			cancel();
			return undefined;
		}
		admittedSession.current = {request, key: sessionKey};
		if (pendingConsent.current?.request !== request) pendingConsent.current = null;
		const token = ++generation.current;
		if (verified !== request) {
			let disposed = false;
			setNotice({message: 'Verifying the Home request…', loading: true});
			consumePlaybackIntent(request).then((accepted) => {
				if (disposed || inbox.getSnapshot().request !== request || generation.current !== token) return;
				if (document.hidden) { cancel(); return; }
				if (!accepted) {
					inbox.reject('Could not verify this playback request. Select the item again in Breezyfin Home.');
					return;
				}
				setVerified(request);
			});
			return () => { disposed = true; };
		}
		if (!authenticated) {
			requireHomeConfirmation(request);
			if (choosingAccount.current !== request) setNotice({title: 'Sign in to play', message: `Sign in with the account you used in Home on ${request.serverUrl} to continue playback.`, account: true, label: 'Sign in'});
			return undefined;
		}
		choosingAccount.current = null;
		const identity = captureRuntimeSessionIdentity(jellyfinService);
		const ownsRequest = () => generation.current === token && inbox.getSnapshot().request === request;
		const current = () => ownsRequest() &&
			!document.hidden && isRuntimeSessionIdentityCurrent(identity, jellyfinService);
		const admitCompletion = () => {
			if (!ownsRequest()) return false;
			if (current()) return true;
			cancel();
			return false;
		};
		const controller = new AbortController();
		const {blocked, retry, prompt} = createHomeAccountPrompt({
			service: jellyfinService, identity, request, signal: controller.signal, current: admitCompletion,
			getView: () => latest.current.currentView, show: setNotice, retry: () => { requireHomeConfirmation(request); setAdmissionRevision((value) => value + 1); },
			reject: inbox.reject, onRestoreFailed: () => latest.current.onChooseAccount(),
			onSwitched: (grant) => {
				pendingConsent.current = grant ? {request, grant} : null;
				admittedSession.current = {request, key: runtimeKey()};
				setNotice({message: 'Opening the Home item…', loading: true});
				latest.current.onSwitched();
			}
		});
		setNotice({message: 'Opening the Home item…', loading: true});
		(async () => {
			const mismatch = identity.userId.replace(/-/g, '').toLowerCase() !== request.userId;
			const server = await jellyfinService.getPublicServerInfo().catch((reason) => {
				if (!mismatch) throw reason;
				return null;
			});
			if (!admitCompletion()) return;
			if (!server?.Id) {
				setNotice({...(mismatch ? {action: retry, label: 'Retry'} : {}), message: 'The server could not be verified. Check the connection and try the Home card again.'});
				return;
			}
			if (server.Id.replace(/-/g, '').toLowerCase() !== request.serverId) {
				if (blocked()) return;
				setNotice({label: 'Choose server', title: 'Switch servers to play?', message: `Home opened this item from a different server. Choose your Home account on ${request.serverUrl} to continue playback.`, account: true});
				return;
			}
			if (mismatch) {
				if (blocked()) return;
				await prompt();
				return;
			}
			if (pendingConsent.current?.request === request) {
				const {grant} = pendingConsent.current;
				pendingConsent.current = null;
				if (blocked()) return;
				setNotice({message: 'Saving Home permission…', loading: true});
				const saved = await grant(jellyfinService, request.serverId, controller.signal, current);
				if (!admitCompletion()) return;
				if (!saved) {
					setNotice({message: 'Account switched. Permission could not be saved. You can try again in Settings → Integrations.',
						action: retry, label: 'Continue playback'});
					return;
				}
			}
			if (latest.current.currentView === 'player' && latest.current.selectedItem?.Id === request.itemId) {
				latest.current.onRevealPlayer();
				cancel();
				return;
			}
			const item = await jellyfinService.getItem(request.itemId);
			if (!admitCompletion()) return;
			if (!item || !['Movie', 'Episode'].includes(item.Type) || item.Id !== request.itemId) {
				setNotice({message: 'This Home item is unavailable to the selected account. Refresh Home and try again.'});
				return;
			}
			setNotice(null);
			latest.current.onPrepare(item);
			setPrepared({item, current, admitCompletion, request});
		})().catch(() => {
			if (admitCompletion()) setNotice({message: 'The Home item could not be opened. Check access and the server connection, then try again.'});
		});
		return () => { generation.current += 1; controller.abort(); };
	}, [verified, linking, request, error, authenticated, restoring, crashRecoveryPending, sessionKey, admissionRevision, inbox, cancel]);
	useEffect(() => {
		if (prepared && prepared.request !== request) { setPrepared(null); return; }
		if (!prepared || currentView !== 'details' || selectedItem?.Id !== prepared.item.Id) return;
		if (noticeVisible.current) return;
		if (!prepared.current()) { cancel(); return; }
		setPrepared(null);
		Promise.resolve(latest.current.onPlay(prepared.item, null, {isCurrent: prepared.current})).then(() => {
			if (prepared.admitCompletion()) { setNotice(null); inbox.clear(); }
		}).catch(() => {
			if (prepared.admitCompletion()) setNotice({message: 'Playback could not start. Try the Home card again.'});
		});
	}, [prepared, request, currentView, selectedItem, noticeHiddenRevision, inbox, cancel]);
	useEffect(() => {
		const visibilityChanged = () => {
			if (document.hidden) {
				if (inbox.getSnapshot().request) cancel();
			} else if (waitingForForeground.current) {
				waitingForForeground.current = false;
				setAdmissionRevision((value) => value + 1);
			}
		};
		document.addEventListener('visibilitychange', visibilityChanged);
		return () => document.removeEventListener('visibilitychange', visibilityChanged);
	}, [cancel, inbox]);
	return {notice, pending: Boolean(request), cancel: linking ? dismissLink : cancel, chooseAccount, noticeShown, noticeHidden};
};
