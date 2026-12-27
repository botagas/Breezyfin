import {useCallback, useState} from 'react';
import {usePanelBackHandler} from '../hooks/usePanelBackHandler';
import Spottable from '@enact/spotlight/Spottable';
import PanelActionButton from '../components/PanelActionButton';
import {useHomeLaunchFocus} from '../hooks/useHomeLaunchFocus';
import HomeProfilePortrait from '../components/HomeProfilePortrait';
import css from './profile-link-panel/ProfileLinkPanel.module.less';

const Card = Spottable('div');
const ProfileCard = ({account, selected, disabled, toggle}) => {
	const choose = useCallback(() => { if (!disabled) toggle(account.key); }, [disabled, toggle, account.key]);
	return <Card data-home-action="" aria-disabled={disabled} role="checkbox" aria-checked={selected} disabled={disabled} className={css.card}
		onClick={choose}>
		<HomeProfilePortrait account={account} />
		<strong>{account.name}</strong>
		<small>
			{account.error ? <span className={css.badge}>{account.error}</span> : <>
				<span className={selected ? css.selected : css.badge}>{selected ? '✓ Selected' : 'Select'}</span>
				{account.active && <span className={css.badge}>Active</span>}
			</>}
		</small>
	</Card>;
};

const ProfileLinkPanel = ({batch, onCancel}) => {
	const {accounts, host, slots, submit, stop} = batch;
	const eligible = accounts.filter((a) => !a.error);
	const [keys, setKeys] = useState(() => eligible.filter((a) => a.active).map((a) => a.key));
	const [page, setPage] = useState(0);
	const [step, setStep] = useState('select');
	const [automatic, setAutomatic] = useState(false);
	const toggleAutomatic = useCallback(() => setAutomatic((value) => !value), []);
	const [progress, setProgress] = useState(0);
	const pages = Math.ceil(accounts.length / 3);
	const limit = slots.length;
	const full = keys.length >= Math.min(limit, eligible.length);
	const toggle = useCallback((key) => setKeys((list) => list.includes(key) ? list.filter((k) => k !== key) :
		list.length < limit ? [...list, key] : list), [limit]);
	const back = useCallback(() => {
		if (step === 'select') onCancel();
		else if (step === 'review') setStep('select');
		else if (step === 'working') setStep('stop');
		else if (step === 'stop') setStep('working');
	}, [step, onCancel]);
	usePanelBackHandler(batch.registerBackHandler, back);
	const previous = useCallback(() => setPage((p) => (p + pages - 1) % pages), [pages]);
	const next = useCallback(() => setPage((p) => (p + 1) % pages), [pages]);
	const selectAll = useCallback(() => setKeys(full ? [] : eligible.slice(0, limit).map((a) => a.key)), [full, eligible, limit]);
	const review = useCallback(() => setStep('review'), []);
	const approve = useCallback(() => { setStep('working'); submit(keys, setProgress, automatic); }, [submit, keys, automatic]);
	const stopRemaining = useCallback(() => { stop(); setStep('stopping'); }, [stop]);
	return <section className={css.screen}>
		<div className={css.brand}>BREEZYFIN HOME / {host}</div>
		<Step key={step}>
			{step === 'select' && <>
				<h1>Link profiles to Home</h1>
				<p>{eligible.length ? 'Choose up to ' + limit + ' profiles. Your active Breezyfin account will stay the same.' :
					'No available profiles. Sign in again or check your connection.'}</p>
				<div className={css.row}>
					{accounts.slice(page * 3, page * 3 + 3).map((a) => <ProfileCard key={a.key} account={a}
						selected={keys.includes(a.key)} disabled={Boolean(a.error)} toggle={toggle} />)}
				</div>
				{accounts.length > 3 && <div>
					<PanelActionButton data-home-action="" onClick={previous}>Previous</PanelActionButton>
					{page + 1} / {Math.ceil(accounts.length / 3)}
					<PanelActionButton data-home-action="" onClick={next}>Next</PanelActionButton>
				</div>}
				{batch.pairing ? <div className={css.row}>
					<PanelActionButton data-home-action="" role="checkbox" aria-checked={automatic} onClick={toggleAutomatic}>
						{automatic ? '☑' : '☐'} Allow automatic playback switching for selected profiles
					</PanelActionButton>
				</div> : batch.supportsSwitching && <p>Linking only. Check pairing in Settings → Integrations.</p>}
				<PanelActionButton data-home-action="" onClick={back}>Cancel</PanelActionButton>
				<PanelActionButton data-home-action="" disabled={!eligible.length} onClick={selectAll}>
					{full ? 'Clear selection' : eligible.length > limit ? 'Select first ' + limit : 'Select all'}
				</PanelActionButton>
				<PanelActionButton data-home-action="" disabled={!keys.length} onClick={review}>Review ({keys.length})</PanelActionButton>
			</>}
			{step === 'review' && <>
				<h1>Approve linking?</h1>
				<p>Check each numbered code against Home. Anyone with the remote can use these profiles.</p>
				{keys.map((key, index) => <div className={css.code} key={key}>
					<span>{index + 1}. {accounts.find((a) => a.key === key).name}</span><b>{slots[index].code}</b>
				</div>)}
				{automatic && <div className={css.consent}>
					{!batch.pairing.paired && <strong>Compare the Home pairing code <span className={css.badge}>{batch.pairing.code}</span></strong>}
					<p>Anyone using Home can play as these profiles and change their watch history.
						Permissions apply after you save in Home.{!batch.pairing.paired && ' Pairing also enables previously saved permissions.'}</p>
				</div>}
				<PanelActionButton data-home-action="" onClick={back}>Back</PanelActionButton>
				<PanelActionButton data-home-action="" onClick={approve}>{automatic ? 'Approve and allow' : 'Approve'} ({keys.length})</PanelActionButton>
			</>}
			{step === 'stop' && <>
				<h1>Stop after this profile?</h1>
				<p>Already approved profiles will return to Home.</p>
				<PanelActionButton data-home-action="" onClick={back}>Continue</PanelActionButton>
				<PanelActionButton data-home-action="" onClick={stopRemaining}>Stop remaining</PanelActionButton>
			</>}
			{(step === 'working' || step === 'stopping') && <>
				<h1 role="status">Linking {progress + 1} of {keys.length}</h1>
				{step === 'working' ? <PanelActionButton data-home-action="" onClick={back}>Stop</PanelActionButton> : <p>Finishing current request…</p>}
			</>}
		</Step>
	</section>;
};

const Step = ({children}) => {
	const ref = useHomeLaunchFocus();
	return <div ref={ref}>{children}</div>;
};

export default ProfileLinkPanel;
