import {cloneElement, useCallback} from 'react';
import Spotlight from '@enact/spotlight';
import PanelActionButton from '../../../components/PanelActionButton';
import {KeyCodes} from '../../../utils/keyCodes';
import {TECHNICAL_SETTINGS_HELP} from '../technicalSettingsHelp';
import css from '../../SettingsPanel.module.less';

const SettingsHelpRow = ({settingKey, help, children}) => {
	const handleHelp = useCallback((event) => {
		event.stopPropagation();
		help.show(settingKey, event.currentTarget);
	}, [help, settingKey]);
	const handleDirection = useCallback((event) => {
		const row = event.currentTarget;
		const fromHelp = Boolean(event.target.closest('[data-settings-help]'));
		const code = event.keyCode || event.which;
		let target = null;
		if (code === KeyCodes.RIGHT && !fromHelp) target = row.querySelector('[data-settings-help]');
		if (code === KeyCodes.LEFT && fromHelp) target = row.querySelector('[data-settings-primary]:not([aria-disabled="true"]):not([disabled])');
		if ((code === KeyCodes.UP || code === KeyCodes.DOWN) && fromHelp) {
			const rows = [...row.closest('[data-settings-content]').querySelectorAll('[data-settings-row]')];
			const index = rows.indexOf(row);
			const next = rows[index + (code === KeyCodes.DOWN ? 1 : -1)];
			target = next?.querySelector('[data-settings-primary]:not([aria-disabled="true"]):not([disabled])') ||
				next?.querySelector('[data-settings-help]') || next;
		}
		if (target && Spotlight.focus(target)) {
			event.preventDefault();
			event.stopPropagation();
			event.nativeEvent?.stopImmediatePropagation?.();
		}
	}, []);
	return (
		<div className={css.technicalSettingRow} data-settings-row onKeyDownCapture={handleDirection}>
			{cloneElement(children, {'data-settings-primary': true})}
			<PanelActionButton
				size="small"
				minWidth={false}
				focusEffect="static"
				className={css.settingHelpButton}
				data-settings-help
				aria-label={`Help: ${TECHNICAL_SETTINGS_HELP[settingKey].title}`}
				onClick={handleHelp}
			>?</PanelActionButton>
		</div>
	);
};

export default SettingsHelpRow;
