import ProfileLinkPanel from '../views/ProfileLinkPanel';
import {useCallback, useEffect, useRef} from 'react';
import Popup from '@enact/sandstone/Popup';
import BodyText from '@enact/sandstone/BodyText';
import PanelActionButton from './PanelActionButton';
import {usePopupInitialFocus} from '../hooks/usePopupInitialFocus';
import {popupShellCss} from '../styles/popupStyles';
import popupStyles from '../styles/popupStyles.module.less';

const HomePlaybackNotice = ({notice, onCancel, onChooseAccount, onShown, onHidden}) => {
	const content = useRef(null);
	const afterHide = useRef(null);
	usePopupInitialFocus(Boolean(notice && !notice.batch), content);
	const open = Boolean(notice);
	useEffect(() => { if (open) onShown(); }, [open, onShown]);
	useEffect(() => notice?.batch ? onHidden : undefined, [notice?.batch, onHidden]);
	const finishAfterHide = useCallback(() => {
		const action = afterHide.current;
		afterHide.current = null;
		onHidden();
		action?.();
	}, [onHidden]);
	const cancel = useCallback(() => { afterHide.current = null; onCancel(); }, [onCancel]);
	const chooseAccount = useCallback(() => {
		afterHide.current = onChooseAccount;
		onChooseAccount({hideOnly: true});
	}, [onChooseAccount]);
	if (notice?.batch) return <ProfileLinkPanel key={notice.batch.id} batch={notice.batch} onCancel={notice.batch.dismiss} />;
	return <Popup open={Boolean(notice)} onClose={cancel} onHide={finishAfterHide} css={popupShellCss}>
		<div ref={content} className={popupStyles.popupSurface}>
			<BodyText>{notice?.message || ''}</BodyText>
			{notice?.account ? <PanelActionButton onClick={chooseAccount}>Choose account</PanelActionButton> : null}
			<PanelActionButton onClick={cancel}>{notice?.account || notice?.loading || notice?.approve ? 'Cancel' : 'Close'}</PanelActionButton>
			{notice?.approve ? <PanelActionButton onClick={notice.approve}>Approve link</PanelActionButton> : null}
		</div>
	</Popup>;
};

export default HomePlaybackNotice;
