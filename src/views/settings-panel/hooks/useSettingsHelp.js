import {useCallback, useEffect, useRef, useState} from 'react';
import Spotlight from '@enact/spotlight';
import {SETTINGS_DISCLOSURE_KEYS} from '../constants';
import {TECHNICAL_SETTINGS_HELP} from '../technicalSettingsHelp';

export const useSettingsHelp = ({isActive, disclosures, openDisclosure, closeDisclosure}) => {
	const [settingKey, setSettingKey] = useState(null);
	const originRef = useRef(null);
	const activeRef = useRef(isActive);
	activeRef.current = isActive;
	const open = disclosures[SETTINGS_DISCLOSURE_KEYS.TECHNICAL_HELP] === true;
	const close = useCallback(() => closeDisclosure(SETTINGS_DISCLOSURE_KEYS.TECHNICAL_HELP), [closeDisclosure]);
	useEffect(() => {
		if (!isActive && open) close();
	}, [close, isActive, open]);
	const show = useCallback((key, origin) => {
		if (!activeRef.current || !TECHNICAL_SETTINGS_HELP[key]) return;
		originRef.current = origin;
		setSettingKey(key);
		openDisclosure(SETTINGS_DISCLOSURE_KEYS.TECHNICAL_HELP);
	}, [openDisclosure]);
	const onHide = useCallback(() => {
		const origin = originRef.current;
		originRef.current = null;
		setSettingKey(null);
		if (activeRef.current && origin?.isConnected) Spotlight.focus(origin);
	}, []);
	return {open: open && isActive, close, show, onHide, content: TECHNICAL_SETTINGS_HELP[settingKey]};
};
