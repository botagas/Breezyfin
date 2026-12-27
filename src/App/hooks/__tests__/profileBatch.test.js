import {fireEvent, render, screen} from '@testing-library/react';
import {parseProfileLink} from '../../utils/homeProfileLink';
import {authorizeProfileBatch} from '../../utils/authorizeProfileBatch';
import HomePlaybackNotice from '../../../components/HomePlaybackNotice';

jest.mock('@enact/sandstone/Popup', () => ({children, onClose}) => <section><button onClick={onClose}>Remote Back</button>{children}</section>);
jest.mock('@enact/spotlight/Spottable', () => () => 'button');
jest.mock('../../../components/PanelActionButton', () => 'button');

const accounts = ['Alex', 'Sam', 'Taylor'].map((name, i) => ({key: String(i).repeat(32), name, active: i === 1}));
const slots = accounts.map((a, i) => ({slotId: String(i + 1), code: String(i).repeat(6)}));
const request = {version: 2, action: 'authorizeProfiles', requestId: 'a'.repeat(32), serverId: 'b'.repeat(32), slots};
const options = () => ({keys: accounts.map((a) => a.key), accounts, slots, valid: () => true,
	progress: jest.fn(), stopped: () => false, approve: jest.fn().mockResolvedValue(true)});

it('bounds requests and rejects duplicate codes, invalid IDs and expired slots', () => {
	const value = {...request, expiresAt: Date.now() + 100000};
	expect(parseProfileLink(value).slots).toEqual(slots);
	for (const bad of [[], [...slots, slots[0]], [slots[1]], [slots[0], {...slots[1], code: slots[0].code}]]) {
		expect(() => parseProfileLink({...value, slots: bad})).toThrow();
	}
	expect(() => parseProfileLink({...value, expiresAt: Date.now()})).toThrow();
});

it('continues after one failure and ignores stale work', async () => {
	const batch = options();
	batch.approve.mockRejectedValueOnce(new Error());
	const results = await authorizeProfileBatch(batch);
	expect(results[0]).toEqual({slotId: '1', status: 'authorizationFailed'});
	expect(results[1].active).toBe(true);
	expect(results[2].userId).toBe(accounts[2].key);
	const stale = options();
	stale.valid = () => !stale.approve.mock.calls.length;
	expect(await authorizeProfileBatch(stale)).toBeNull();
	expect(stale.approve).toHaveBeenCalledTimes(1);
});

it('stops future approvals without losing a successful result', async () => {
	const batch = options();
	batch.stopped = () => batch.approve.mock.calls.length > 0;
	const results = await authorizeProfileBatch(batch);
	expect(results.filter((r) => r.status === 'authorized')).toHaveLength(1);
	expect(batch.approve).toHaveBeenCalledTimes(1);
});

it('preselects only the active user and requires review and explicit approval', () => {
	const batch = {accounts, slots, submit: jest.fn(), host: 'local.test'};
	const cancel = jest.fn();
	let panelBack;
	batch.registerBackHandler = (handler) => { panelBack = handler; };
	batch.dismiss = cancel;
	const handleBack = () => panelBack();
	render(<HomePlaybackNotice notice={{batch}} onCancel={handleBack} onShown={jest.fn()} onHidden={jest.fn()} />);
	expect(screen.getAllByRole('checkbox', {checked: true})).toHaveLength(1);
	fireEvent.click(screen.getByText('Select all'));
	fireEvent.click(screen.getByText('Review (3)'));
	expect(screen.getByText('000000')).toBeTruthy();
	fireEvent.click(screen.getByText('Remote Back'));
	expect(batch.submit).not.toHaveBeenCalled();
	fireEvent.click(screen.getByText('Review (3)'));
	fireEvent.click(screen.getByText('Approve (3)'));
	expect(batch.submit).toHaveBeenCalledWith(accounts.map((a) => a.key), expect.any(Function), false);
	fireEvent.click(screen.getByText('Remote Back'));
	expect(screen.getByText('Stop remaining')).toBeTruthy();
	expect(cancel).not.toHaveBeenCalled();
});

it('recovers focus from behind the view and routes arrows within the active step only', () => {
	const batch = {accounts: accounts.map((a, i) => i === 1 ? {...a, error: 'Expired'} : a),
		slots, submit: jest.fn(), host: 'local.test', dismiss: jest.fn()};
	const props = {onCancel: jest.fn(), onShown: jest.fn(), onHidden: jest.fn()};
	const view = render(<HomePlaybackNotice notice={{loading: true, message: 'Checking'}} {...props} />);
	const shell = screen.getByText('Remote Back').parentNode;
	view.rerender(<HomePlaybackNotice notice={{batch}} {...props} />);
	expect(screen.getByText('Remote Back').parentNode).toBe(shell);
	const cards = screen.getAllByRole('checkbox');
	const actions = ['Cancel', 'Select all', 'Review (0)'].map((name) => screen.getByText(name));
	[...cards, ...actions].forEach((el, i) => {
		el.getClientRects = () => [{}];
		el.getBoundingClientRect = () => ({top: i < 3 ? 0 : 200, left: i % 3 * 150, width: 100, height: 100});
	});
	const arrow = (keyCode) => fireEvent.keyDown(document.activeElement, {keyCode});
	screen.getByText('Remote Back').focus();
	arrow(39);
	expect(document.activeElement).toBe(cards[0]);
	arrow(39);
	expect(document.activeElement).toBe(cards[2]);
	arrow(40);
	expect(document.activeElement).toBe(actions[1]);
	fireEvent.click(actions[1]);
	arrow(39);
	expect(document.activeElement).toBe(actions[2]);
	arrow(38);
	expect(document.activeElement).toBe(cards[2]);
	arrow(37);
	expect(document.activeElement).toBe(cards[0]);
	expect(batch.submit).not.toHaveBeenCalled();
});

it('focuses Back as soon as review replaces the selection controls', () => {
	const rects = jest.spyOn(window.HTMLElement.prototype, 'getClientRects').mockReturnValue([{}]);
	try {
		const batch = {accounts, slots, host: 'local.test', dismiss: jest.fn(), submit: jest.fn()};
		render(<HomePlaybackNotice notice={{batch}} onCancel={jest.fn()} onShown={jest.fn()} onHidden={jest.fn()} />);
		expect(document.activeElement).toBe(screen.getAllByRole('checkbox')[0]);
		fireEvent.click(screen.getByText('Review (1)'));
		expect(document.activeElement).toBe(screen.getByText('Back'));
		expect(batch.submit).not.toHaveBeenCalled();
	} finally { rects.mockRestore(); }
});

it.each([true, false])('keeps playback consent optional and reviews the pairing code when paired=%s', (paired) => {
	const batch = {accounts, slots, host: 'local.test', dismiss: jest.fn(), submit: jest.fn(),
		pairing: {paired, code: 'AAAA BBBB CCCC DDDD'}};
	render(<HomePlaybackNotice notice={{batch}} onCancel={jest.fn()} onShown={jest.fn()} onHidden={jest.fn()} />);
	const checkbox = screen.getByRole('checkbox', {name: /Allow automatic/});
	expect(checkbox.getAttribute('aria-checked')).toBe('false');
	fireEvent.click(screen.getByText('Select all'));
	fireEvent.click(checkbox);
	fireEvent.click(screen.getByText('Review (3)'));
	expect(Boolean(screen.queryByText(batch.pairing.code))).toBe(!paired);
	expect(batch.submit).not.toHaveBeenCalled();
	fireEvent.click(screen.getByText('Approve and allow (3)'));
	expect(batch.submit).toHaveBeenCalledWith(accounts.map((a) => a.key), expect.any(Function), true);
});
