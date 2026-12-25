/* eslint-disable react/prop-types */
import {fireEvent, render, screen} from '@testing-library/react';
import HomePlaybackNotice from '../HomePlaybackNotice';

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
