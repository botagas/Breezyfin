import {act, fireEvent, screen} from '@testing-library/react';
import Spotlight from '@enact/spotlight';
import {renderWithBreezyfin} from '../../testUtils/renderWithBreezyfin';
import HomePlaybackNotice from '../HomePlaybackNotice';

const openNotice = ({pointer = false, authorizationSaved = false, loading = false} = {}) => {
	const props = {onCancel: jest.fn(), onShown: jest.fn(), onHidden: jest.fn()};
	const notice = {
		profiles: {from: {name: 'Sam'}, to: {name: 'Alex'}},
		label: 'Switch account',
		action: jest.fn(),
		authorizationSaved
	};
	const view = renderWithBreezyfin(<HomePlaybackNotice {...props} notice={null} />);
	Spotlight.setPointerMode(pointer);
	if (loading) {
		view.rerender(<HomePlaybackNotice {...props} notice={{loading: true, message: 'Opening item'}} />);
		act(() => jest.advanceTimersByTime(500));
	}
	view.rerender(<HomePlaybackNotice {...props} notice={notice} />);
	act(() => jest.advanceTimersByTime(500));
	return {action: notice.action, confirm: screen.getByRole('button', {name: 'Switch account'})};
};

const pressOK = () => {
	const event = {key: 'Enter', keyCode: 13, which: 13};
	fireEvent.keyDown(document.activeElement, event);
	fireEvent.keyUp(document.activeElement, event);
};

beforeEach(() => {
	jest.useFakeTimers();
	jest.spyOn(window.HTMLElement.prototype, 'getClientRects').mockReturnValue([{width: 200, height: 50}]);
});

afterEach(() => {
	jest.restoreAllMocks();
	jest.useRealTimers();
});

it.each([false, true])('switches on the first OK without opting in (loading first: %s)', loading => {
	const {action, confirm} = openNotice({loading});
	expect(document.activeElement).toBe(confirm);
	pressOK();
	expect(action.mock.calls).toEqual([[false]]);
	expect(screen.getByRole('checkbox', {checked: false})).toBeTruthy();
});

it('keeps focus on explicit consent until Down returns to Switch account', () => {
	const {action, confirm} = openNotice();
	const checkbox = screen.getByRole('checkbox', {checked: false});
	const cancel = screen.getByRole('button', {name: 'Cancel'});
	[checkbox, confirm, cancel].forEach((node, i) => {
		node.getBoundingClientRect = () => ({left: i === 2 ? 150 : 0, top: i ? 100 : 0, width: 100, height: 50});
	});
	fireEvent.keyDown(document.activeElement, {key: 'ArrowUp'});
	expect(document.activeElement).toBe(checkbox);
	pressOK();
	act(() => jest.advanceTimersByTime(500));
	expect(screen.getByRole('checkbox', {checked: true})).toBe(document.activeElement);
	expect(action).not.toHaveBeenCalled();
	fireEvent.keyDown(checkbox, {key: 'ArrowDown'});
	expect(document.activeElement).toBe(confirm);
	pressOK();
	expect(action.mock.calls).toEqual([[true]]);
});

it('accepts a pointer switch with saved permission without requesting another grant', () => {
	const {action, confirm} = openNotice({pointer: true, authorizationSaved: true});
	expect(screen.queryByRole('checkbox')).toBeNull();
	expect(screen.getByText('Permission saved')).toBeTruthy();
	fireEvent.click(confirm);
	expect(action.mock.calls).toEqual([[false]]);
});
