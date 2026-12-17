/* eslint-disable react/prop-types */
import {act, fireEvent, render, renderHook, screen} from '@testing-library/react';
import Spotlight from '@enact/spotlight';
import SettingsHelpRow from '../components/SettingsHelpRow';
import {useSettingsHelp} from '../hooks/useSettingsHelp';
import {SETTINGS_DISCLOSURE_KEYS} from '../constants';
import {KeyCodes} from '../../../utils/keyCodes';

jest.mock('@enact/spotlight', () => ({focus: jest.fn(() => true)}));
jest.mock('../../../components/PanelActionButton', () => function TestAction({children, minWidth, focusEffect, ...rest}) {
	return <button data-min-width={String(minWidth)} data-focus-effect={focusEffect} {...rest}>{children}</button>;
});

describe('technical Settings help', () => {
	it('keeps help separate from the setting action and navigates between sibling controls', () => {
		const help = {show: jest.fn()};
		const change = jest.fn();
		render(
			<div data-settings-content>
				<SettingsHelpRow settingKey="maxBitrate" help={help}>
					<button onClick={change}>Bitrate</button>
				</SettingsHelpRow>
				<button data-settings-row>Next setting</button>
			</div>
		);
		const primary = screen.getByRole('button', {name: 'Bitrate'});
		const helpButton = screen.getByRole('button', {name: 'Help: Maximum Bitrate'});
		expect(helpButton.dataset.minWidth).toBe('false');
		expect(helpButton.dataset.focusEffect).toBe('static');
		fireEvent.click(helpButton);
		expect(change).not.toHaveBeenCalled();
		expect(help.show).toHaveBeenCalledWith('maxBitrate', helpButton);
		fireEvent.keyDown(primary, {keyCode: KeyCodes.RIGHT});
		expect(Spotlight.focus).toHaveBeenLastCalledWith(helpButton);
		fireEvent.keyDown(helpButton, {keyCode: KeyCodes.LEFT});
		expect(Spotlight.focus).toHaveBeenLastCalledWith(primary);
		fireEvent.keyDown(helpButton, {keyCode: KeyCodes.DOWN});
		expect(Spotlight.focus).toHaveBeenLastCalledWith(screen.getByRole('button', {name: 'Next setting'}));
	});

	it('keeps help available when the primary action is disabled', () => {
		const help = {show: jest.fn()};
		render(<SettingsHelpRow settingKey="assSubtitleRenderer" help={help}><button disabled>Renderer</button></SettingsHelpRow>);
		fireEvent.click(screen.getByRole('button', {name: 'Help: ASS/SSA Subtitle Renderer'}));
		expect(help.show).toHaveBeenCalledTimes(1);
	});

	it('retains content through close and restores focus only after hide while active', () => {
		const origin = document.createElement('button');
		document.body.appendChild(origin);
		const props = {isActive: true, disclosures: {}, openDisclosure: jest.fn(), closeDisclosure: jest.fn()};
		const {result, rerender} = renderHook((value) => useSettingsHelp(value), {initialProps: props});
		act(() => result.current.show('maxBitrate', origin));
		expect(props.openDisclosure).toHaveBeenCalledWith(SETTINGS_DISCLOSURE_KEYS.TECHNICAL_HELP);
		act(() => result.current.close());
		expect(result.current.content.title).toBe('Maximum Bitrate');
		act(() => result.current.onHide());
		expect(Spotlight.focus).toHaveBeenLastCalledWith(origin);
		expect(result.current.content).toBeUndefined();
		act(() => result.current.show('maxBitrate', origin));
		rerender({...props, isActive: false});
		Spotlight.focus.mockClear();
		act(() => result.current.onHide());
		expect(Spotlight.focus).not.toHaveBeenCalled();
		origin.remove();
	});
});
