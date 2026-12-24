import {fireEvent, render, screen} from '@testing-library/react';
import {parseProfileLink} from '../../utils/homeProfileLink';
import {authorizeProfileBatch} from '../../utils/authorizeProfileBatch';
import ProfileLinkPanel from '../../../views/ProfileLinkPanel';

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
	render(<ProfileLinkPanel batch={batch} onCancel={cancel} />);
	expect(screen.getAllByRole('checkbox', {checked: true})).toHaveLength(1);
	fireEvent.click(screen.getByText('Select all'));
	fireEvent.click(screen.getByText('Review (3)'));
	expect(screen.getByText('000000')).toBeTruthy();
	fireEvent.click(screen.getByText('Remote Back'));
	expect(batch.submit).not.toHaveBeenCalled();
	fireEvent.click(screen.getByText('Review (3)'));
	fireEvent.click(screen.getByText('Approve (3)'));
	expect(batch.submit).toHaveBeenCalledWith(accounts.map((a) => a.key), expect.any(Function));
	fireEvent.click(screen.getByText('Remote Back'));
	expect(screen.getByText('Stop remaining')).toBeTruthy();
	expect(cancel).not.toHaveBeenCalled();
});
