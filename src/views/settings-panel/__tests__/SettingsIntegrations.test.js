import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {useSettingsDisclosures} from '../hooks/useSettingsDisclosures';
import {useSettingsDisplayHandlers} from '../hooks/useSettingsDisplayHandlers';
import SettingsIntegrations from '../components/SettingsIntegrations';
import jellyfinService from '../../../services/jellyfinService';
import serverManager from '../../../services/serverManager';
import {hasHomeAuthorization} from '../../../services/homeAuthorizationStore';

jest.mock('@jellyfin/sdk/lib/utils/api/playstate-api', () => ({getPlaystateApi: jest.fn()}));
jest.mock('@jellyfin/sdk', () => ({Jellyfin: jest.fn().mockImplementation(() => ({}))}));
jest.mock('@enact/sandstone/BodyText', () => 'p');
jest.mock('../../../components/BreezyButton', () => 'button');
jest.mock('@enact/sandstone/Popup', () => ({open, children}) => open ? <div role="dialog">{children}</div> : null);
jest.mock('@enact/spotlight', () => ({focus: jest.fn()}));

const originalBridge = window.PalmServiceBridge;
const originalFetch = global.fetch;
const serverId = 'c'.repeat(32);
const userId = 'a'.repeat(32);
const serverUrl = 'https://test.example';
const onSwitch = jest.fn();
const onReauthenticate = jest.fn();
const refreshSavedServers = jest.fn();
const setup = (active = true) => {
	const savedServers = serverManager.listServers();
	const Harness = () => {
		const controls = useSettingsDisclosures();
		const {handlePanelBack} = useSettingsDisplayHandlers(controls);
		return <>
			<button onClick={handlePanelBack}>Back</button>
			<SettingsIntegrations {...controls} isActive={active} savedServers={savedServers} serverInfo={{Id: serverId}}
				refreshSavedServers={refreshSavedServers} onSwitch={onSwitch} onReauthenticate={onReauthenticate} />
		</>;
	};
	render(<Harness />);
	return savedServers.find((item) => item.isActive);
};
const click = (name) => fireEvent.click(screen.getByRole('button', {name}));
const confirm = (name) => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', {name}));
const response = {ok: true, json: async () => ({Name: 'Alex', Id: userId})};
beforeEach(() => {
	jest.clearAllMocks();
	jest.spyOn(jellyfinService, 'getPublicServerInfo');
	jest.spyOn(jellyfinService, 'getSyncPlayState').mockReturnValue(null);
	jest.spyOn(jellyfinService, 'getWatchPartyState').mockReturnValue({room: null});
	Object.assign(jellyfinService, {serverUrl, userId, sessionGeneration: 1, accessToken: 'test'});
	jellyfinService.getPublicServerInfo.mockResolvedValue({Id: serverId});
	const saved = serverManager.addServer({userId, serverUrl, username: 'Alex', accessToken: 'test'});
	serverManager.addServer({userId: 'b'.repeat(32), serverUrl, username: 'Sam', accessToken: 'sample'});
	serverManager.setActiveServer(saved.serverId, userId);
	global.fetch = jest.fn().mockResolvedValue(response);
	window.PalmServiceBridge = class {
		call() { this.onservicecallback(JSON.stringify({returnValue: true, running: true, caller: 'breezyfin'})); }
	};
});
afterEach(() => {
	jest.restoreAllMocks();
	window.PalmServiceBridge = originalBridge;
	global.fetch = originalFetch;
	localStorage.clear();
});
it('shows actual availability and requires separate confirmation for each change', async () => {
	const entry = setup();
	await screen.findByText('Connected');
	click('Allow');
	confirm('Cancel');
	expect(hasHomeAuthorization(entry, serverId)).toBe(false);
	click('Allow');
	confirm('Allow');
	await screen.findByText('Permission saved');
	expect(hasHomeAuthorization(entry, serverId)).toBe(true);
	click('Revoke');
	confirm('Revoke');
	expect(hasHomeAuthorization(entry, serverId)).toBe(false);
	click('Allow');
	confirm('Allow');
	await screen.findByText('Permission saved');
	click('Revoke all permissions');
	click('Back');
	expect(hasHomeAuthorization(entry, serverId)).toBe(true);
	click('Revoke all permissions');
	confirm('Revoke all');
	expect(hasHomeAuthorization(entry, serverId)).toBe(false);
});
it('only offers a switch for an inactive profile and protects group playback', async () => {
	window.PalmServiceBridge = undefined;
	setup();
	await screen.findByText('Unavailable');
	jellyfinService.getSyncPlayState.mockReturnValueOnce({});
	click('Switch account');
	expect(onSwitch).not.toHaveBeenCalled();
	expect(global.fetch).not.toHaveBeenCalled();
	global.fetch.mockResolvedValueOnce({ok: true, json: async () => ({Id: 'b'.repeat(32), Name: 'Sam'})});
	click('Switch account');
	await waitFor(() => expect(onSwitch).toHaveBeenCalledTimes(1));
});
it('cancels a pending validation on panel Back', async () => {
	const entry = setup();
	await screen.findByText('Connected');
	let finish;
	global.fetch.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
	click('Allow');
	confirm('Allow');
	await waitFor(() => expect(global.fetch).toHaveBeenCalled());
	click('Back');
	await act(async () => finish(response));
	expect(screen.queryByRole('dialog')).toBeNull();
	expect(hasHomeAuthorization(entry, serverId)).toBe(false);
});

it('routes an expired saved account to reauthentication without switching', async () => {
	setup();
	await screen.findByText('Connected');
	global.fetch.mockResolvedValueOnce({ok: false, status: 401});
	click('Switch account');
	await screen.findByText('Sign-in required');
	click('Sign in again');
	expect(onReauthenticate).toHaveBeenCalledWith(expect.stringContaining('b'.repeat(32)));
	expect(onSwitch).not.toHaveBeenCalled();
});

it('requires confirmation of the pairing code and keeps profile grants separate', async () => {
	const publicKey = '04' + 'a'.repeat(128);
	const original = window.crypto.subtle;
	Object.defineProperty(window.crypto, 'subtle', {configurable: true, value: {digest: async () => new Uint8Array(32).buffer}});
	window.PalmServiceBridge = class {
		call() { this.onservicecallback(JSON.stringify({returnValue: true, running: true, caller: 'breezyfin', publicKey})); }
	};
	try {
		const entry = setup();
		await screen.findByText('Connected');
		click('Automatic switching Off');
		await screen.findByText(/0000 0000 0000 0000/);
		click('Back');
		click('Automatic switching Off');
		await screen.findByText(/0000 0000 0000 0000/);
		confirm('Enable');
		expect(hasHomeAuthorization(entry, serverId)).toBe(false);
		click('Allow');
		confirm('Allow');
		await screen.findByText('Permission saved');
		click('Automatic switching On');
		confirm('Disable');
		expect(hasHomeAuthorization(entry, serverId)).toBe(true);
		expect(screen.getByText('Automatic switching Off')).toBeTruthy();
	} finally {
		Object.defineProperty(window.crypto, 'subtle', {value: original});
	}
});
