import {act, fireEvent, screen} from '@testing-library/react';
import {renderWithBreezyfin} from '../../../testUtils/renderWithBreezyfin';
import SettingsOptionPickerPopup from '../components/SettingsOptionPickerPopup';
import SettingsHelpPopup from '../components/SettingsHelpPopup';
import {NATIVE_HLS_STARTUP_TIMEOUT_OPTIONS} from '../../../utils/playbackStartupSettings';

describe('Settings popup composition', () => {
	beforeEach(() => {
		jest.useFakeTimers();
		jest.spyOn(window.HTMLElement.prototype, 'getClientRects').mockReturnValue([{width: 200, height: 50}]);
	});
	afterEach(() => {
		jest.restoreAllMocks();
		jest.useRealTimers();
	});
	it('focuses the first timeout action and preserves the selected value and event attribute', () => {
		const select = jest.fn();
		renderWithBreezyfin(<SettingsOptionPickerPopup open title="Timeout" options={NATIVE_HLS_STARTUP_TIMEOUT_OPTIONS} value="20" onSelect={select} onClose={jest.fn()} />);
		act(() => jest.advanceTimersByTime(500));
		const first = screen.getByRole('button', {name: '5 seconds'});
		expect(first.contains(document.activeElement) || document.activeElement === first).toBe(true);
		const selected = screen.getByRole('button', {name: /20 seconds/});
		expect(selected.getAttribute('aria-current')).toBe('true');
		expect(selected.dataset.value).toBe('20');
		fireEvent.click(selected);
		expect(select).toHaveBeenCalledTimes(1);
	});
	it('focuses Close for read-only help and invokes its close action', () => {
		const close = jest.fn();
		renderWithBreezyfin(<SettingsHelpPopup open close={close} content={{title: 'Bitrate', text: 'Choose a network limit.'}} />);
		act(() => jest.advanceTimersByTime(500));
		const button = screen.getByRole('button', {name: 'Close'});
		expect(button.contains(document.activeElement) || document.activeElement === button).toBe(true);
		fireEvent.click(button);
		expect(close).toHaveBeenCalledTimes(1);
	});
});
