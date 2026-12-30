import {useCallback, useEffect, useRef, useState} from 'react';
import {spotlightDefaultClass} from '@enact/spotlight/SpotlightContainerDecorator';
import Popup from './BreezyPopup';
import HomeProfilePortrait from './HomeProfilePortrait';
import ProfileLinkPanel from '../views/ProfileLinkPanel';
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
		afterHide.current = notice?.reauthenticationKey ?
			() => onChooseAccount({reauthenticationKey: notice.reauthenticationKey}) : onChooseAccount;
		onChooseAccount({hideOnly: true});
	}, [onChooseAccount, notice]);
	return <Popup open={open} position="fullscreen" noAnimation no5WayClose
		onClose={cancel} onHide={finishAfterHide} css={popupShellCss}>
		{notice?.batch ? <ProfileLinkPanel key={notice.batch.id} batch={notice.batch} onCancel={notice.batch.dismiss} /> :
			notice ? <LaunchMessage key={notice.message} notice={notice} chooseAccount={chooseAccount} cancel={cancel} /> : null}
	</Popup>;
};

const Summary = ({profile, requested}) => (
	<div className={css.card}>
		<HomeProfilePortrait account={profile} />
		<strong>{profile.name}</strong>
		<small><span className={requested ? css.selected : css.badge}>{requested ? 'Requested' : 'Current'}</span></small>
	</div>
);

const LaunchMessage = ({notice, chooseAccount, cancel}) => {
	const content = useHomeLaunchFocus(Boolean(notice.profiles));
	const [consent, setConsent] = useState(false);
	const toggleConsent = useCallback(() => setConsent((value) => !value), []);
	const confirm = useCallback(() => notice.action(!notice.authorizationSaved && consent), [notice, consent]);
	return <section className={css.screen} ref={content}>
		<div className={css.brand}>BREEZYFIN HOME</div>
		{notice.title ? <h1>{notice.title}</h1> : null}
		<p>{notice.message}</p>
		{notice.profiles && <div className={css.row}>
			<Summary profile={notice.profiles.from} />
			<svg className={css.arrow} viewBox="0 0 24 24" aria-hidden="true">
				<path d="M3 12h17m-7-7 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2" />
			</svg>
			<Summary profile={notice.profiles.to} requested />
		</div>}
		{notice.profiles && <div className={css.consent}>
			{notice.authorizationSaved ? <span className={css.selected}>Permission saved</span> :
				<PanelActionButton role="checkbox" aria-checked={consent} data-home-action="" onClick={toggleConsent}>
					{consent ? '☑' : '☐'} Allow future automatic switches to {notice.profiles.to.name}
				</PanelActionButton>}
			<p>With automatic switching enabled, anyone using paired Home on this TV can play as this profile. Manage permission in Settings → Integrations.</p>
		</div>}
		<div className={css.row}>
			{notice.account || notice.action ? (
				<PanelActionButton
					className={spotlightDefaultClass}
					data-home-action=""
					data-home-primary=""
					onClick={notice.profiles ? confirm : notice.action || chooseAccount}
				>
					{notice.label || 'Choose account'}
				</PanelActionButton>
			) : null}
			<PanelActionButton data-home-action="" onClick={cancel}>{notice.account || notice.action || notice.loading || notice.approve ? 'Cancel' : 'Close'}</PanelActionButton>
			{notice.approve ? <PanelActionButton data-home-action="" onClick={notice.approve}>Approve link</PanelActionButton> : null}
		</div>
	</section>;
};

export default HomePlaybackNotice;
