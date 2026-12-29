import {act, fireEvent, render, screen} from '@testing-library/react';
import {useHomeToolbarMotion} from '../useHomeToolbarMotion';

const Panel = ({active = true, resetToken = 0}) => (
	<div data-testid="panel" onScrollCapture={useHomeToolbarMotion(active, resetToken)}>
		<div data-testid="vertical">
			<div data-testid="horizontal" />
		</div>
	</div>
);

describe('Home toolbar during scrolling', () => {
	const root = document.documentElement.dataset;
	const el = name => screen.getByTestId(name);
	const moving = () => el('panel').dataset.bfBrowseMotion;
	beforeEach(() => {
		jest.useFakeTimers();
		root.bfNavTheme = 'elegant';
		root.bfBackdropFilter = 'on';
	});
	afterEach(() => {
		delete root.bfNavTheme;
		delete root.bfBackdropFilter;
		delete root.bfAllAnimations;
		jest.useRealTimers();
	});

	it('tracks actual descendant scrolling, not key presses, and restores after the final scroll', () => {
		render(<Panel />);
		fireEvent.keyDown(el('horizontal'), {keyCode: 39});
		expect(moving()).toBeUndefined();
		fireEvent.scroll(el('horizontal'));
		expect(moving()).toBe('on');
		expect(document.documentElement.dataset.bfBrowseMotion).toBeUndefined();
		act(() => jest.advanceTimersByTime(480));
		fireEvent.scroll(el('vertical'));
		act(() => jest.advanceTimersByTime(480));
		expect(moving()).toBe('on');
		act(() => jest.advanceTimersByTime(150));
		expect(moving()).toBeUndefined();
	});

	it('clears immediately on replacement, suspension and unmount', () => {
		const {rerender, unmount} = render(<Panel />);
		const node = el('panel');
		fireEvent.scroll(el('vertical'));
		rerender(<Panel resetToken={1} />);
		expect(moving()).toBeUndefined();
		fireEvent.scroll(el('vertical'));
		rerender(<Panel active={false} resetToken={1} />);
		fireEvent.scroll(el('vertical'));
		expect(moving()).toBeUndefined();
		rerender(<Panel />);
		fireEvent.scroll(el('vertical'));
		unmount();
		expect(node.dataset.bfBrowseMotion).toBeUndefined();
		expect(jest.getTimerCount()).toBe(0);
	});

	it.each([
		{bfNavTheme: 'classic'},
		{bfBackdropFilter: 'off'},
		{bfAllAnimations: 'off'}
	])('does not start a timer without a live glass toolbar: %j', attributes => {
		Object.assign(root, attributes);
		render(<Panel />);
		fireEvent.scroll(el('horizontal'));
		expect(moving()).toBeUndefined();
		expect(jest.getTimerCount()).toBe(0);
	});
});
