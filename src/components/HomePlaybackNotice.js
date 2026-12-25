import ProfileLinkPanel from '../views/ProfileLinkPanel';
import {useCallback, useEffect, useRef} from 'react';
import Popup from '@enact/sandstone/Popup';
import PanelActionButton from './PanelActionButton';
import {useHomeLaunchFocus} from '../hooks/useHomeLaunchFocus';
import {popupShellCss} from '../styles/popupStyles';
import css from '../views/profile-link-panel/ProfileLinkPanel.module.less';

const HomePlaybackNotice = ({notice, onCancel, onChooseAccount, onShown, onHidden}) => {
	const afterHide = useRef(null);
	const open = Boolean(notice);
	useEffect(() => { if (open) onShown(); }, [open, onShown]);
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
	return <Popup open={open} position="fullscreen" noAnimation no5WayClose
		onClose={cancel} onHide={finishAfterHide} css={popupShellCss}>
		{notice?.batch ? <ProfileLinkPanel key={notice.batch.id} batch={notice.batch} onCancel={notice.batch.dismiss} /> :
			notice ? <LaunchMessage key={notice.message} notice={notice} chooseAccount={chooseAccount} cancel={cancel} /> : null}
	</Popup>;
};

const LaunchMessage = ({notice, chooseAccount, cancel}) => {
	const content = useHomeLaunchFocus();
	return <section className={css.screen} ref={content}>
		<div className={css.brand}>BREEZYFIN HOME</div>
		{notice.account ? <h1>Choose a playback account</h1> : null}
		<p>{notice.message}</p>
		<div className={css.row}>
			{notice.account ? <PanelActionButton data-home-action="" onClick={chooseAccount}>Choose account</PanelActionButton> : null}
			<PanelActionButton data-home-action="" onClick={cancel}>{notice.account || notice.loading || notice.approve ? 'Cancel' : 'Close'}</PanelActionButton>
			{notice.approve ? <PanelActionButton data-home-action="" onClick={notice.approve}>Approve link</PanelActionButton> : null}
		</div>
	</section>;
};

export default HomePlaybackNotice;
