import {useCallback, useMemo, useState} from 'react';
import {Header, Panel} from '../components/BreezyPanels';
import Scroller from '../components/AppScroller';
import jellyfinService from '../services/jellyfinService';
import SettingsToolbar from '../components/SettingsToolbar';
import {useMapById} from '../hooks/useMapById';
import {usePanelToolbarActions} from '../hooks/usePanelToolbarActions';
import {usePanelScrollState} from '../hooks/usePanelScrollState';
import {useToastMessage} from '../hooks/useToastMessage';
import {PANEL_TOAST_CONFIG} from '../constants/toast';
import {getRuntimePlatformCapabilities, setRuntimeCapabilityProbeRefreshDays} from '../utils/platformCapabilities';
import {isNonStableBuild} from '../utils/featureFlags';
import BreezyToast from '../components/BreezyToast';
import {
	BITMAP_SUBTITLE_RENDERER_OPTIONS,
	BITRATE_OPTIONS,
	CAPABILITY_PROBE_REFRESH_OPTIONS,
	DEFAULT_SETTINGS,
	getAssSubtitleRendererOptions,
	LANGUAGE_OPTIONS,
	NAVBAR_THEME_OPTIONS,
	SCREENSAVER_TIMEOUT_OPTIONS,
	SUBTITLE_BURN_IN_TEXT_CODEC_OPTIONS,
	SUBTITLE_OVERLAY_BACKGROUND_OPTIONS,
	SUBTITLE_OVERLAY_BORDER_COLOR_OPTIONS,
	SUBTITLE_OVERLAY_BORDER_STRENGTH_OPTIONS,
	SUBTITLE_OVERLAY_BORDER_STYLE_OPTIONS,
	SUBTITLE_OVERLAY_SHADOW_ANGLE_OPTIONS,
	SUBTITLE_OVERLAY_SHADOW_DISTANCE_OPTIONS,
	SUBTITLE_OVERLAY_TEXT_COLOR_OPTIONS,
	SUBTITLE_OVERLAY_WEIGHT_OPTIONS
} from './settings-panel/constants';
import {getCapabilityProbeRefreshLabel, getHomeRowLabel, getPlayNextPromptModeLabel} from './settings-panel/labels';
import {createCapabilityProbeRefreshNormalizer} from './settings-panel/capabilityFormatting';
import {useRuntimeCapabilityLabels} from './settings-panel/hooks/useRuntimeCapabilityLabels';
import {useSettingsBootstrap} from './settings-panel/hooks/useSettingsBootstrap';
import {useSettingsDisclosures} from './settings-panel/hooks/useSettingsDisclosures';
import {useSettingsHomeRows} from './settings-panel/hooks/useSettingsHomeRows';
import {useSettingsOptionHandlers} from './settings-panel/hooks/useSettingsOptionHandlers';
import {useSettingsSystemHandlers} from './settings-panel/hooks/useSettingsSystemHandlers';
import {useSettingsToggleHandlers} from './settings-panel/hooks/useSettingsToggleHandlers';
import {useSettingsDisplayHandlers} from './settings-panel/hooks/useSettingsDisplayHandlers';
import {DEFAULT_SETTINGS_TAB_KEY} from './settings-panel/utils/settingsViewModel';

import css from './SettingsPanel.module.less';
import {popupShellCss} from '../styles/popupStyles';
import {readIntegrationPreferences, writeIntegrationPreferences} from '../utils/integrationPreferences';
import SettingsSections from './settings-panel/components/SettingsSections';
import SettingsPopups from './settings-panel/components/SettingsPopups';
import SettingsHelpPopup from './settings-panel/components/SettingsHelpPopup';
import {useSettingsHelp} from './settings-panel/hooks/useSettingsHelp';

const normalizeCapabilityProbeRefreshDaysSetting = createCapabilityProbeRefreshNormalizer(
	CAPABILITY_PROBE_REFRESH_OPTIONS,
	DEFAULT_SETTINGS.capabilityProbeRefreshDays
);
const SHOW_NON_STABLE_DEBUG_OPTIONS = isNonStableBuild();

const SettingsPanel = ({
	onNavigate,
	onSwitchUser,
	onReauthenticate,
	onLogout,
	onSignOut,
	onExit,
	registerBackHandler,
	isActive = false,
	cachedState = null,
	onCacheState = null,
	...rest
}) => {
	const [, bumpCapabilitySnapshotVersion] = useState(0);
	const runtimeCapabilities = getRuntimePlatformCapabilities();
	const [settings, setSettings] = useState(DEFAULT_SETTINGS);
	// Owned here so a tab switch re-renders the Scroller, which re-measures its scroll bounds.
	const [activeTabKey, setActiveTabKey] = useState(DEFAULT_SETTINGS_TAB_KEY);
	const [integrationPreferences, setIntegrationPreferences] = useState(() => (
		readIntegrationPreferences(jellyfinService)
	));
	const assSubtitleRendererOptions = useMemo(
		() => getAssSubtitleRendererOptions(),
		[]
	);
	const [switchingServerId, setSwitchingServerId] = useState(null);
	const [appLogs, setAppLogs] = useState([]);
	const [cacheWipeInProgress, setCacheWipeInProgress] = useState(false);
	const [cacheWipeError, setCacheWipeError] = useState('');
	const {
		toastMessage,
		toastSeverity,
		toastVisible,
		setToastMessage
	} = useToastMessage(PANEL_TOAST_CONFIG);
	const {
		disclosures,
		openDisclosure,
		closeDisclosure,
		nativeHlsStartupTimeoutPopupOpen,
		openNativeHlsStartupTimeoutPopup,
		closeNativeHlsStartupTimeoutPopup,
		bitratePopupOpen,
		capabilityProbeRefreshPopupOpen,
		audioLangPopupOpen,
		subtitleLangPopupOpen,
		subtitleBurnInTextCodecsPopupOpen,
		assSubtitleRendererPopupOpen,
		bitmapSubtitleRendererPopupOpen,
		subtitleOverlaySizePopupOpen,
        subtitleOverlayOffsetYPopupOpen,
        subtitleOverlayOffsetXPopupOpen,
		subtitleOverlayBackgroundPopupOpen,
		subtitleOverlayWeightPopupOpen,
		subtitleOverlayTextColorPopupOpen,
		subtitleOverlayBorderStylePopupOpen,
		subtitleOverlayBorderColorPopupOpen,
		subtitleOverlayBorderStrengthPopupOpen,
		subtitleOverlayOutlineSizePopupOpen,
		subtitleOverlayShadowDistancePopupOpen,
		subtitleOverlayShadowAnglePopupOpen,
		navbarThemePopupOpen,
		screensaverTimeoutPopupOpen,
		playNextPromptModePopupOpen,
		logoutConfirmOpen,
		logsPopupOpen,
		wipeCacheConfirmOpen,
		openBitratePopup,
		closeBitratePopup,
		openCapabilityProbeRefreshPopup,
		closeCapabilityProbeRefreshPopup,
		openAudioLangPopup,
		closeAudioLangPopup,
		openSubtitleLangPopup,
		closeSubtitleLangPopup,
		openSubtitleBurnInTextCodecsPopup,
		closeSubtitleBurnInTextCodecsPopup,
		openAssSubtitleRendererPopup,
		closeAssSubtitleRendererPopup,
		openBitmapSubtitleRendererPopup,
		closeBitmapSubtitleRendererPopup,
		openSubtitleOverlaySizePopup,
		closeSubtitleOverlaySizePopup,
        openSubtitleOverlayOffsetYPopup,
        closeSubtitleOverlayOffsetYPopup,
        openSubtitleOverlayOffsetXPopup,
        closeSubtitleOverlayOffsetXPopup,
		openSubtitleOverlayBackgroundPopup,
		closeSubtitleOverlayBackgroundPopup,
		openSubtitleOverlayWeightPopup,
		closeSubtitleOverlayWeightPopup,
		openSubtitleOverlayTextColorPopup,
		closeSubtitleOverlayTextColorPopup,
		openSubtitleOverlayBorderStylePopup,
		closeSubtitleOverlayBorderStylePopup,
		openSubtitleOverlayBorderColorPopup,
		closeSubtitleOverlayBorderColorPopup,
		openSubtitleOverlayBorderStrengthPopup,
		closeSubtitleOverlayBorderStrengthPopup,
		openSubtitleOverlayOutlineSizePopup,
		closeSubtitleOverlayOutlineSizePopup,
		openSubtitleOverlayShadowDistancePopup,
		closeSubtitleOverlayShadowDistancePopup,
		openSubtitleOverlayShadowAnglePopup,
		closeSubtitleOverlayShadowAnglePopup,
		openNavbarThemePopup,
		closeNavbarThemePopup,
		openScreensaverTimeoutPopup,
		closeScreensaverTimeoutPopup,
		openLogoutConfirm,
		closeLogoutConfirm,
		closePlayNextPromptModePopup,
		closeLogsPopup
	} = useSettingsDisclosures();
	const settingsHelp = useSettingsHelp({isActive, disclosures, openDisclosure, closeDisclosure});
	const {
		appVersion,
		serverInfo,
		userInfo,
		loading,
		savedServers,
		appLogCount,
		setAppLogCount,
		loadServerInfo,
		refreshSavedServers
	} = useSettingsBootstrap({
		setSettings,
		normalizeCapabilityProbeRefreshDaysSetting,
		assSubtitleRendererOptions
	});
	const savedServerKeySelector = useCallback(
		(entry) => `${entry.serverId}:${entry.userId}`,
		[]
	);
	const savedServersByKey = useMapById(savedServers, savedServerKeySelector);
	const {
		webosVersionLabel,
		capabilityProbeLabel,
		dynamicRangeLabel,
		videoCodecsLabel,
		audioCodecsLabel,
		dolbyVisionMkvLabel,
		webpImageDecodeLabel,
		atmosLabel,
		hdAudioLabel,
		maxAudioChannelsLabel,
		maxStreamingBitrateLabel
	} = useRuntimeCapabilityLabels(runtimeCapabilities);
	const {
		captureScrollTo: captureSettingsScrollRestore,
		handleScroll: handleSettingsScrollMemory,
		handleScrollStop: handleSettingsScrollMemoryStop
	} = usePanelScrollState({
		cachedState,
		isActive,
		onCacheState
	});
	const {
		handleSettingChange,
		settingToggleHandlers
	} = useSettingsToggleHandlers({
		settings,
		setSettings
	});

	const {
		homeRowToggleHandlers,
		moveHomeRowUp,
		moveHomeRowDown
	} = useSettingsHomeRows({setSettings});
	const handleToggleServerHome = useCallback(() => {
		setIntegrationPreferences((current) => {
			const next = {...current, homeSource: current.homeSource === 'server' ? 'builtin' : 'server'};
			writeIntegrationPreferences(jellyfinService, next);
			return next;
		});
	}, []);
	const handleToggleWatchlist = useCallback(() => {
		setIntegrationPreferences((current) => {
			const next = {...current, watchlistEnabled: current.watchlistEnabled !== true};
			writeIntegrationPreferences(jellyfinService, next);
			return next;
		});
	}, []);

	const {
		handleSwitchServer,
		handleSwitchServerClick,
		handleForgetServerClick,
		handleLogoutConfirm,
		openLogsPopup,
		handleClearLogs,
		openWipeCacheConfirm,
		openWipeCacheKeepLoginConfirm,
		closeWipeCacheConfirm,
		wipeCacheKeepLogin,
		handleWipeCacheConfirm
	} = useSettingsSystemHandlers({
		loadServerInfo,
		refreshSavedServers,
		savedServersByKey,
		setSwitchingServerId,
		onSignOut,
		onLogout,
		closeDisclosure,
		openDisclosure,
		setAppLogs,
		setAppLogCount,
		cacheWipeInProgress,
		setCacheWipeInProgress,
		setCacheWipeError
	});

	const optionHandlers = useSettingsOptionHandlers({
		settings,
		setSettings,
		handleSettingChange,
		openDisclosure,
		closeBitratePopup,
		closeNativeHlsStartupTimeoutPopup,
		closeCapabilityProbeRefreshPopup,
		closeAudioLangPopup,
		closeSubtitleLangPopup,
		closeAssSubtitleRendererPopup,
		closeBitmapSubtitleRendererPopup,
		closeSubtitleOverlaySizePopup,
		closeSubtitleOverlayBackgroundPopup,
		closeSubtitleOverlayWeightPopup,
		closeSubtitleOverlayTextColorPopup,
		closeSubtitleOverlayBorderStylePopup,
		closeSubtitleOverlayBorderColorPopup,
		closeSubtitleOverlayBorderStrengthPopup,
		closeSubtitleOverlayOutlineSizePopup,
		closeSubtitleOverlayShadowDistancePopup,
		closeSubtitleOverlayShadowAnglePopup,
		closeNavbarThemePopup,
		closeScreensaverTimeoutPopup,
		closePlayNextPromptModePopup,
		normalizeCapabilityProbeRefreshDaysSetting,
		setRuntimeCapabilityProbeRefreshDays,
		setToastMessage,
		bumpCapabilitySnapshotVersion,
		getCapabilityProbeRefreshLabel,
		assSubtitleRendererOptions,
		bitmapSubtitleRendererOptions: BITMAP_SUBTITLE_RENDERER_OPTIONS
	});
	const {
		openPlayNextPromptModePopup,
		setSegmentsOnlyPromptMode,
		setSegmentsOrLast60PromptMode
	} = optionHandlers;
	const {
		handleNavbarThemeSelect,
		handleScreensaverTimeoutSelect,
		handleBitrateSelect,
		handleCapabilityProbeRefreshSelect,
		handleAudioLanguageSelect,
		handleSubtitleLanguageSelect
	} = optionHandlers;
	const {
		handleAssSubtitleRendererSelect,
		handleBitmapSubtitleRendererSelect,
		handleSubtitleBurnInTextCodecToggle
	} = optionHandlers;
	const {
		handleSubtitleOverlayFontSizeDecrease,
		handleSubtitleOverlayFontSizeIncrease,
		handleSubtitleOverlayFontSizeReset,
        handleSubtitleOverlayOffsetYDecrease,
        handleSubtitleOverlayOffsetYIncrease,
        handleSubtitleOverlayOffsetYReset,
        handleSubtitleOverlayOffsetXDecrease,
        handleSubtitleOverlayOffsetXIncrease,
        handleSubtitleOverlayOffsetXReset,
		handleSubtitleOverlayBackgroundSelect,
		handleSubtitleOverlayWeightSelect
	} = optionHandlers;
	const {
		handleSubtitleOverlayTextColorSelect,
		handleSubtitleOverlayBorderStyleSelect,
		handleSubtitleOverlayBorderColorSelect,
		handleSubtitleOverlayTextColorCustomApply,
		handleSubtitleOverlayBorderColorCustomApply,
		handleSubtitleOverlayBorderStrengthSelect
	} = optionHandlers;
	const {
		handleSubtitleOverlayOutlineSizeDecrease,
		handleSubtitleOverlayOutlineSizeIncrease,
		handleSubtitleOverlayOutlineSizeReset,
		handleSubtitleOverlayShadowDistanceSelect,
		handleSubtitleOverlayShadowAngleSelect
	} = optionHandlers;
	const {
		subtitleBurnInTextCodecsLabel,
		assSubtitleRendererLabel,
		bitmapSubtitleRendererLabel
	} = optionHandlers;
	const {
		subtitleOverlayFontSizeLabel,
        subtitleOverlayOffsetYLabel,
        subtitleOverlayOffsetXLabel,
		subtitleOverlayBackgroundLabel,
		subtitleOverlayWeightLabel,
		subtitleOverlayTextColorLabel,
		subtitleOverlayBorderStyleLabel
	} = optionHandlers;
	const {
		subtitleOverlayBorderColorLabel,
		subtitleOverlayBorderStrengthLabel,
		subtitleOverlayOutlineSizeLabel,
		subtitleOverlayShadowDistanceLabel,
		subtitleOverlayShadowAngleLabel
	} = optionHandlers;
	const {screensaverTimeoutLabel} = optionHandlers;
	const {
		getBitrateLabel,
		getLanguageLabel,
		getNavbarThemeLabel,
		getCapabilityProbeRefreshPeriodLabel,
		handleRefreshCapabilitiesNow,
		handlePanelBack
	} = useSettingsDisplayHandlers({
		normalizeCapabilityProbeRefreshDaysSetting,
		getCapabilityProbeRefreshLabel,
		setToastMessage,
		bumpCapabilitySnapshotVersion,
		disclosures,
		cacheWipeInProgress,
		closeDisclosure
	});

	const toolbarActions = usePanelToolbarActions({
		onNavigate,
		onSwitchUser,
		onLogout,
		onExit,
		registerBackHandler,
		isActive,
		onPanelBack: handlePanelBack
	});

		return (
			<Panel {...rest}>
				<Header title="Settings" />
				<SettingsToolbar
					isActive={isActive}
					{...toolbarActions}
				/>
				<BreezyToast message={toastMessage} severity={toastSeverity} visible={toastVisible} />
				<Scroller
					className={css.settingsContainer}
					cbScrollTo={captureSettingsScrollRestore}
					onScroll={handleSettingsScrollMemory}
					onScrollStop={handleSettingsScrollMemoryStop}
				>
					<SettingsSections
						help={settingsHelp}
						homePermissions={{onSwitch: handleSwitchServer, isActive, onReauthenticate, disclosures, openDisclosure, closeDisclosure, refreshSavedServers}}
						openNativeHlsStartupTimeoutPopup={openNativeHlsStartupTimeoutPopup}
						activeTabKey={activeTabKey}
						onActiveTabChange={setActiveTabKey}
						loading={loading}
						serverInfo={serverInfo}
						serverUrl={jellyfinService.serverUrl}
						savedServers={savedServers}
						switchingServerId={switchingServerId}
						handleSwitchServerClick={handleSwitchServerClick}
						handleForgetServerClick={handleForgetServerClick}
						settings={settings}
						integrationPreferences={integrationPreferences}
						handleToggleServerHome={handleToggleServerHome}
						handleToggleWatchlist={handleToggleWatchlist}
						homeRowToggleHandlers={homeRowToggleHandlers}
						moveHomeRowUp={moveHomeRowUp}
						moveHomeRowDown={moveHomeRowDown}
						getHomeRowLabel={getHomeRowLabel}
						userInfo={userInfo}
						openLogoutConfirm={openLogoutConfirm}
						settingToggleHandlers={settingToggleHandlers}
						getPlayNextPromptModeLabel={getPlayNextPromptModeLabel}
						openPlayNextPromptModePopup={openPlayNextPromptModePopup}
						getLanguageLabel={getLanguageLabel}
						openAudioLangPopup={openAudioLangPopup}
						openSubtitleLangPopup={openSubtitleLangPopup}
						subtitleBurnInTextCodecsLabel={subtitleBurnInTextCodecsLabel}
						openSubtitleBurnInTextCodecsPopup={openSubtitleBurnInTextCodecsPopup}
						assSubtitleRendererLabel={assSubtitleRendererLabel}
						openAssSubtitleRendererPopup={openAssSubtitleRendererPopup}
						bitmapSubtitleRendererLabel={bitmapSubtitleRendererLabel}
						openBitmapSubtitleRendererPopup={openBitmapSubtitleRendererPopup}
						subtitleOverlayFontSizeLabel={subtitleOverlayFontSizeLabel}
                        subtitleOverlayOffsetYLabel={subtitleOverlayOffsetYLabel}
                        subtitleOverlayOffsetXLabel={subtitleOverlayOffsetXLabel}
						subtitleOverlayBackgroundLabel={subtitleOverlayBackgroundLabel}
						subtitleOverlayWeightLabel={subtitleOverlayWeightLabel}
						subtitleOverlayTextColorLabel={subtitleOverlayTextColorLabel}
						subtitleOverlayBorderStyleLabel={subtitleOverlayBorderStyleLabel}
						subtitleOverlayBorderColorLabel={subtitleOverlayBorderColorLabel}
						subtitleOverlayBorderStrengthLabel={subtitleOverlayBorderStrengthLabel}
						subtitleOverlayOutlineSizeLabel={subtitleOverlayOutlineSizeLabel}
						subtitleOverlayShadowDistanceLabel={subtitleOverlayShadowDistanceLabel}
						subtitleOverlayShadowAngleLabel={subtitleOverlayShadowAngleLabel}
						openSubtitleOverlaySizePopup={openSubtitleOverlaySizePopup}
                        openSubtitleOverlayOffsetYPopup={openSubtitleOverlayOffsetYPopup}
                        openSubtitleOverlayOffsetXPopup={openSubtitleOverlayOffsetXPopup}
						openSubtitleOverlayBackgroundPopup={openSubtitleOverlayBackgroundPopup}
						openSubtitleOverlayWeightPopup={openSubtitleOverlayWeightPopup}
						openSubtitleOverlayTextColorPopup={openSubtitleOverlayTextColorPopup}
						openSubtitleOverlayBorderStylePopup={openSubtitleOverlayBorderStylePopup}
						openSubtitleOverlayBorderColorPopup={openSubtitleOverlayBorderColorPopup}
						openSubtitleOverlayBorderStrengthPopup={openSubtitleOverlayBorderStrengthPopup}
						openSubtitleOverlayOutlineSizePopup={openSubtitleOverlayOutlineSizePopup}
						openSubtitleOverlayShadowDistancePopup={openSubtitleOverlayShadowDistancePopup}
						openSubtitleOverlayShadowAnglePopup={openSubtitleOverlayShadowAnglePopup}
						getBitrateLabel={getBitrateLabel}
						openBitratePopup={openBitratePopup}
						getNavbarThemeLabel={getNavbarThemeLabel}
						openNavbarThemePopup={openNavbarThemePopup}
						screensaverTimeoutLabel={screensaverTimeoutLabel}
						openScreensaverTimeoutPopup={openScreensaverTimeoutPopup}
						appVersion={appVersion}
						webosVersionLabel={webosVersionLabel}
						capabilityProbeLabel={capabilityProbeLabel}
						getCapabilityProbeRefreshPeriodLabel={getCapabilityProbeRefreshPeriodLabel}
						openCapabilityProbeRefreshPopup={openCapabilityProbeRefreshPopup}
						handleRefreshCapabilitiesNow={handleRefreshCapabilitiesNow}
						dynamicRangeLabel={dynamicRangeLabel}
						dolbyVisionMkvLabel={dolbyVisionMkvLabel}
						webpImageDecodeLabel={webpImageDecodeLabel}
						videoCodecsLabel={videoCodecsLabel}
						audioCodecsLabel={audioCodecsLabel}
						atmosLabel={atmosLabel}
						hdAudioLabel={hdAudioLabel}
						maxAudioChannelsLabel={maxAudioChannelsLabel}
						maxStreamingBitrateLabel={maxStreamingBitrateLabel}
						appLogCount={appLogCount}
						cacheWipeInProgress={cacheWipeInProgress}
						openLogsPopup={openLogsPopup}
						openWipeCacheConfirm={openWipeCacheConfirm}
						openWipeCacheKeepLoginConfirm={openWipeCacheKeepLoginConfirm}
						isNonStableBuild={SHOW_NON_STABLE_DEBUG_OPTIONS}
					/>
				</Scroller>
				<SettingsHelpPopup {...settingsHelp} />
				<SettingsPopups
					nativeHlsStartupTimeoutPopupOpen={nativeHlsStartupTimeoutPopupOpen}
					closeNativeHlsStartupTimeoutPopup={closeNativeHlsStartupTimeoutPopup}
					handleNativeHlsStartupTimeoutSelect={optionHandlers.handleNativeHlsStartupTimeoutSelect}
					popupShellCss={popupShellCss}
					bitratePopupOpen={bitratePopupOpen}
					closeBitratePopup={closeBitratePopup}
					bitrateOptions={BITRATE_OPTIONS}
					capabilityProbeRefreshPopupOpen={capabilityProbeRefreshPopupOpen}
					closeCapabilityProbeRefreshPopup={closeCapabilityProbeRefreshPopup}
					capabilityProbeRefreshOptions={CAPABILITY_PROBE_REFRESH_OPTIONS}
					settings={settings}
					handleBitrateSelect={handleBitrateSelect}
					handleCapabilityProbeRefreshSelect={handleCapabilityProbeRefreshSelect}
					audioLangPopupOpen={audioLangPopupOpen}
					closeAudioLangPopup={closeAudioLangPopup}
					languageOptions={LANGUAGE_OPTIONS}
					handleAudioLanguageSelect={handleAudioLanguageSelect}
					subtitleLangPopupOpen={subtitleLangPopupOpen}
					closeSubtitleLangPopup={closeSubtitleLangPopup}
					handleSubtitleLanguageSelect={handleSubtitleLanguageSelect}
					subtitleBurnInTextCodecsPopupOpen={subtitleBurnInTextCodecsPopupOpen}
					closeSubtitleBurnInTextCodecsPopup={closeSubtitleBurnInTextCodecsPopup}
					subtitleBurnInTextCodecOptions={SUBTITLE_BURN_IN_TEXT_CODEC_OPTIONS}
					handleSubtitleBurnInTextCodecToggle={handleSubtitleBurnInTextCodecToggle}
					assSubtitleRendererPopupOpen={assSubtitleRendererPopupOpen}
					closeAssSubtitleRendererPopup={closeAssSubtitleRendererPopup}
					assSubtitleRendererOptions={assSubtitleRendererOptions}
					handleAssSubtitleRendererSelect={handleAssSubtitleRendererSelect}
					bitmapSubtitleRendererPopupOpen={bitmapSubtitleRendererPopupOpen}
					closeBitmapSubtitleRendererPopup={closeBitmapSubtitleRendererPopup}
					bitmapSubtitleRendererOptions={BITMAP_SUBTITLE_RENDERER_OPTIONS}
					handleBitmapSubtitleRendererSelect={handleBitmapSubtitleRendererSelect}
					subtitleOverlaySizePopupOpen={subtitleOverlaySizePopupOpen}
					closeSubtitleOverlaySizePopup={closeSubtitleOverlaySizePopup}
					subtitleOverlayFontSizeLabel={subtitleOverlayFontSizeLabel}
					handleSubtitleOverlayFontSizeDecrease={handleSubtitleOverlayFontSizeDecrease}
					handleSubtitleOverlayFontSizeIncrease={handleSubtitleOverlayFontSizeIncrease}
					handleSubtitleOverlayFontSizeReset={handleSubtitleOverlayFontSizeReset}
                    subtitleOverlayOffsetYPopupOpen={subtitleOverlayOffsetYPopupOpen}
                    closeSubtitleOverlayOffsetYPopup={closeSubtitleOverlayOffsetYPopup}
                    subtitleOverlayOffsetYLabel={subtitleOverlayOffsetYLabel}
                    handleSubtitleOverlayOffsetYDecrease={handleSubtitleOverlayOffsetYDecrease}
                    handleSubtitleOverlayOffsetYIncrease={handleSubtitleOverlayOffsetYIncrease}
                    handleSubtitleOverlayOffsetYReset={handleSubtitleOverlayOffsetYReset}
                    subtitleOverlayOffsetXPopupOpen={subtitleOverlayOffsetXPopupOpen}
                    closeSubtitleOverlayOffsetXPopup={closeSubtitleOverlayOffsetXPopup}
                    subtitleOverlayOffsetXLabel={subtitleOverlayOffsetXLabel}
                    handleSubtitleOverlayOffsetXDecrease={handleSubtitleOverlayOffsetXDecrease}
                    handleSubtitleOverlayOffsetXIncrease={handleSubtitleOverlayOffsetXIncrease}
                    handleSubtitleOverlayOffsetXReset={handleSubtitleOverlayOffsetXReset}
					subtitleOverlayBackgroundPopupOpen={subtitleOverlayBackgroundPopupOpen}
					closeSubtitleOverlayBackgroundPopup={closeSubtitleOverlayBackgroundPopup}
					subtitleOverlayBackgroundOptions={SUBTITLE_OVERLAY_BACKGROUND_OPTIONS}
					handleSubtitleOverlayBackgroundSelect={handleSubtitleOverlayBackgroundSelect}
					subtitleOverlayWeightPopupOpen={subtitleOverlayWeightPopupOpen}
					closeSubtitleOverlayWeightPopup={closeSubtitleOverlayWeightPopup}
					subtitleOverlayWeightOptions={SUBTITLE_OVERLAY_WEIGHT_OPTIONS}
					handleSubtitleOverlayWeightSelect={handleSubtitleOverlayWeightSelect}
					subtitleOverlayTextColorPopupOpen={subtitleOverlayTextColorPopupOpen}
					closeSubtitleOverlayTextColorPopup={closeSubtitleOverlayTextColorPopup}
					subtitleOverlayTextColorOptions={SUBTITLE_OVERLAY_TEXT_COLOR_OPTIONS}
					handleSubtitleOverlayTextColorSelect={handleSubtitleOverlayTextColorSelect}
					subtitleOverlayBorderStylePopupOpen={subtitleOverlayBorderStylePopupOpen}
					closeSubtitleOverlayBorderStylePopup={closeSubtitleOverlayBorderStylePopup}
					subtitleOverlayBorderStyleOptions={SUBTITLE_OVERLAY_BORDER_STYLE_OPTIONS}
					handleSubtitleOverlayBorderStyleSelect={handleSubtitleOverlayBorderStyleSelect}
					subtitleOverlayBorderColorPopupOpen={subtitleOverlayBorderColorPopupOpen}
					closeSubtitleOverlayBorderColorPopup={closeSubtitleOverlayBorderColorPopup}
					subtitleOverlayBorderColorOptions={SUBTITLE_OVERLAY_BORDER_COLOR_OPTIONS}
					handleSubtitleOverlayBorderColorSelect={handleSubtitleOverlayBorderColorSelect}
					handleSubtitleOverlayTextColorCustomApply={handleSubtitleOverlayTextColorCustomApply}
					handleSubtitleOverlayBorderColorCustomApply={handleSubtitleOverlayBorderColorCustomApply}
					subtitleOverlayBorderStrengthPopupOpen={subtitleOverlayBorderStrengthPopupOpen}
					closeSubtitleOverlayBorderStrengthPopup={closeSubtitleOverlayBorderStrengthPopup}
					subtitleOverlayBorderStrengthOptions={SUBTITLE_OVERLAY_BORDER_STRENGTH_OPTIONS}
					handleSubtitleOverlayBorderStrengthSelect={handleSubtitleOverlayBorderStrengthSelect}
					subtitleOverlayOutlineSizePopupOpen={subtitleOverlayOutlineSizePopupOpen}
					closeSubtitleOverlayOutlineSizePopup={closeSubtitleOverlayOutlineSizePopup}
					subtitleOverlayOutlineSizeLabel={subtitleOverlayOutlineSizeLabel}
					handleSubtitleOverlayOutlineSizeDecrease={handleSubtitleOverlayOutlineSizeDecrease}
					handleSubtitleOverlayOutlineSizeIncrease={handleSubtitleOverlayOutlineSizeIncrease}
					handleSubtitleOverlayOutlineSizeReset={handleSubtitleOverlayOutlineSizeReset}
					subtitleOverlayShadowDistancePopupOpen={subtitleOverlayShadowDistancePopupOpen}
					closeSubtitleOverlayShadowDistancePopup={closeSubtitleOverlayShadowDistancePopup}
					subtitleOverlayShadowDistanceOptions={SUBTITLE_OVERLAY_SHADOW_DISTANCE_OPTIONS}
					handleSubtitleOverlayShadowDistanceSelect={handleSubtitleOverlayShadowDistanceSelect}
					subtitleOverlayShadowAnglePopupOpen={subtitleOverlayShadowAnglePopupOpen}
					closeSubtitleOverlayShadowAnglePopup={closeSubtitleOverlayShadowAnglePopup}
					subtitleOverlayShadowAngleOptions={SUBTITLE_OVERLAY_SHADOW_ANGLE_OPTIONS}
					handleSubtitleOverlayShadowAngleSelect={handleSubtitleOverlayShadowAngleSelect}
					navbarThemePopupOpen={navbarThemePopupOpen}
					closeNavbarThemePopup={closeNavbarThemePopup}
					navbarThemeOptions={NAVBAR_THEME_OPTIONS}
					handleNavbarThemeSelect={handleNavbarThemeSelect}
					screensaverTimeoutPopupOpen={screensaverTimeoutPopupOpen}
					closeScreensaverTimeoutPopup={closeScreensaverTimeoutPopup}
					screensaverTimeoutOptions={SCREENSAVER_TIMEOUT_OPTIONS}
					handleScreensaverTimeoutSelect={handleScreensaverTimeoutSelect}
					playNextPromptModePopupOpen={playNextPromptModePopupOpen}
					closePlayNextPromptModePopup={closePlayNextPromptModePopup}
					setSegmentsOnlyPromptMode={setSegmentsOnlyPromptMode}
					setSegmentsOrLast60PromptMode={setSegmentsOrLast60PromptMode}
					logoutConfirmOpen={logoutConfirmOpen}
					closeLogoutConfirm={closeLogoutConfirm}
					serverInfo={serverInfo}
					handleLogoutConfirm={handleLogoutConfirm}
					logsPopupOpen={logsPopupOpen}
					closeLogsPopup={closeLogsPopup}
					handleClearLogs={handleClearLogs}
					appLogs={appLogs}
					wipeCacheConfirmOpen={wipeCacheConfirmOpen}
					closeWipeCacheConfirm={closeWipeCacheConfirm}
					wipeCacheKeepLogin={wipeCacheKeepLogin}
					cacheWipeInProgress={cacheWipeInProgress}
					cacheWipeError={cacheWipeError}
					handleWipeCacheConfirm={handleWipeCacheConfirm}
				/>
			</Panel>
		);
	};

export default SettingsPanel;
