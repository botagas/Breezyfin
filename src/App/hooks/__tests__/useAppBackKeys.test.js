import {fireEvent, renderHook} from '@testing-library/react';
import {useAppBackKeys} from '../useAppBackKeys';

it.each([461, 27])('owns the release of handled Back %i across navigation', keyCode => {
	const back = jest.fn(() => true);
	const next = jest.fn(() => true);
	const {rerender, unmount} = renderHook(handler => useAppBackKeys(handler), {initialProps: back});
	const released = jest.fn();
	window.addEventListener('keyup', released);
	try {
		expect(fireEvent.keyDown(document, {keyCode})).toBe(false);
		rerender(next);
		fireEvent.keyDown(document, {keyCode, repeat: true});
		expect(fireEvent.keyUp(document, {keyCode})).toBe(false);
		expect(released).not.toHaveBeenCalled();
		expect(back).toHaveBeenCalledTimes(1);
		expect(next).not.toHaveBeenCalled();
		fireEvent.keyDown(document, {keyCode});
		expect(next).toHaveBeenCalledTimes(1);
		unmount();
		fireEvent.keyUp(document, {keyCode});
		expect(released).toHaveBeenCalledTimes(1);
	} finally {
		window.removeEventListener('keyup', released);
	}
});

it('owns the webOS Back release when history closes a popup without a keydown', () => {
	const close = jest.fn(() => true);
	const leave = jest.fn(() => false);
	const {rerender, unmount} = renderHook(handler => useAppBackKeys(handler), {initialProps: close});

	fireEvent.popState(window);
	rerender(leave);
	expect(fireEvent.keyUp(document, {keyCode: 461})).toBe(false);
	expect(close).toHaveBeenCalledTimes(1);
	expect(leave).not.toHaveBeenCalled();
	expect(window.history.state).toMatchObject({breezyfin: true});

	fireEvent.popState(window);
	expect(leave).toHaveBeenCalledTimes(1);
	expect(fireEvent.keyUp(document, {keyCode: 461})).toBe(true);
	unmount();
	fireEvent.popState(window);
	expect(leave).toHaveBeenCalledTimes(1);
});

it('does not consume a new unhandled Back press after a history event without a release', () => {
	const back = jest.fn().mockReturnValueOnce(true).mockReturnValue(false);
	renderHook(() => useAppBackKeys(back));
	fireEvent.popState(window);
	expect(fireEvent.keyDown(document, {keyCode: 461})).toBe(true);
	expect(fireEvent.keyUp(document, {keyCode: 461})).toBe(true);
	expect(back).toHaveBeenCalledTimes(2);
});

it('preserves editing, unhandled presses, other releases and blur', () => {
	const back = jest.fn(() => false);
	renderHook(() => useAppBackKeys(back));
	const input = document.body.appendChild(document.createElement('input'));
	fireEvent.keyDown(input, {keyCode: 8});
	input.remove();
	expect(back).not.toHaveBeenCalled();
	fireEvent.keyDown(document, {keyCode: 461});
	expect(fireEvent.keyUp(document, {keyCode: 461})).toBe(true);
	back.mockReturnValue(true);
	fireEvent.keyDown(document, {keyCode: 461});
	expect(fireEvent.keyUp(document, {keyCode: 39})).toBe(true);
	fireEvent.blur(window);
	expect(fireEvent.keyUp(document, {keyCode: 461})).toBe(true);
});
