import BodyText from '@enact/sandstone/BodyText';
import Button from '../../../components/BreezyButton';
import HomeProfilePortrait from '../../../components/HomeProfilePortrait';
import jellyfinService from '../../../services/jellyfinService';
import {getSavedSessionKey} from '../../../utils/savedSessionIdentity';
import {useHomePermissions} from '../hooks/useHomePermissions';
import SettingsPopupFrame from './SettingsPopupFrame';
import css from '../../SettingsPanel.module.less';

const PermissionDialog = ({open, choice, busy, close, confirm, restore}) => {
	const name = choice?.entry?.username;
	const dialogs = {
		enable: ['Enable automatic switching?', 'Enable',
			'Check the code in Home → Settings → Media. Only enable if it matches ' + choice?.code + '. Anyone using Home can play as an allowed profile and change its watch history.'],
		disable: ['Disable automatic switching?', 'Disable',
			'Breezyfin will ask before switching. Saved profile permissions will remain on this TV.'],
		allow: ['Allow future account switching?', 'Allow',
			'When automatic switching is enabled, anyone using Breezyfin Home on this TV can play as ' + name + ' and change their watch history.'],
		all: ['Revoke all permissions?', 'Revoke all', 'Remove Home playback permissions for all saved accounts on this TV?'],
		revoke: ['Revoke permission?', 'Revoke', 'Remove the saved Home permission for ' + name + ' on this TV?']
	};
	const [title, label, message] = dialogs[choice?.operation] || [];
	return <SettingsPopupFrame noAnimation open={open} title={title} onClose={close} onHide={restore}>
		<BodyText className={css.popupMessage}>{busy ? 'Checking your account…' : message}</BodyText>
		<div className={css.popupActions}>
			<Button className={css.popupOption} onClick={close}>Cancel</Button>
			<Button className={css.popupOption} disabled={busy} onClick={confirm}>{label}</Button>
		</div>
	</SettingsPopupFrame>;
};

const SettingsIntegrations = (props) => {
	const {savedServers, loading, switching} = props;
	const permissions = useHomePermissions(props);
	const {automatic, helper, ask, message, serverId, grants, switchProfile} = permissions;
	return <>
		<section className={css.section}>
			<BodyText className={css.sectionTitle}>Breezyfin Home</BodyText>
			<div className={css.integrationStatus}>
				Home helper <span className={helper === 'Connected' ? css.permissionSaved : css.permissionBadge}>{helper}</span>
				Playback verification <span className={css.permissionBadge}>Required</span>
				<Button size="small" data-operation={automatic ? 'disable' : 'enable'} onClick={ask}>
					{automatic ? 'Automatic switching On' : 'Automatic switching Off'}
				</Button>
			</div>
			<BodyText className={css.integrationHint}>{automatic ? 'Paired Home can switch to allowed accounts on this TV. Other switches require confirmation.' :
				'Home asks before switching. To enable automatic switching, first check the code in Home → Settings → Media.'}</BodyText>
		</section>
		<section className={css.section}>
			<BodyText className={css.sectionTitle}>Playback permissions</BodyText>
			<BodyText className={css.sectionHint}>Switch to an account before allowing it. You can revoke permission for any saved account.</BodyText>
			{message && <div role="status">{message}</div>}
			{!grants && <div role="alert">Saved permissions are unavailable. Try again after checking device storage.</div>}
			{!loading && !serverId && <div role="alert">Cannot verify this server. Check your connection before allowing a profile.</div>}
			{!savedServers.length && <BodyText>No saved accounts. Sign in to manage permissions.</BodyText>}
			<div className={css.serverList}>
				{savedServers.map((entry, index) => {
					const id = getSavedSessionKey(entry);
					const allowed = grants?.[index];
					const expired = entry.sessionId && permissions.expired === entry.sessionId;
					const canGrant = entry.isActive && entry.sessionId && serverId && !loading && !switching && allowed === false;
					return <div key={id} className={css.permissionRow}>
						<HomeProfilePortrait account={{name: entry.username, avatar: jellyfinService.getSavedProfileAvatar(entry)}} />
						<div className={css.serverCardMain}>
							<div className={css.serverTitle}>{entry.username} {entry.isActive && <span className={css.permissionBadge}>Active</span>}</div>
							<div className={css.serverMeta}>{entry.serverName || 'Jellyfin'} — {entry.url}</div>
						</div>
						<span className={allowed ? css.permissionSaved : css.permissionBadge}>
							{expired ? 'Sign-in required' : allowed ? 'Permission saved' : allowed === undefined ? 'Unavailable' : 'Ask every time'}
						</span>
						{!allowed && !entry.isActive ?
							<Button size="small" data-server-key={id} data-index={index} disabled={Boolean(switching)} onClick={switchProfile}>
								{expired ? 'Sign in again' : 'Switch account'}
							</Button> :
							<Button size="small" data-operation={allowed ? 'revoke' : 'allow'} data-index={index}
								disabled={!allowed && !canGrant} onClick={ask}>{allowed ? 'Revoke' : 'Allow'}</Button>}
					</div>;
				})}
				<Button size="small" data-operation="all" onClick={ask}>Revoke all permissions</Button>
			</div>
		</section>
		<PermissionDialog {...permissions} />
	</>;
};

export default SettingsIntegrations;
