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
