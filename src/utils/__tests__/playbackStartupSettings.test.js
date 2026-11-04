import {act, renderHook} from '@testing-library/react';
import {NATIVE_HLS_STARTUP_TIMEOUT_OPTIONS, normalizeNativeHlsStartupTimeoutSeconds} from '../playbackStartupSettings';
import {readBreezyfinSettings, writeBreezyfinSettings} from '../settingsStorage';
import {buildPlayerPlaybackSettingsSnapshot} from '../../views/player-panel/utils/playerVideoLoaderHelpers';
import {getPlaybackStartTimeoutMs} from '../../views/player-panel/utils/playerStartupState';
import {useSettingsOptionHandlers} from '../../views/settings-panel/hooks/useSettingsOptionHandlers';
import {DEFAULT_SETTINGS, DISCLOSURE_BACK_PRIORITY, SETTINGS_DISCLOSURE_KEY_LIST, SETTINGS_DISCLOSURE_KEYS} from '../../views/settings-panel/constants';
import {useSettingsDisplayHandlers} from '../../views/settings-panel/hooks/useSettingsDisplayHandlers';

describe('native HLS startup settings', () => {
	it('includes every Settings disclosure in layered Back handling', () => {
		expect([...DISCLOSURE_BACK_PRIORITY].sort()).toEqual([...SETTINGS_DISCLOSURE_KEY_LIST].sort());
	});
	it('closes the timeout picker before leaving Settings', () => {
		const closeDisclosure = jest.fn();
		const {result} = renderHook(() => useSettingsDisplayHandlers({
			disclosures: {[SETTINGS_DISCLOSURE_KEYS.NATIVE_HLS_STARTUP_TIMEOUT]: true},
			closeDisclosure
		}));
		expect(result.current.handlePanelBack()).toBe(true);
		expect(closeDisclosure).toHaveBeenCalledWith(SETTINGS_DISCLOSURE_KEYS.NATIVE_HLS_STARTUP_TIMEOUT);
	});
	it('offers bounded timeout choices with a ten-second default', () => {
		expect(NATIVE_HLS_STARTUP_TIMEOUT_OPTIONS.map((option) => option.value)).toEqual(['5', '10', '15', '20', '30']);
		expect(DEFAULT_SETTINGS.nativeHlsStartupTimeoutSeconds).toBe('10');
	});
	it.each([undefined, null, false, {}, [], '', '12', 'Infinity', -1, 0, 90, NaN])('normalizes unsupported value %p', (value) => {
		expect(normalizeNativeHlsStartupTimeoutSeconds(value)).toBe('10');
	});
	it.each([5, 10, 15, 20, 30])('persists and snapshots %s seconds without changing an existing attempt', (seconds) => {
		writeBreezyfinSettings({nativeHlsStartupTimeoutSeconds: String(seconds)});
		const snapshot = buildPlayerPlaybackSettingsSnapshot({settings: readBreezyfinSettings()});
		writeBreezyfinSettings({nativeHlsStartupTimeoutSeconds: '5'});
		expect(snapshot.nativeHlsStartupTimeoutSeconds).toBe(String(seconds));
		expect(buildPlayerPlaybackSettingsSnapshot({settings: readBreezyfinSettings()}).nativeHlsStartupTimeoutSeconds).toBe('5');
		window.localStorage.clear();
	});
	it('keeps the normal watchdog for non-HLS and ineligible native sources', () => {
		expect(getPlaybackStartTimeoutMs({engine: 'native', nativeHlsFallbackTimeoutMs: 30000})).toBe(12000);
		expect(getPlaybackStartTimeoutMs({engine: 'native-hls', nativeHlsFallbackTimeoutMs: 0})).toBe(12000);
		expect(getPlaybackStartTimeoutMs({engine: 'hls.js', nativeHlsFallbackTimeoutMs: 30000})).toBe(12000);
	});
	it('saves the selected timeout through the existing settings handler', () => {
		const handleSettingChange = jest.fn();
		const close = jest.fn();
		const {result} = renderHook(() => useSettingsOptionHandlers({
			settings: DEFAULT_SETTINGS,
			handleSettingChange,
			closeNativeHlsStartupTimeoutPopup: close
		}));
		act(() => result.current.handleNativeHlsStartupTimeoutSelect({currentTarget: {dataset: {value: '20'}}}));
		expect(handleSettingChange).toHaveBeenCalledWith('nativeHlsStartupTimeoutSeconds', '20');
		expect(close).toHaveBeenCalledTimes(1);
	});
});
