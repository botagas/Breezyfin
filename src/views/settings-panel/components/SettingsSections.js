import {useCallback, useState} from 'react';
import Spinner from '@enact/sandstone/Spinner';
import BodyText from '@enact/sandstone/BodyText';
import Button from '../../../components/BreezyButton';
import PanelTabNavigation from '../../../components/PanelTabNavigation';
import {HOME_ROW_ORDER} from '../../../constants/homeRows';
import {
	DEFAULT_SETTINGS_TAB_KEY,
	getAssSubtitleRendererControlState,
	getBitmapSubtitleRendererControlState,
	getSettingsSectionKeys,
	getSubtitleBurnInFormatsControlState,
	isSettingsTabKey,
	isSmartSubtitleHandlingEnabled,
	SETTINGS_TABS
} from '../utils/settingsViewModel';
import {SettingsItem as Item, SettingsSwitchItem as SwitchItem} from './SettingsStaticItems';
import css from '../../SettingsPanel.module.less';
import SettingsIntegrations from './SettingsIntegrations';
import SettingsHelpRow from './SettingsHelpRow';

const SETTINGS_PANEL_TABS = SETTINGS_TABS.map((tab) => ({id: tab.key, label: tab.label}));

const SettingsSections = ({
	homePermissions,
	help,
	openNativeHlsStartupTimeoutPopup,
	loading,
	serverInfo,
	serverUrl,
	savedServers,
	switchingServerId,
	handleSwitchServerClick,
	handleForgetServerClick,
	settings,
	integrationPreferences,
	handleToggleServerHome,
	handleToggleWatchlist,
	homeRowToggleHandlers,
	moveHomeRowUp,
	moveHomeRowDown,
	getHomeRowLabel,
	userInfo,
	openLogoutConfirm,
	settingToggleHandlers,
	getPlayNextPromptModeLabel,
	openPlayNextPromptModePopup,
	getLanguageLabel,
	openAudioLangPopup,
	openSubtitleLangPopup,
	subtitleBurnInTextCodecsLabel,
	openSubtitleBurnInTextCodecsPopup,
	assSubtitleRendererLabel,
	openAssSubtitleRendererPopup,
	bitmapSubtitleRendererLabel,
	openBitmapSubtitleRendererPopup,
	subtitleOverlayFontSizeLabel,
							  subtitleOverlayOffsetYLabel,
							  subtitleOverlayOffsetXLabel,
	subtitleOverlayBackgroundLabel,
	subtitleOverlayWeightLabel,
	subtitleOverlayTextColorLabel,
	subtitleOverlayBorderStyleLabel,
	subtitleOverlayBorderColorLabel,
	subtitleOverlayBorderStrengthLabel,
	subtitleOverlayOutlineSizeLabel,
	subtitleOverlayShadowDistanceLabel,
	subtitleOverlayShadowAngleLabel,
	openSubtitleOverlaySizePopup,
							  openSubtitleOverlayOffsetYPopup,
							  openSubtitleOverlayOffsetXPopup,
	openSubtitleOverlayBackgroundPopup,
	openSubtitleOverlayWeightPopup,
	openSubtitleOverlayTextColorPopup,
	openSubtitleOverlayBorderStylePopup,
	openSubtitleOverlayBorderColorPopup,
	openSubtitleOverlayBorderStrengthPopup,
	openSubtitleOverlayOutlineSizePopup,
	openSubtitleOverlayShadowDistancePopup,
	openSubtitleOverlayShadowAnglePopup,
	getBitrateLabel,
	openBitratePopup,
	getNavbarThemeLabel,
	openNavbarThemePopup,
	screensaverTimeoutLabel,
	openScreensaverTimeoutPopup,
	appVersion,
	webosVersionLabel,
	capabilityProbeLabel,
	getCapabilityProbeRefreshPeriodLabel,
	openCapabilityProbeRefreshPopup,
	handleRefreshCapabilitiesNow,
	dynamicRangeLabel,
	dolbyVisionMkvLabel,
	webpImageDecodeLabel,
	videoCodecsLabel,
	audioCodecsLabel,
	atmosLabel,
	hdAudioLabel,
	maxAudioChannelsLabel,
	maxStreamingBitrateLabel,
	appLogCount,
	cacheWipeInProgress,
	openLogsPopup,
	openWipeCacheConfirm,
	openWipeCacheKeepLoginConfirm,
                              isNonStableBuild = false,
                              activeTabKey = DEFAULT_SETTINGS_TAB_KEY,
                              onActiveTabChange
}) => {
	const [expandedCapabilityRows, setExpandedCapabilityRows] = useState({
		videoCodecs: false,
		audioCodecs: false
	});
	const activeSectionKeys = getSettingsSectionKeys(activeTabKey);
	const userIdLabel = userInfo?.Id ? `${userInfo.Id.substring(0, 8)}...` : 'Unknown';
	const smartSubtitleTranscodingEnabled = isSmartSubtitleHandlingEnabled(settings);
	const assSubtitleRendererControl = getAssSubtitleRendererControlState(settings, assSubtitleRendererLabel);
	const bitmapSubtitleRendererControl = getBitmapSubtitleRendererControlState(settings, bitmapSubtitleRendererLabel);
	const subtitleBurnInFormatsControl = getSubtitleBurnInFormatsControlState(settings, subtitleBurnInTextCodecsLabel);

	const handleTabClick = useCallback((tabKey) => {
		if (!tabKey || !isSettingsTabKey(tabKey)) return;
        onActiveTabChange(tabKey);
    }, [onActiveTabChange]);

	const shouldRenderSection = useCallback(
		(sectionKey) => activeSectionKeys.includes(sectionKey),
		[activeSectionKeys]
	);

	const toggleCapabilityRow = useCallback((key) => {
		setExpandedCapabilityRows((current) => ({
			...current,
			[key]: !current[key]
		}));
	}, []);
	const handleToggleVideoCodecs = useCallback(() => toggleCapabilityRow('videoCodecs'), [toggleCapabilityRow]);
	const handleToggleAudioCodecs = useCallback(() => toggleCapabilityRow('audioCodecs'), [toggleCapabilityRow]);

	return (
		<div className={css.content} data-settings-content>
			<PanelTabNavigation
				activeId={activeTabKey}
				ariaLabel="Settings categories"
				onSelect={handleTabClick}
				spotlightIdPrefix="settings-tab"
				tabs={SETTINGS_PANEL_TABS}
			/>

			{shouldRenderSection('integrations') ? (
				<SettingsIntegrations {...homePermissions} savedServers={savedServers} serverInfo={serverInfo}
					loading={loading} switching={switchingServerId} />
			) : null}

			{shouldRenderSection('serverInfo') ? (
				<section className={css.section}>
					<BodyText className={css.sectionTitle}>Server Information</BodyText>
					{loading ? (
						<div className={css.loadingItem}>
							<Spinner size="small" />
						</div>
					) : (
						<>
							<Item data-settings-row className={css.infoItem} label="Server Name" slotAfter={serverInfo?.ServerName || 'Unknown'} />
							<Item data-settings-row className={css.infoItem} label="Server Version" slotAfter={serverInfo?.Version || 'Unknown'} />
							<Item data-settings-row className={css.infoItem} label="Server URL" slotAfter={serverUrl || 'Not connected'} />
						</>
					)}
				</section>
			) : null}

			{shouldRenderSection('savedServers') ? (
				<section className={css.section}>
					<BodyText className={css.sectionTitle}>Saved Servers</BodyText>
					{savedServers.length === 0 && (
						<BodyText className={css.mutedText}>No saved servers yet. Sign in to add one.</BodyText>
					)}
					<div className={css.serverList}>
						{savedServers.map((entry) => {
							const key = `${entry.serverId}:${entry.userId}`;
							return (
								<div key={key} className={`${css.serverCard} ${entry.isActive ? css.activeCard : ''}`}>
									<div className={css.serverCardMain}>
										<div className={css.serverTitle}>{entry.serverName || 'Jellyfin Server'}</div>
										<div className={css.serverMeta}>{entry.username} - {entry.url}</div>
									</div>
									<div className={css.serverCardActions}>
										<Button
											size="small"
											minWidth={false}
											data-server-key={key}
											onClick={handleSwitchServerClick}
											selected={switchingServerId === key}
										>
											{entry.isActive ? 'Active' : switchingServerId === key ? 'Switching...' : 'Switch'}
										</Button>
										<Button
											size="small"
											minWidth={false}
											data-server-key={key}
											onClick={handleForgetServerClick}
										>
											Forget
										</Button>
									</div>
								</div>
							);
						})}
					</div>
				</section>
			) : null}

			{shouldRenderSection('account') ? (
				<section className={css.section}>
					<BodyText className={css.sectionTitle}>Account</BodyText>
					{loading ? (
						<div className={css.loadingItem}>
							<Spinner size="small" />
						</div>
					) : (
						<>
							<Item data-settings-row className={css.infoItem} label="Username" slotAfter={userInfo?.Name || 'Unknown'} />
							<Item data-settings-row className={css.infoItem} label="User ID" slotAfter={userIdLabel} />
							<Button
								className={css.logoutButton}
								onClick={openLogoutConfirm}
								icon="closex"
							>
								Sign Out
							</Button>
						</>
					)}
				</section>
			) : null}

			{shouldRenderSection('homeRows') ? (
				<section className={css.section}>
					<BodyText className={css.sectionTitle}>Home Rows</BodyText>
					<SwitchItem data-settings-row
						className={css.switchItem}
						selected={integrationPreferences?.homeSource === 'server'}
						onToggle={handleToggleServerHome}
					>
						Use server-configured Home rows
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						selected={integrationPreferences?.watchlistEnabled === true}
						onToggle={handleToggleWatchlist}
					>
						Likes watchlist
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						selected={settings.homeRows?.recentlyAdded !== false}
						onToggle={homeRowToggleHandlers.recentlyAdded}
					>
						Recently Added
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						selected={settings.homeRows?.continueWatching !== false}
						onToggle={homeRowToggleHandlers.continueWatching}
					>
						Continue Watching
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						selected={settings.homeRows?.nextUp !== false}
						onToggle={homeRowToggleHandlers.nextUp}
					>
						Next Up
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						selected={settings.homeRows?.latestMovies !== false}
						onToggle={homeRowToggleHandlers.latestMovies}
					>
						Latest Movies
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						selected={settings.homeRows?.latestShows !== false}
						onToggle={homeRowToggleHandlers.latestShows}
					>
						Latest TV Shows
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						selected={settings.homeRows?.myRequests !== false}
						onToggle={homeRowToggleHandlers.myRequests}
					>
						My Requests
					</SwitchItem>
					<div className={css.rowOrderHeader}>Row Order</div>
					<div className={css.rowOrderList}>
						{(settings.homeRowOrder || HOME_ROW_ORDER).map((rowKey, index, list) => (
							<div key={rowKey} className={css.rowOrderItem}>
								<BodyText className={css.rowOrderLabel}>{getHomeRowLabel(rowKey)}</BodyText>
								<div className={css.rowOrderActions}>
									<Button
										size="small"
										minWidth={false}
										disabled={index === 0}
										data-row-key={rowKey}
										onClick={moveHomeRowUp}
									>
										Up
									</Button>
									<Button
										size="small"
										minWidth={false}
										disabled={index === list.length - 1}
										data-row-key={rowKey}
										onClick={moveHomeRowDown}
									>
										Down
									</Button>
								</div>
							</div>
						))}
					</div>
				</section>
			) : null}

			{shouldRenderSection('playback') ? (
				<section className={css.section}>
					<BodyText className={css.sectionTitle}>Playback</BodyText>
					<SettingsHelpRow settingKey="nativeHlsStartupTimeoutSeconds" help={help}>
						<Item className={css.settingItem} label="Native HLS Startup Timeout" slotAfter={`${settings.nativeHlsStartupTimeoutSeconds} seconds`} onClick={openNativeHlsStartupTimeoutPopup} />
					</SettingsHelpRow>
					<Item data-settings-row
						className={css.settingItem}
						label="Preferred Audio Language"
						slotAfter={getLanguageLabel(settings.preferredAudioLanguage)}
						onClick={openAudioLangPopup}
					/>
					<SwitchItem data-settings-row
						className={css.switchItem}
						onToggle={settingToggleHandlers.autoPlayNext}
						selected={settings.autoPlayNext}
					>
						Auto-play Next Episode
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						onToggle={settingToggleHandlers.showPlayNextPrompt}
						selected={settings.showPlayNextPrompt !== false}
					>
						Show Play Next Prompt
					</SwitchItem>
					<Item data-settings-row
						className={css.settingItem}
						label="Play Next Prompt Mode"
						slotAfter={getPlayNextPromptModeLabel(settings.playNextPromptMode)}
						onClick={openPlayNextPromptModePopup}
					/>
					<SwitchItem data-settings-row
						className={css.switchItem}
						onToggle={settingToggleHandlers.skipIntro}
						selected={settings.skipIntro}
					>
						Show Skip Intro/Recap Prompt
					</SwitchItem>
				</section>
			) : null}

			{shouldRenderSection('transcoding') ? (
				<section className={css.section}>
					<BodyText className={css.sectionTitle}>Transcoding</BodyText>
					<SettingsHelpRow settingKey="maxBitrate" help={help}>
						<Item
							className={css.settingItem}
							label="Maximum Bitrate"
							slotAfter={getBitrateLabel(settings.maxBitrate)}
							onClick={openBitratePopup}
						/>
					</SettingsHelpRow>
					<SettingsHelpRow settingKey="enableTranscoding" help={help}>
						<SwitchItem
							className={css.switchItem}
							onToggle={settingToggleHandlers.enableTranscoding}
							selected={settings.enableTranscoding}
						>
							Enable Transcoding
						</SwitchItem>
					</SettingsHelpRow>
					<SettingsHelpRow settingKey="forceTranscoding" help={help}>
						<SwitchItem
							className={css.switchItem}
							onToggle={settingToggleHandlers.forceTranscoding}
							selected={settings.forceTranscoding}
						>
							Force Transcoding (always)
						</SwitchItem>
					</SettingsHelpRow>
					<SettingsHelpRow settingKey="enableFmp4HlsContainerPreference" help={help}>
						<SwitchItem
							className={css.switchItem}
							onToggle={settingToggleHandlers.enableFmp4HlsContainerPreference}
							selected={settings.enableFmp4HlsContainerPreference === true}
						>
							Enable fMP4-HLS container preference
						</SwitchItem>
					</SettingsHelpRow>
					<SettingsHelpRow settingKey="forceFmp4HlsContainerPreference" help={help}>
						<SwitchItem
							className={css.switchItem}
							onToggle={settingToggleHandlers.forceFmp4HlsContainerPreference}
							selected={settings.forceFmp4HlsContainerPreference === true}
						>
							Force fMP4-HLS container preference
						</SwitchItem>
					</SettingsHelpRow>
				</section>
			) : null}

			{shouldRenderSection('subtitles') ? (
				<section className={css.section}>
					<BodyText className={css.sectionTitle}>Subtitles</BodyText>
					<Item data-settings-row
						className={css.settingItem}
						label="Preferred Subtitle Language"
						slotAfter={getLanguageLabel(settings.preferredSubtitleLanguage)}
						onClick={openSubtitleLangPopup}
					/>
					<SettingsHelpRow settingKey="smartSubtitleTranscoding" help={help}>
						<SwitchItem
							className={css.switchItem}
							onToggle={settingToggleHandlers.smartSubtitleTranscoding}
							selected={smartSubtitleTranscodingEnabled}
						>
							Smart Subtitle Handling
						</SwitchItem>
					</SettingsHelpRow>
					<SettingsHelpRow settingKey="assSubtitleRenderer" help={help}>
						<Item
							className={css.settingItem}
							label="ASS/SSA Subtitle Renderer"
							disabled={!assSubtitleRendererControl.enabled}
							slotAfter={assSubtitleRendererControl.label}
							onClick={assSubtitleRendererControl.enabled ? openAssSubtitleRendererPopup : null}
						/>
					</SettingsHelpRow>
					<SettingsHelpRow settingKey="bitmapSubtitleRenderer" help={help}>
						<Item
							className={css.settingItem}
							label="Bitmap Subtitle Renderer"
							disabled={!bitmapSubtitleRendererControl.enabled}
							slotAfter={bitmapSubtitleRendererControl.label}
							onClick={bitmapSubtitleRendererControl.enabled ? openBitmapSubtitleRendererPopup : null}
						/>
					</SettingsHelpRow>
					<SettingsHelpRow settingKey="enableSubtitleBurnIn" help={help}>
						<SwitchItem
							className={css.switchItem}
							onToggle={settingToggleHandlers.enableSubtitleBurnIn}
							disabled={smartSubtitleTranscodingEnabled}
							selected={settings.enableSubtitleBurnIn !== false}
						>
							Manual Subtitle Burn-in
						</SwitchItem>
					</SettingsHelpRow>
					<SettingsHelpRow settingKey="forceTranscodingWithSubtitles" help={help}>
						<SwitchItem
							className={css.switchItem}
							onToggle={settingToggleHandlers.forceTranscodingWithSubtitles}
							selected={settings.forceTranscodingWithSubtitles}
						>
							Force Subtitle Burn-in on HDR/DV
						</SwitchItem>
					</SettingsHelpRow>
					<SettingsHelpRow settingKey="subtitleBurnInTextCodecs" help={help}>
						<Item
							className={css.settingItem}
							label="Subtitle Burn-in Formats"
							disabled={!subtitleBurnInFormatsControl.enabled}
							slotAfter={subtitleBurnInFormatsControl.label}
							onClick={subtitleBurnInFormatsControl.enabled ? openSubtitleBurnInTextCodecsPopup : null}
						/>
					</SettingsHelpRow>
				</section>
			) : null}

			{shouldRenderSection('subtitleAppearance') ? (
				<section className={css.section}>
					<BodyText className={css.sectionTitle}>Breezyfin Subtitle Appearance</BodyText>
					<Item data-settings-row
						className={css.settingItem}
						label="Breezyfin Subtitle Font Size"
						slotAfter={subtitleOverlayFontSizeLabel}
						onClick={openSubtitleOverlaySizePopup}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Breezyfin Subtitle Vertical Offset"
						slotAfter={subtitleOverlayOffsetYLabel}
						onClick={openSubtitleOverlayOffsetYPopup}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Breezyfin Subtitle Horizontal Offset"
						slotAfter={subtitleOverlayOffsetXLabel}
						onClick={openSubtitleOverlayOffsetXPopup}
					/>
					<SwitchItem data-settings-row
						className={css.switchItem}
						onToggle={settingToggleHandlers.subtitleOverlayOffsetStyled}
						selected={settings.subtitleOverlayOffsetStyled === true}
					>
						Apply Offsets to Entire Styled Layer
					</SwitchItem>
					<Item data-settings-row
						className={css.settingItem}
						label="Breezyfin Subtitle Background"
						slotAfter={subtitleOverlayBackgroundLabel}
						onClick={openSubtitleOverlayBackgroundPopup}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Breezyfin Subtitle Font Weight"
						slotAfter={subtitleOverlayWeightLabel}
						onClick={openSubtitleOverlayWeightPopup}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Breezyfin Subtitle Text Color"
						slotAfter={subtitleOverlayTextColorLabel}
						onClick={openSubtitleOverlayTextColorPopup}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Breezyfin Subtitle Border Style"
						slotAfter={subtitleOverlayBorderStyleLabel}
						onClick={openSubtitleOverlayBorderStylePopup}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Breezyfin Subtitle Border Color"
						slotAfter={subtitleOverlayBorderColorLabel}
						onClick={openSubtitleOverlayBorderColorPopup}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Breezyfin Subtitle Box Border Strength"
						slotAfter={subtitleOverlayBorderStrengthLabel}
						onClick={openSubtitleOverlayBorderStrengthPopup}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Breezyfin Subtitle Outline Size"
						slotAfter={subtitleOverlayOutlineSizeLabel}
						onClick={openSubtitleOverlayOutlineSizePopup}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Breezyfin Subtitle Shadow Distance"
						slotAfter={subtitleOverlayShadowDistanceLabel}
						onClick={openSubtitleOverlayShadowDistancePopup}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Breezyfin Subtitle Shadow Angle"
						slotAfter={subtitleOverlayShadowAngleLabel}
						onClick={openSubtitleOverlayShadowAnglePopup}
					/>
				</section>
			) : null}

			{shouldRenderSection('display') ? (
				<section className={css.section}>
					<BodyText className={css.sectionTitle}>Display</BodyText>
					<Item data-settings-row
						className={css.settingItem}
						label="Navigation Theme"
						slotAfter={getNavbarThemeLabel(settings.navbarTheme)}
						onClick={openNavbarThemePopup}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Screensaver"
						slotAfter={screensaverTimeoutLabel}
						onClick={openScreensaverTimeoutPopup}
					/>
					<SwitchItem data-settings-row
						className={css.switchItem}
						onToggle={settingToggleHandlers.showBackdrops}
						selected={settings.showBackdrops}
					>
						Show Background Images
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						onToggle={settingToggleHandlers.showSeasonImages}
						selected={settings.showSeasonImages === true}
					>
						Show Season Card Images (Elegant)
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						onToggle={settingToggleHandlers.useSidewaysEpisodeList}
						selected={settings.useSidewaysEpisodeList !== false}
					>
						Sideways Episode List (Elegant)
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						onToggle={settingToggleHandlers.disableAnimations}
						selected={settings.disableAnimations}
					>
						Disable Animations (Performance Mode)
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						onToggle={settingToggleHandlers.disableAllAnimations}
						selected={settings.disableAllAnimations}
					>
						Disable ALL Animations (Performance+ Mode)
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						onToggle={settingToggleHandlers.showMediaBar}
						selected={settings.showMediaBar !== false}
					>
						Show Media Bar on Home
					</SwitchItem>
				</section>
			) : null}

			{shouldRenderSection('about') ? (
				<section className={css.section}>
					<BodyText className={css.sectionTitle}>About</BodyText>
					<Item data-settings-row className={css.infoItem} label="App Version" slotAfter={appVersion} />
					<Item data-settings-row className={css.infoItem} label="Platform" slotAfter="webOS TV" />
					<Item data-settings-row className={css.infoItem} label="webOS Version" slotAfter={webosVersionLabel} />
				</section>
			) : null}

			{shouldRenderSection('diagnostics') ? (
				<section className={css.section}>
					<BodyText className={css.sectionTitle}>Diagnostics</BodyText>
					<SwitchItem data-settings-row
						className={css.switchItem}
						onToggle={settingToggleHandlers.enableDiagnostics}
						selected={settings.enableDiagnostics === true}
					>
						Enable Diagnostics
					</SwitchItem>
					<BodyText className={css.sectionHint}>
						Enables runtime metrics and persistent troubleshooting logs. This may affect TV performance.
					</BodyText>
					<SwitchItem data-settings-row
						className={css.switchItem}
						disabled={settings.enableDiagnostics !== true}
						onToggle={settingToggleHandlers.showPerformanceOverlay}
						selected={settings.showPerformanceOverlay === true}
					>
						Performance Overlay (FPS/Input)
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						disabled={settings.enableDiagnostics !== true}
						onToggle={settingToggleHandlers.showExtendedPlayerDebugOverlay}
						selected={settings.showExtendedPlayerDebugOverlay === true}
					>
						Extended Player Debug Metrics
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						disabled={settings.enableDiagnostics !== true}
						onToggle={settingToggleHandlers.showFocusDebugOverlay}
						selected={settings.showFocusDebugOverlay === true}
					>
						Focus Debug Overlay (All Panels)
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						disabled={settings.enableDiagnostics !== true}
						onToggle={settingToggleHandlers.verboseAppLogs}
						selected={settings.verboseAppLogs === true}
					>
						Verbose App Logs
					</SwitchItem>
					{isNonStableBuild ? (
						<SwitchItem data-settings-row
							className={css.switchItem}
							disabled={settings.enableDiagnostics !== true}
							onToggle={settingToggleHandlers.showDebugErrorMenu}
							selected={settings.showDebugErrorMenu === true}
						>
							Debug Error Menu (Non-stable builds only)
						</SwitchItem>
					) : null}
					<SwitchItem data-settings-row
						className={css.switchItem}
						onToggle={settingToggleHandlers.forceDolbyVision}
						selected={settings.forceDolbyVision === true}
					>
						Force DV (Debug)
					</SwitchItem>
					<SwitchItem data-settings-row
						className={css.switchItem}
						onToggle={settingToggleHandlers.relaxedPlaybackProfile}
						selected={settings.relaxedPlaybackProfile === true}
					>
						Relaxed Playback Profile (Debug)
					</SwitchItem>
					<Item data-settings-row
						className={css.settingItem}
						label="Logs"
						slotAfter={`${appLogCount} entries`}
						onClick={openLogsPopup}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Wipe Cache (Keep Login)"
						slotAfter={cacheWipeInProgress ? 'Wiping...' : 'Run'}
						onClick={openWipeCacheKeepLoginConfirm}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Wipe App Cache"
						slotAfter={cacheWipeInProgress ? 'Wiping...' : 'Run'}
						onClick={openWipeCacheConfirm}
					/>
				</section>
			) : null}

			{shouldRenderSection('capabilities') ? (
				<section className={css.section}>
					<BodyText className={css.sectionTitle}>Device Playback Capabilities</BodyText>
					<Item data-settings-row
						className={css.infoItem}
						label="Capability Probe"
						slotAfter={<span className={css.infoItemValueWrap}>{capabilityProbeLabel}</span>}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Probe Refresh Period"
						slotAfter={getCapabilityProbeRefreshPeriodLabel(settings.capabilityProbeRefreshDays)}
						onClick={openCapabilityProbeRefreshPopup}
					/>
					<Item data-settings-row
						className={css.settingItem}
						label="Refresh Capabilities Now"
						slotAfter="Run"
						onClick={handleRefreshCapabilitiesNow}
					/>
					<Item data-settings-row className={css.infoItem} label="Dynamic Range" slotAfter={dynamicRangeLabel} />
					<Item data-settings-row className={css.infoItem} label="Dolby Vision in MKV" slotAfter={dolbyVisionMkvLabel} />
					<Item data-settings-row className={css.infoItem} label="WebP Image Decode" slotAfter={webpImageDecodeLabel} />
					<Item data-settings-row
						className={`${css.infoItem} ${css.collapsibleInfoItem} ${expandedCapabilityRows.videoCodecs ? css.collapsibleInfoItemExpanded : ''}`}
						label="Video Codecs"
						slotAfter={(
							<span className={`${css.infoItemValueWrap} ${expandedCapabilityRows.videoCodecs ? css.infoItemValueWrapExpanded : ''}`}>
								{videoCodecsLabel}
							</span>
						)}
						onClick={handleToggleVideoCodecs}
					/>
					<Item data-settings-row
						className={`${css.infoItem} ${css.collapsibleInfoItem} ${expandedCapabilityRows.audioCodecs ? css.collapsibleInfoItemExpanded : ''}`}
						label="Audio Codecs"
						slotAfter={(
							<span className={`${css.infoItemValueWrap} ${expandedCapabilityRows.audioCodecs ? css.infoItemValueWrapExpanded : ''}`}>
								{audioCodecsLabel}
							</span>
						)}
						onClick={handleToggleAudioCodecs}
					/>
					<Item data-settings-row className={css.infoItem} label="Dolby Atmos (EAC3 JOC)" slotAfter={atmosLabel} />
					<Item data-settings-row className={css.infoItem} label="DTS / TrueHD" slotAfter={hdAudioLabel} />
					<Item data-settings-row className={css.infoItem} label="Max Audio Channels" slotAfter={maxAudioChannelsLabel} />
					<Item data-settings-row className={css.infoItem} label="Max Streaming Bitrate" slotAfter={maxStreamingBitrateLabel} />
				</section>
			) : null}
		</div>
	);
};

export default SettingsSections;
