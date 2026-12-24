import SelectionOptionButton from '../../../components/SelectionOptionButton';
import SettingsPopupFrame from './SettingsPopupFrame';
import css from '../../SettingsPanel.module.less';

const SettingsOptionPickerPopup = ({open, onClose, title, options, value, valueAttribute = 'value', onSelect}) => (
	<SettingsPopupFrame open={open} onClose={onClose} title={title}>
		<div className={css.popupOptions}>
			{options.map((option) => (
				<SelectionOptionButton
					key={option.value}
					{...{[`data-${valueAttribute}`]: option.value}}
					className={css.popupOption}
					selected={value === option.value}
					onClick={onSelect}
				>
					{option.label}
				</SelectionOptionButton>
			))}
		</div>
	</SettingsPopupFrame>
);

export default SettingsOptionPickerPopup;
