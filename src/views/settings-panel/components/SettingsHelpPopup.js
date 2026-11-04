import BodyText from '@enact/sandstone/BodyText';
import PanelActionButton from '../../../components/PanelActionButton';
import SettingsPopupFrame from './SettingsPopupFrame';
import css from '../../SettingsPanel.module.less';

const SettingsHelpPopup = ({open, close, onHide, content}) => (
	<SettingsPopupFrame open={open} onClose={close} onHide={onHide} title={content?.title || 'Setting Help'}>
		<BodyText className={css.popupMessage}>{content?.text}</BodyText>
		<div className={css.popupActions}>
			<PanelActionButton onClick={close}>Close</PanelActionButton>
		</div>
	</SettingsPopupFrame>
);

export default SettingsHelpPopup;
