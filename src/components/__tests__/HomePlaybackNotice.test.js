/* eslint-disable react/prop-types */
import {act, fireEvent, render, screen} from '@testing-library/react';
import HomePlaybackNotice from '../HomePlaybackNotice';
import {useAppScreensaver} from '../../App/hooks/useAppScreensaver';

let mockHide;
jest.mock('@enact/sandstone/Popup', () => function TestPopup({children, open, onHide}) {
	mockHide = onHide;
	return open ? <section role="dialog">{children}</section> : null;
});
jest.mock('@enact/sandstone/BodyText', () => function TestText({children}) { return <p>{children}</p>; });
jest.mock('../PanelActionButton', () => function TestButton({children, ...props}) { return <button {...props}>{children}</button>; });
jest.mock('../../hooks/usePopupInitialFocus', () => ({usePopupInitialFocus: jest.fn()}));

describe('Home account notice', () => {
	it('defers account navigation until the popup finishes hiding', () => {
		const choose = jest.fn(), hidden = jest.fn(), shown = jest.fn();
		render(<HomePlaybackNotice notice={{account: true, message: 'Match Home account'}} onChooseAccount={choose} onCancel={jest.fn()} onShown={shown} onHidden={hidden} />);
		expect(shown).toHaveBeenCalledTimes(1);
		fireEvent.click(screen.getByRole('button', {name: 'Choose account'}));
		expect(choose).toHaveBeenCalledTimes(1);
		expect(choose).toHaveBeenLastCalledWith({hideOnly: true});
		mockHide();
		expect(hidden).toHaveBeenCalledTimes(1);
		expect(choose).toHaveBeenCalledTimes(2);
		expect(choose).toHaveBeenLastCalledWith();
	});
	it('cancels a queued account action before hide completion', () => {
		const choose = jest.fn(), cancel = jest.fn();
		render(<HomePlaybackNotice notice={{account: true, message: 'Match Home account'}} onChooseAccount={choose} onCancel={cancel} onShown={jest.fn()} onHidden={jest.fn()} />);
		fireEvent.click(screen.getByRole('button', {name: 'Choose account'}));
		fireEvent.click(screen.getByRole('button', {name: 'Cancel'}));
		mockHide();
		expect(cancel).toHaveBeenCalledTimes(1);
		expect(choose).toHaveBeenCalledTimes(1);
	});
});

it('moves between account choice and Cancel and releases arrow handling on hide', () => {
	const props = {onChooseAccount: jest.fn(), onCancel: jest.fn(), onShown: jest.fn(), onHidden: jest.fn()};
	const view = render(<HomePlaybackNotice notice={{account: true, message: 'Account mismatch'}} {...props} />);
	const [choose, cancel] = screen.getAllByRole('button');
	[choose, cancel].forEach((node, i) => {
		node.getClientRects = () => [{}];
		node.getBoundingClientRect = () => ({left: i * 120, top: 0, width: 100, height: 60});
	});
	choose.focus();
	fireEvent.keyDown(choose, {key: 'ArrowRight'});
	expect(document.activeElement).toBe(cancel);
	fireEvent.keyDown(cancel, {key: 'ArrowLeft'});
	expect(document.activeElement).toBe(choose);
	expect(props.onChooseAccount).not.toHaveBeenCalled();
	view.rerender(<HomePlaybackNotice notice={null} {...props} />);
	expect(fireEvent.keyDown(document.body, {key: 'ArrowLeft'})).toBe(true);
});

it('counts navigation as activity and consumes the first arrow on wake', () => {
	jest.useFakeTimers();
	const spotlight = {pause: jest.fn(), resume: jest.fn()};
	const notice = {account: true, title: 'Switch accounts to play?', message: 'Different account'};
	const noop = jest.fn();
	const Harness = () => {
		const {active} = useAppScreensaver({authenticated: true, currentView: 'home', spotlight});
		return <>
			<HomePlaybackNotice notice={notice} onChooseAccount={noop} onCancel={noop} onShown={noop} onHidden={noop} />
			{active && <div>Idle</div>}
		</>;
	};
	try {
		render(<Harness />);
		expect(screen.getByRole('heading').textContent).toBe(notice.title);
		const [choose, cancel] = screen.getAllByRole('button');
		[choose, cancel].forEach((node, i) => {
			node.getClientRects = () => [{}];
			node.getBoundingClientRect = () => ({left: i * 120, top: 0, width: 100, height: 60});
		});
		choose.focus();
		act(() => jest.advanceTimersByTime(45000));
		fireEvent.keyDown(choose, {key: 'ArrowRight'});
		act(() => jest.advanceTimersByTime(30000));
		expect(screen.queryByText('Idle')).toBeNull();
		act(() => jest.advanceTimersByTime(30000));
		expect(screen.getByText('Idle')).toBeTruthy();
		fireEvent.keyDown(cancel, {key: 'ArrowLeft'});
		act(() => jest.advanceTimersByTime(300));
		expect(screen.queryByText('Idle')).toBeNull();
		expect(document.activeElement).toBe(cancel);
		fireEvent.keyDown(cancel, {key: 'ArrowLeft'});
		expect(document.activeElement).toBe(choose);
	} finally {
		jest.useRealTimers();
	}
});

it('presents two local profiles and switches directly without opening the account picker', () => {
	const action = jest.fn(), choose = jest.fn(), cancel = jest.fn();
	const notice = {profiles: {from: {name: 'Sam'}, to: {name: 'Alex'}}, label: 'Switch account', action};
	render(<HomePlaybackNotice notice={notice} onChooseAccount={choose} onCancel={cancel} onShown={jest.fn()} onHidden={jest.fn()} />);
	for (const text of ['Sam', 'Alex', 'Current', 'Requested']) expect(screen.getByText(text)).toBeTruthy();
	const [confirm, back] = screen.getAllByRole('button');
	expect(confirm.textContent).toBe('Switch account');
	expect(back.textContent).toBe('Cancel');
	fireEvent.click(confirm);
	expect(action).toHaveBeenCalledTimes(1);
	expect(choose).not.toHaveBeenCalled();
});

it('keeps consent optional and moves between the checkbox and switch controls', () => {
	const action = jest.fn();
	const notice = {profiles: {from: {name: 'Sam'}, to: {name: 'Alex'}}, label: 'Switch account', action};
	const props = {onCancel: jest.fn(), onShown: jest.fn(), onHidden: jest.fn()};
	const view = render(<HomePlaybackNotice notice={notice} {...props} />);
	const checkbox = screen.getByRole('checkbox', {checked: false});
	const [confirm, cancel] = screen.getAllByRole('button');
	[checkbox, confirm, cancel].forEach((node, i) => {
		node.getClientRects = () => [{}];
		node.getBoundingClientRect = () => ({left: i === 2 ? 150 : 0, top: i ? 100 : 0, width: 100, height: 50});
	});
	confirm.focus();
	fireEvent.keyDown(confirm, {key: 'ArrowUp'});
	expect(document.activeElement).toBe(checkbox);
	fireEvent.click(checkbox);
	expect(action).not.toHaveBeenCalled();
	fireEvent.keyDown(checkbox, {key: 'ArrowDown'});
	expect(document.activeElement).toBe(confirm);
	fireEvent.click(confirm);
	expect(action).toHaveBeenCalledWith(true);
	view.rerender(<HomePlaybackNotice notice={{...notice, authorizationSaved: true}} {...props} />);
	expect(screen.queryByRole('checkbox')).toBeNull();
	expect(screen.getByText('Permission saved')).toBeTruthy();
});
