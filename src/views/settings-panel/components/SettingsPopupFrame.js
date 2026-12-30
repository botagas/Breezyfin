import {useRef} from 'react';
import BodyText from '@enact/sandstone/BodyText';
import Popup from '../../../components/BreezyPopup';
import {usePopupInitialFocus} from '../../../hooks/usePopupInitialFocus';
import {popupShellCss} from '../../../styles/popupStyles';
import popupStyles from '../../../styles/popupStyles.module.less';
import css from '../../SettingsPanel.module.less';

const SettingsPopupFrame = ({open, onClose, onHide, title, children, noAnimation = false}) => {
	const contentRef = useRef(null);
	usePopupInitialFocus(open, contentRef, {focusOnMount: noAnimation});
	return (
		<Popup open={open} noAnimation={noAnimation} onClose={onClose} onHide={onHide} css={popupShellCss}>
			<div ref={contentRef} data-popup-focus-scope className={`${popupStyles.popupSurface} ${css.popupContent}`}>
				<BodyText className={css.popupTitle}>{title}</BodyText>
				{children}
			</div>
		</Popup>
	);
};

export default SettingsPopupFrame;
