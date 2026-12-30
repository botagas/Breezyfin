import {render} from '@testing-library/react';
import Pause, {isPaused} from '@enact/spotlight/Pause';
import BreezyPopup from '../BreezyPopup';

// Keep Sandstone's real transition state and pause ownership, but hold the portal
// before it can signal that its animation finished.
jest.mock('@enact/ui/FloatingLayer', () => () => null);

it('releases an interrupted opening without resuming on ordinary rerenders', () => {
	const view = render(<BreezyPopup open={false} />);
	view.rerender(<BreezyPopup open />);
	expect(isPaused()).toBe(true);
	view.rerender(<BreezyPopup open position="center" />);
	expect(isPaused()).toBe(true);
	view.unmount();
	expect(isPaused()).toBe(false);
});

it('keeps rapid close and unmount unlocked without calling a stale navigation callback', () => {
	const onHide = jest.fn();
	const view = render(<BreezyPopup open onHide={onHide} />);
	view.rerender(<BreezyPopup open={false} onHide={onHide} />);
	expect(isPaused()).toBe(false);
	view.unmount();
	expect(isPaused()).toBe(false);
	expect(onHide).not.toHaveBeenCalled();
});

it('completes one immediate hide without a transition event in Performance+', () => {
	const onHide = jest.fn();
	const popup = open => <BreezyPopup open={open} noAnimation onHide={onHide} />;
	const view = render(popup(false));
	view.rerender(popup(true));
	expect(isPaused()).toBe(false);
	expect(onHide).not.toHaveBeenCalled();
	view.rerender(popup(false));
	expect(isPaused()).toBe(false);
	expect(onHide).toHaveBeenCalledTimes(1);
	view.unmount();
	expect(onHide).toHaveBeenCalledTimes(1);
});

it('does not release another owner when a popup is removed', () => {
	const other = new Pause('other');
	other.pause();
	try {
		const view = render(<BreezyPopup open />);
		view.unmount();
		expect(other.isPaused()).toBe(true);
	} finally {
		other.resume();
	}
});
