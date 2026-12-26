import {consumePairedSwitch} from '../../services/homeSwitchPolicy';
import {linkId} from './homeProfileLink';

export const accountSwitchBlock = (service, view) => {
	if (view === 'player') return 'Stop playback in Breezyfin before switching accounts. Then try the Home card again.';
	if (service.getSyncPlayState() || service.getWatchPartyState().room) {
		return 'Leave SyncPlay or JellyWatchParty before switching accounts. Then try the Home card again.';
	}
	return '';
};

const promptHomeAccount = async ({service, identity, request, signal, current, blocked, show, retry, commit}) => {
	const account = service.resolvePlaybackAccount(identity, request.userId);
	if (!account) {
		show({title: 'Sign in to play', message: 'Your Home account is not available on this server. Sign in to continue with its watch history.', account: true, label: 'Sign in'});
		return;
	}
	const failed = () => show({title: 'Could not verify account', message: 'Check the connection and try again.', action: retry, label: 'Retry'});
	const check = async () => {
		const result = await account.inspect(signal);
		if (!current()) return null;
		if (!result.error) return result;
		if (result.error === 'Sign in again') {
			show({title: 'Sign in again', message: 'Your Home sign-in has expired in Breezyfin. Sign in again to continue.',
				account: true, label: 'Sign in again', reauthenticationKey: account.reauthenticationKey});
		} else if (result.error === 'Account changed') {
			show({message: 'The saved account changed. Try the Home card again.'});
		} else failed();
		return null;
	};
	const target = await check();
	if (!target || !current() || blocked()) return;
	if (account.authorizationSaved(request.serverId) && consumePairedSwitch(request)) {
		commit(account, false);
		return;
	}
	let confirmed = false;
	const confirm = async (consent) => {
		if (confirmed || !current() || blocked()) return;
		confirmed = true;
		show({message: 'Checking the saved sign-in…', loading: true});
		try {
			const server = await service.getPublicServerInfo();
			if (!current()) return;
			if (linkId(server?.Id) !== request.serverId) { failed(); return; }
			const verified = await check();
			if (!verified || !current() || blocked()) return;
			if (verified.name !== target.name) { retry(); return; }
			commit(account, consent === true);
		} catch { if (current()) failed(); }
	};
	show({
		title: 'Switch accounts to play?',
		message: 'Switch to ' + target.name + ' to continue with their watch history and resume position.',
		authorizationSaved: account.authorizationSaved(request.serverId),
		profiles: {from: account.current, to: target}, label: 'Switch account', action: confirm
	});
};

export const createHomeAccountPrompt = ({
	service, identity, request, signal, current, getView, show, retry, reject, onRestoreFailed, onSwitched
}) => {
	const blocked = () => {
		const message = accountSwitchBlock(service, getView());
		if (message) show({message});
		return Boolean(message);
	};
	const retryCurrent = () => { if (current()) retry(); };
	const commit = (account, consent) => {
		if (!current() || blocked()) return;
		let activated;
		try {
			activated = account.activate(service, signal);
		} catch {
			reject('The session could not be restored. Sign in again.');
			onRestoreFailed();
			return;
		}
		if (activated) onSwitched(consent ? account.grant : null);
		else reject('Could not switch accounts. Try the Home card again.');
	};
	const prompt = () => promptHomeAccount({service, identity, request, signal, current, blocked, show, retry: retryCurrent, commit});
	return {blocked, retry: retryCurrent, prompt};
};
