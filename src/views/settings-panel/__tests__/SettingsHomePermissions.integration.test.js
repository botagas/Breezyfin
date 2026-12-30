import {act, fireEvent, screen} from '@testing-library/react';
import {renderWithBreezyfin} from '../../../testUtils/renderWithBreezyfin';
import SettingsPanel from '../../SettingsPanel';

jest.mock('../../../components/SettingsToolbar', () => () => null);
jest.mock('../../../services/jellyfinService', () => ({
	serverUrl: 'https://test.example',
	getSavedProfileAvatar: () => null
}));
jest.mock('../../../App/utils/homePlaybackIntent', () => ({checkHomeHelper: async () => true}));

const mockSettings = {
	serverInfo: {Id: 'c'.repeat(32), ServerName: 'Example'},
	savedServers: [{
		serverId: 'server', userId: 'a'.repeat(32), username: 'Alex',
		url: 'https://test.example', sessionId: 'b'.repeat(32), isActive: true
	}],
	loading: false,
	refreshSavedServers: jest.fn()
};
jest.mock('../hooks/useSettingsBootstrap', () => ({useSettingsBootstrap: () => mockSettings}));

it('opens Home permissions through the Settings scroller and handles Back without leaving Integrations', async () => {
	let back;
	const registerBackHandler = handler => { back = handler; };
	const originalScrollTo = window.HTMLElement.prototype.scrollTo;
	window.HTMLElement.prototype.scrollTo = jest.fn();
	jest.spyOn(window.HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/webp;base64,');
	jest.spyOn(window.HTMLElement.prototype, 'getClientRects').mockReturnValue([{width: 200, height: 50}]);
	try {
		renderWithBreezyfin(<SettingsPanel isActive registerBackHandler={registerBackHandler} />);
		fireEvent.click(document.querySelector('[data-panel-tab="integrations"]'));
		await screen.findByText('Connected');
		const allow = screen.getByRole('button', {name: 'Allow'});
		fireEvent.click(allow);
		expect(screen.getByText('Allow future account switching?')).toBeTruthy();
		act(() => { expect(back()).toBe(true); });
		expect(screen.queryByText('Allow future account switching?')).toBeNull();
		expect(screen.getByText('Ask every time')).toBeTruthy();
		expect(screen.getByRole('button', {name: 'Allow'})).toBe(allow);
	} finally {
		jest.restoreAllMocks();
		if (originalScrollTo) window.HTMLElement.prototype.scrollTo = originalScrollTo;
		else delete window.HTMLElement.prototype.scrollTo;
	}
});
