import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import jellyfinService from '../../../services/jellyfinService';
import {HOME_ROW_ORDER} from '../../../constants/homeRows';
import {BREEZYFIN_USER_DATA_INVALIDATED_EVENT} from '../../../constants/integrationEvents';
import {useBreezyfinSettingsSync} from '../../../hooks/useBreezyfinSettingsSync';
import {useRuntimeDiagnosticsEnabled} from '../../../hooks/useRuntimeDiagnostics';
import {INTEGRATION_PREFERENCES_CHANGED_EVENT, readIntegrationPreferences} from '../../../utils/integrationPreferences';
import {readBreezyfinSettings} from '../../../utils/settingsStorage';
import {
	getServerHomeRowStatus,
	isServerHomeSectionEnabled,
	selectDisplayableServerHomeRows,
	selectHomeRowsForSource,
	SERVER_HOME_ROW_STATUS,
	shouldReloadHomeContent
} from '../../../utils/serverHomeRows';
import {
	clearHomeContentCache,
	getHomeContentSessionKey,
	readHomeContentCache,
	writeHomeContentCache,
	markHomeContentCacheStale
} from '../../../utils/homeContentCache';
import {useHomeEpisodeProgress} from './useHomeEpisodeProgress';
import {HOME_ROW_PREVIEW_LIMIT, useServerHomeRows} from './useServerHomeRows';

const HOME_CONTENT_REVALIDATE_MS = 2 * 60 * 1000;

const DEFAULT_HOME_ROW_SETTINGS = Object.freeze({
	recentlyAdded: true,
	continueWatching: true,
	nextUp: true,
	latestMovies: true,
	latestShows: true,
	myRequests: true
});

const resolveHomeRowSettings = (settings, current = DEFAULT_HOME_ROW_SETTINGS) => {
	if (!settings.homeRows) return current;
	const next = Object.fromEntries(
		Object.keys(DEFAULT_HOME_ROW_SETTINGS).map((key) => [key, settings.homeRows[key] !== false])
	);
	return Object.keys(next).every((key) => next[key] === current[key]) ? current : next;
};

const resolveHomeRowOrder = (settings, current = HOME_ROW_ORDER) => {
	if (!Array.isArray(settings.homeRowOrder)) return current;
	const normalized = settings.homeRowOrder.filter((key) => HOME_ROW_ORDER.includes(key));
	const next = [...normalized, ...HOME_ROW_ORDER.filter((key) => !normalized.includes(key))];
	return next.join('|') === current.join('|') ? current : next;
};

export const useHomeContent = ({isActive, resetToken, beforeOptionalRows}) => {
	const contentSessionKey = getHomeContentSessionKey(jellyfinService);
	const [cachedEntry] = useState(() => readHomeContentCache(contentSessionKey, resetToken));
	const [initialFocus] = useState(() => cachedEntry?.focus);
	const cachedContent = cachedEntry?.content;
	const [loading, setLoading] = useState(() => !cachedContent);
	const [heroItems, setHeroItems] = useState(() => cachedContent?.heroItems || []);
	const [recentlyAdded, setRecentlyAdded] = useState(() => cachedContent?.recentlyAdded || []);
	const [continueWatching, setContinueWatching] = useState(() => cachedContent?.continueWatching || []);
	const [nextUp, setNextUp] = useState(() => cachedContent?.nextUp || []);
	const [latestMovies, setLatestMovies] = useState(() => cachedContent?.latestMovies || []);
	const [latestShows, setLatestShows] = useState(() => cachedContent?.latestShows || []);
	const [myRequests, setMyRequests] = useState(() => cachedContent?.myRequests || []);
	const [watchlist, setWatchlist] = useState(() => cachedContent?.watchlist || []);
	const [integrationPreferences, setIntegrationPreferences] = useState(() => (
		readIntegrationPreferences(jellyfinService)
	));
	const diagnosticsEnabled = useRuntimeDiagnosticsEnabled();
	const diagnosticsEnabledRef = useRef(diagnosticsEnabled);
	diagnosticsEnabledRef.current = diagnosticsEnabled;
	const [homeRowSettings, setHomeRowSettings] = useState(() => resolveHomeRowSettings(readBreezyfinSettings()));
	const [homeRowOrder, setHomeRowOrder] = useState(() => resolveHomeRowOrder(readBreezyfinSettings()));
	const [showMediaBar, setShowMediaBar] = useState(() => readBreezyfinSettings().showMediaBar !== false);
	const rowPlan = useMemo(() => ({
		...homeRowSettings,
		recentlyAdded: showMediaBar || homeRowSettings.recentlyAdded,
		watchlist: integrationPreferences.watchlistEnabled
	}), [homeRowSettings, integrationPreferences.watchlistEnabled, showMediaBar]);
	const loadedPlanRef = useRef(cachedContent?.rowPlan);
	const [contentRefreshVersion, setContentRefreshVersion] = useState(0);
	const contentLoadRequestIdRef = useRef(0);
	const contentLoadedRef = useRef(Boolean(cachedContent));
	// Back restores content immediately, but preserves its age for background revalidation.
	const cachedContentIsFresh = Boolean(cachedEntry && !cachedEntry.stale);
	const contentLoadedAtRef = useRef(cachedContentIsFresh ? cachedEntry.loadedAt : 0);
	const contentLoadSucceededRef = useRef(cachedContentIsFresh);
	const lastResetTokenRef = useRef(resetToken);
	const contentLoadedVersionRef = useRef(0);
	const contentInvalidationVersionRef = useRef(0);
	const serverHomeFallbackRef = useRef(false);
	const serverHomeLoadBatchIdRef = useRef(0);
	const reportHomeSectionsDiagnostic = useCallback((stage, details = {}) => {
		if (!diagnosticsEnabledRef.current) return;
		console.warn(`[Home Sections] Provider diagnostic ${JSON.stringify({stage, ...details})}`);
	}, []);
	const hydrateEpisodeSeriesProgress = useHomeEpisodeProgress();
	const {
		serverHomeRows, setServerHomeRows, serverHomeActive, setServerHomeActive, serverHomeRenderCount,
		resetServerWindow, handleRowVisible, handleRetryServerHomeRow
	} = useServerHomeRows({cachedContent, isActive, serverHomeLoadBatchIdRef, reportHomeSectionsDiagnostic});

	const loadContent = useCallback(async () => {
		contentLoadRequestIdRef.current += 1;
		const loadRequestId = contentLoadRequestIdRef.current;
		const loadInvalidationVersion = contentInvalidationVersionRef.current;
		contentLoadSucceededRef.current = false;
		const isInitialLoad = !contentLoadedRef.current;
		serverHomeLoadBatchIdRef.current += 1;
		if (isInitialLoad) {
			setLoading(true);
			resetServerWindow();
		}
		try {
			const preferences = integrationPreferences;
			reportHomeSectionsDiagnostic('source-selection', {
				configuredSource: preferences.homeSource,
				fallbackLatched: serverHomeFallbackRef.current
			});
			let recently = [];
			let resume = [];
			let next = [];
			let movies = [];
			let shows = [];
			let optionalRows;
			let resolvedServerRows = [];
			let useServerHome = preferences.homeSource === 'server' && !serverHomeFallbackRef.current;
			if (useServerHome) {
				const sectionsResponse = await jellyfinService.getBreezyfinHomeSections(500, 0).catch((error) => ({
					available: false,
					diagnosticReason: error?.name || 'descriptor-request-failed',
					message: error?.message || 'Home section descriptors could not be loaded.'
				}));
				if (loadRequestId !== contentLoadRequestIdRef.current) return;
				if (sectionsResponse?.available === true) {
					const sourceDescriptors = sectionsResponse.result.items;
					const descriptors = sourceDescriptors.filter(isServerHomeSectionEnabled);
					reportHomeSectionsDiagnostic('descriptor-load', {
						available: true,
						descriptorCount: descriptors.length,
						disabledDescriptorCount: sourceDescriptors.length - descriptors.length,
						totalRecordCount: sectionsResponse.result.totalRecordCount,
						emptyReason: sectionsResponse.result.emptyReason || null,
						configuredSectionCount: sectionsResponse.result.configuredSectionCount ?? null
					});
					resolvedServerRows = descriptors.map((descriptor) => ({
						key: `server:${descriptor.Id}`,
						descriptor: {
							id: `server:${descriptor.Id}`,
							pluginSectionId: descriptor.Id,
							title: descriptor.Title,
							viewMode: descriptor.ViewMode,
							supportsPaging: descriptor.SupportsPaging,
							kind: descriptor.Kind || 'JellyfinItems',
							feed: descriptor.Feed || null,
							source: 'plugin'
						},
						items: null,
						loading: false,
						status: SERVER_HOME_ROW_STATUS.PENDING,
						error: null
					}));
					setServerHomeRows(resolvedServerRows);
					setServerHomeActive(true);
					setLoading(false);
				} else {
					reportHomeSectionsDiagnostic('descriptor-load', {
						available: false,
						diagnosticReason: sectionsResponse?.diagnosticReason || 'unavailable',
						status: sectionsResponse?.status ?? null,
						retryable: sectionsResponse?.retryable === true
					});
					useServerHome = false;
					serverHomeFallbackRef.current = true;
				}
			}
			const requestOptions = {throwOnError: true};
			let rowLoadFailed = false;
			const loadRow = (request) => request.catch((error) => {
				rowLoadFailed = true;
				console.error('Failed to load Home row:', error);
				return null;
			});
			const recentlyPromise = rowPlan.recentlyAdded || useServerHome
				? loadRow(jellyfinService.getRecentlyAdded(HOME_ROW_PREVIEW_LIMIT, 0, requestOptions))
				: [];

			if (useServerHome) {
				recently = await recentlyPromise;
			} else {
				const loadRequests = async () => {
					const userName = jellyfinService.username || (await jellyfinService.getCurrentUser())?.Name || '';
					if (loadRequestId !== contentLoadRequestIdRef.current) return null;
					return jellyfinService.getMyRequests(null, ['Movie', 'Series'], HOME_ROW_PREVIEW_LIMIT, 0, userName, requestOptions);
				};
				optionalRows = Promise.all([
					rowPlan.myRequests ? loadRow(loadRequests()) : {items: []},
					rowPlan.watchlist ? loadRow(jellyfinService.getLikesWatchlist(HOME_ROW_PREVIEW_LIMIT)) : {items: []}
				]);
				[recently, resume, next, movies, shows] = await Promise.all([
					recentlyPromise,
					rowPlan.continueWatching ? loadRow(jellyfinService.getResumeItems(HOME_ROW_PREVIEW_LIMIT, 0, requestOptions)) : [],
					rowPlan.nextUp ? loadRow(jellyfinService.getNextUp(HOME_ROW_PREVIEW_LIMIT, 0, requestOptions)) : [],
					rowPlan.latestMovies ? loadRow(jellyfinService.getLatestMedia(['Movie'], HOME_ROW_PREVIEW_LIMIT, 0, requestOptions)) : [],
					rowPlan.latestShows ? loadRow(jellyfinService.getLatestMedia(['Series'], HOME_ROW_PREVIEW_LIMIT, 0, requestOptions)) : []
				]);
			}

			const [enhancedResume, enhancedNext] = await hydrateEpisodeSeriesProgress([resume || [], next || []]);
			if (loadRequestId !== contentLoadRequestIdRef.current) return;
			const heroContent = (recently || []).filter(item =>
				(item.Type === 'Movie' || item.Type === 'Series') &&
				item.BackdropImageTags && item.BackdropImageTags.length > 0
			).slice(0, 5);

			if (recently !== null) {
				setHeroItems(heroContent);
				setRecentlyAdded(recently || []);
			}
			if (resume !== null) setContinueWatching(enhancedResume || []);
			if (next !== null) setNextUp(enhancedNext || []);
			if (movies !== null) setLatestMovies(movies || []);
			if (shows !== null) setLatestShows(shows || []);
			setServerHomeActive(useServerHome);
			if (!useServerHome) {
				setServerHomeRows(resolvedServerRows);
				const hasCoreRow = [enhancedResume, enhancedNext, movies, shows].some(items => items?.length) ||
					(homeRowSettings.recentlyAdded && recently?.length);
				if (hasCoreRow || (showMediaBar && heroContent.length)) setLoading(false);
				const [requests, likes] = await optionalRows;
				if (loadRequestId !== contentLoadRequestIdRef.current) return;
				beforeOptionalRows();
				if (requests !== null) setMyRequests((requests?.items || []).slice(0, HOME_ROW_PREVIEW_LIMIT));
				if (likes !== null) setWatchlist((likes?.items || []).slice(0, HOME_ROW_PREVIEW_LIMIT));
			}
			loadedPlanRef.current = rowPlan;
			contentLoadSucceededRef.current = !rowLoadFailed;
			if (rowLoadFailed) markHomeContentCacheStale();
		} catch (error) {
			if (loadRequestId !== contentLoadRequestIdRef.current) return;
			contentLoadSucceededRef.current = false;
			markHomeContentCacheStale();
			console.error('Failed to load content:', error);
		} finally {
			if (loadRequestId === contentLoadRequestIdRef.current) {
				contentLoadedRef.current = true;
				contentLoadedAtRef.current = contentLoadSucceededRef.current ? Date.now() : 0;
				contentLoadedVersionRef.current = loadInvalidationVersion;
				setLoading(false);
			}
		}
	}, [beforeOptionalRows, resetServerWindow, setServerHomeRows, setServerHomeActive, homeRowSettings.recentlyAdded, hydrateEpisodeSeriesProgress, integrationPreferences, reportHomeSectionsDiagnostic, rowPlan, showMediaBar]);

	const applyHomeSettings = useCallback((settingsPayload) => {
		const settings = settingsPayload || {};
		setHomeRowSettings((current) => resolveHomeRowSettings(settings, current));
		setHomeRowOrder((current) => resolveHomeRowOrder(settings, current));
		setShowMediaBar(settings.showMediaBar !== false);
	}, []);

	useBreezyfinSettingsSync(applyHomeSettings, {enabled: isActive});

	useEffect(() => {
		const handleIntegrationPreferencesChanged = () => {
			serverHomeFallbackRef.current = false;
			serverHomeLoadBatchIdRef.current += 1;
			contentInvalidationVersionRef.current += 1;
			setContentRefreshVersion((version) => version + 1);
			setIntegrationPreferences(readIntegrationPreferences(jellyfinService));
		};
		window.addEventListener(INTEGRATION_PREFERENCES_CHANGED_EVENT, handleIntegrationPreferencesChanged);
		return () => {
			window.removeEventListener(INTEGRATION_PREFERENCES_CHANGED_EVENT, handleIntegrationPreferencesChanged);
		};
	}, []);

	useEffect(() => {
		const handleUserDataInvalidated = () => {
			contentInvalidationVersionRef.current += 1;
			setContentRefreshVersion((version) => version + 1);
		};
		window.addEventListener(BREEZYFIN_USER_DATA_INVALIDATED_EVENT, handleUserDataInvalidated);
		return () => {
			window.removeEventListener(BREEZYFIN_USER_DATA_INVALIDATED_EVENT, handleUserDataInvalidated);
		};
	}, []);

	useEffect(() => {
		if (loading || !contentLoadSucceededRef.current) return;
		writeHomeContentCache(contentSessionKey, resetToken, {
			rowPlan: loadedPlanRef.current,
			heroItems,
			recentlyAdded,
			continueWatching,
			nextUp,
			latestMovies,
			latestShows,
			myRequests,
			watchlist,
			serverHomeRows,
			serverHomeActive
		}, {
			loadedAt: contentLoadedAtRef.current,
			stale: contentLoadedVersionRef.current < contentInvalidationVersionRef.current
		});
	}, [
		contentSessionKey,
		continueWatching,
		heroItems,
		latestMovies,
		latestShows,
		loading,
		myRequests,
		nextUp,
		recentlyAdded,
		resetToken,
		serverHomeActive,
		serverHomeRows,
		watchlist
	]);

	// Clicking the Home tab while Home is open forces a full reload.
	useEffect(() => {
		if (lastResetTokenRef.current === resetToken) return;
		lastResetTokenRef.current = resetToken;
		clearHomeContentCache();
		contentLoadedRef.current = false;
		contentLoadSucceededRef.current = false;
		contentInvalidationVersionRef.current += 1;
		setContentRefreshVersion((version) => version + 1);
	}, [resetToken]);

	useEffect(() => {
		if (!isActive) return undefined;
		const missingRows = loadedPlanRef.current && Object.keys(rowPlan).some(
			key => rowPlan[key] && !loadedPlanRef.current[key]
		);
		if (!missingRows && !shouldReloadHomeContent({
			hasLoaded: contentLoadedRef.current,
			loadedAt: contentLoadedAtRef.current,
			loadedVersion: contentLoadedVersionRef.current,
			invalidatedVersion: contentInvalidationVersionRef.current,
			maxAgeMs: HOME_CONTENT_REVALIDATE_MS
		})) return undefined;
		loadContent();
		return () => {
			contentLoadRequestIdRef.current += 1;
			serverHomeLoadBatchIdRef.current += 1;
		};
	}, [contentRefreshVersion, isActive, loadContent, rowPlan]);

	const visibleRows = useMemo(() => {
		const rowConfig = {
			recentlyAdded: {title: 'Recently Added', items: recentlyAdded, showEpisodeProgress: false},
			continueWatching: {
				title: 'Continue Watching',
				items: continueWatching,
				showEpisodeProgress: false,
				reserveSubtitleLine: true
			},
			nextUp: {title: 'Next Up', items: nextUp, showEpisodeProgress: false, reserveSubtitleLine: true},
			latestMovies: {title: 'Latest Movies', items: latestMovies, showEpisodeProgress: false},
			latestShows: {title: 'Latest TV Shows', items: latestShows, showEpisodeProgress: false},
			myRequests: {title: 'My Requests', items: myRequests, showEpisodeProgress: true},
			watchlist: {title: 'Watchlist', items: watchlist, showEpisodeProgress: false}
		};
		const rowIsEnabled = (key) => (
			key === 'watchlist' ? integrationPreferences.watchlistEnabled : homeRowSettings[key]
		);
		const pluginRows = selectDisplayableServerHomeRows(serverHomeRows)
			.slice(0, serverHomeRenderCount)
			.map((entry) => ({
				key: entry.key,
				row: {
					title: entry.descriptor.title,
					items: Array.isArray(entry.items) ? entry.items : [],
					loading: entry.loading === true,
					status: getServerHomeRowStatus(entry),
					errorMessage: entry.error?.message || '',
					showEpisodeProgress: true,
					descriptor: entry.descriptor
				}
			}));
		const builtInRows = homeRowOrder
			.map((key) => ({key, row: rowConfig[key]}))
			.filter(({key, row}) => row && row.items.length > 0 && rowIsEnabled(key));
		return selectHomeRowsForSource({serverHomeActive, serverRows: pluginRows, builtInRows});
	}, [
		continueWatching,
		homeRowOrder,
		homeRowSettings,
		integrationPreferences,
		latestMovies,
		latestShows,
		myRequests,
		nextUp,
		recentlyAdded,
		serverHomeActive,
		serverHomeRenderCount,
		serverHomeRows,
		watchlist
	]);

	return {
		initialFocus, loading, heroItems, showMediaBar, visibleRows,
		serverHomeActive, serverHomeRows, handleRowVisible, handleRetryServerHomeRow
	};
};
