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
	const grant = choice?.operation === 'allow';
	const all = choice?.operation === 'all';
	const title = grant ? 'Allow future account switching?' : all ? 'Revoke all permissions?' : 'Revoke permission?';
	const message = grant ?
		'When automatic switching is enabled, anyone using Breezyfin Home on this TV could play as ' + name + ' and change their watch history.' :
		all ? 'Remove Home playback permissions for all saved accounts on this TV?' :
			'Remove the saved Home permission for ' + name + ' on this TV?';
	return <SettingsPopupFrame noAnimation open={open} title={title} onClose={close} onHide={restore}>
		<BodyText className={css.popupMessage}>{busy ? 'Checking your account…' : message}</BodyText>
		<div className={css.popupActions}>
			<Button className={css.popupOption} onClick={close}>Cancel</Button>
			<Button className={css.popupOption} disabled={busy} onClick={confirm}>{grant ? 'Allow' : all ? 'Revoke all' : 'Revoke'}</Button>
		</div>
	</SettingsPopupFrame>;
};

const SettingsIntegrations = (props) => {
	const {savedServers, loading, switching} = props;
	const permissions = useHomePermissions(props);
	const {helper, ask, message, serverId, grants, switchProfile} = permissions;
	return <>
		<section className={css.section}>
			<BodyText className={css.sectionTitle}>Breezyfin Home</BodyText>
			<div className={css.integrationStatus}>
				Home helper <span className={helper === 'Connected' ? css.permissionSaved : css.permissionBadge}>{helper}</span>
				Playback verification <span className={css.permissionBadge}>Required</span>
				Automatic switching <span className={css.permissionBadge}>Off</span>
			</div>
			<BodyText className={css.integrationHint}>Home still asks before switching accounts. Permissions apply only to this TV.</BodyText>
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
