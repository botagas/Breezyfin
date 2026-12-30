import {JELLYFIN_TICKS_PER_SECOND} from '../../constants/time';
import {normalizeOptionalQueryValue} from './queryParams';

export const getLatestMediaItems = async (service, includeItemTypes = ['Movie', 'Series'], limit = 16, startIndex = 0, options = {}) => {
	try {
		const types = Array.isArray(includeItemTypes) ? includeItemTypes.join(',') : includeItemTypes;
		const safeStartIndex = Math.max(0, Number(startIndex) || 0);
		return await service._fetchItems(
			`/Users/${service.userId}/Items?includeItemTypes=${types}&limit=${limit}&startIndex=${safeStartIndex}&sortBy=DateCreated&sortOrder=Descending&recursive=true&fields=Overview,PrimaryImageAspectRatio,BackdropImageTags,ImageTags,PrimaryImageTag,SeriesPrimaryImageTag,SeriesName,SeriesId,ParentBackdropItemId,ParentBackdropImageTags,ParentIndexNumber,IndexNumber,Tags,TagItems,UserData,ChildCount&imageTypeLimit=1`,
			{},
			'getLatestMedia'
		);
	} catch (error) {
		if (options.throwOnError === true) throw error;
		console.error(`getLatestMedia ${includeItemTypes} error:`, error);
		return [];
	}
};

export const getRecentlyAddedItems = async (service, limit = 20, startIndex = 0, options = {}) => {
	try {
		const safeStartIndex = Math.max(0, Number(startIndex) || 0);
		return await service._fetchItems(
			`/Users/${service.userId}/Items?limit=${limit}&startIndex=${safeStartIndex}&sortBy=DateCreated&sortOrder=Descending&recursive=true&includeItemTypes=Movie,Series&fields=Overview,PrimaryImageAspectRatio,BackdropImageTags,ImageTags,PrimaryImageTag,SeriesPrimaryImageTag,SeriesName,SeriesId,ParentBackdropItemId,ParentBackdropImageTags,ParentIndexNumber,IndexNumber,Tags,TagItems,UserData,ChildCount&imageTypeLimit=1`,
			{},
			'getRecentlyAdded'
		);
	} catch (error) {
		if (options.throwOnError === true) throw error;
		console.error('getRecentlyAdded error:', error);
		return [];
	}
};

export const getNextUpItems = async (service, limit = 24, startIndex = 0, options = {}) => {
	try {
		const safeStartIndex = Math.max(0, Number(startIndex) || 0);
		return await service._fetchItems(
			`/Shows/NextUp?userId=${service.userId}&limit=${limit}&startIndex=${safeStartIndex}&fields=Overview,PrimaryImageAspectRatio,BackdropImageTags,ImageTags,PrimaryImageTag,SeriesPrimaryImageTag,SeriesName,SeriesId,ParentBackdropItemId,ParentBackdropImageTags,ParentIndexNumber,IndexNumber,Tags,TagItems,UserData&imageTypeLimit=1&enableTotalRecordCount=false`,
			{},
			'getNextUp'
		);
	} catch (error) {
		if (options.throwOnError === true) throw error;
		console.error('Failed to get next up:', error);
		return [];
	}
};

export const getResumeMediaItems = async (service, limit = 10, startIndex = 0, options = {}) => {
	try {
		const safeStartIndex = Math.max(0, Number(startIndex) || 0);
		return await service._fetchItems(
			`/Users/${service.userId}/Items/Resume?limit=${limit}&startIndex=${safeStartIndex}&fields=Overview,PrimaryImageAspectRatio,BackdropImageTags,ImageTags,PrimaryImageTag,SeriesPrimaryImageTag,SeriesName,SeriesId,ParentBackdropItemId,ParentBackdropImageTags,ParentIndexNumber,IndexNumber,Tags,TagItems,UserData&imageTypeLimit=1`,
			{},
			'getResumeItems'
		);
	} catch (error) {
		if (options.throwOnError === true) throw error;
		console.error('getResumeItems error:', error);
		return [];
	}
};

export const getLibraryViewItems = async (service) => {
	try {
		return await service._fetchItems(
			`/Users/${service.userId}/Views`,
			{},
			'getLibraryViews'
		);
	} catch (error) {
		console.error('getLibraryViews error:', error);
		return [];
	}
};

export const getLibraryChildItems = async (
	service,
	parentId,
	itemTypes,
	limit = 100,
	startIndex = 0,
	options = {}
) => {
	try {
		const params = new URLSearchParams();
		const safeParentId = normalizeOptionalQueryValue(parentId);
		const safeLimit = Number.isFinite(Number(limit)) ? Math.max(1, Math.trunc(Number(limit))) : 100;
		const safeStartIndex = Number.isFinite(Number(startIndex)) ? Math.max(0, Math.trunc(Number(startIndex))) : 0;
		if (safeParentId) params.set('parentId', safeParentId);
		params.set('limit', String(safeLimit));
		params.set('startIndex', String(safeStartIndex));
		params.set('recursive', 'true');
		params.set('sortBy', 'SortName');
		params.set('sortOrder', 'Ascending');
		params.set('fields', 'Overview,PrimaryImageAspectRatio,BackdropImageTags,ImageTags,PrimaryImageTag,SeriesPrimaryImageTag,SeriesName,SeriesId,ParentBackdropItemId,ParentBackdropImageTags,ParentIndexNumber,IndexNumber,UserData,ChildCount,Tags,TagItems');

		if (itemTypes) {
			const types = Array.isArray(itemTypes) ? itemTypes.join(',') : itemTypes;
			if (typeof types === 'string' && types.trim()) {
				params.set('includeItemTypes', types.trim());
			}
		}
		if (typeof options?.filters === 'string' && options.filters.trim()) {
			params.set('filters', options.filters.trim());
		}
		if (typeof options?.searchTerm === 'string' && options.searchTerm.trim()) {
			params.set('searchTerm', options.searchTerm.trim());
		}
		if (Array.isArray(options?.tags) && options.tags.length > 0) {
			params.set('tags', options.tags.join('|'));
		}
		const url = `${service.serverUrl}/Users/${service.userId}/Items?${params.toString()}`;

		return await service._fetchItems(url, {}, 'getLibraryItems');
	} catch (error) {
		if (options?.throwOnError === true) throw error;
		console.error('getLibraryItems error:', error);
		return [];
	}
};

// Each id adds ~33 characters to the URL; chunks keep requests well below common 8 KB request-line limits.
const ITEMS_USER_DATA_CHUNK_SIZE = 50;

export const getItemsUserData = async (service, itemIds) => {
	const ids = [...new Set((Array.isArray(itemIds) ? itemIds : []).filter(Boolean))];
	const chunks = [];
	for (let index = 0; index < ids.length; index += ITEMS_USER_DATA_CHUNK_SIZE) {
		chunks.push(ids.slice(index, index + ITEMS_USER_DATA_CHUNK_SIZE));
	}
	const results = await Promise.all(chunks.map(async (chunk) => {
		try {
			return await service._fetchItems(
				`/Users/${service.userId}/Items?ids=${chunk.map(encodeURIComponent).join(',')}&enableImages=false`,
				{},
				'getItemsUserData'
			);
		} catch (error) {
			console.error('getItemsUserData error:', error);
			return [];
		}
	}));
	return results.flat();
};

// Throws instead of returning [] so callers can tell "no tags" apart from "tag list unavailable".
export const getItemFilterTags = async (service, parentId, itemTypes) => {
	const params = new URLSearchParams();
	params.set('userId', service.userId);
	const safeParentId = normalizeOptionalQueryValue(parentId);
	if (safeParentId) params.set('parentId', safeParentId);
	params.set('recursive', 'true');
	const types = Array.isArray(itemTypes) ? itemTypes.join(',') : itemTypes;
	if (typeof types === 'string' && types.trim()) {
		params.set('includeItemTypes', types.trim());
	}
	const data = await service._request(`/Items/Filters2?${params.toString()}`, {
		context: 'getItemFilterTags'
	});
	if (!Array.isArray(data?.Tags)) {
		throw new Error('getItemFilterTags returned no tag list');
	}
	return data.Tags.filter((tag) => typeof tag === 'string');
};

export const getItemDetails = async (service, itemId, {includeTrickplay = false} = {}) => {
	try {
		return await service._request(
			`/Users/${service.userId}/Items/${itemId}?fields=Overview,Genres,People,Studios,MediaStreams${includeTrickplay ? ',Trickplay' : ''}`,
			{
				context: 'getItem'
			}
		);
	} catch (error) {
		console.error('getItem error:', error);
		return null;
	}
};

export const getSeriesSeasons = async (service, seriesId) => {
	try {
		return await service._fetchItems(
			`/Shows/${seriesId}/Seasons?userId=${service.userId}&fields=Overview`,
			{},
			'getSeasons'
		);
	} catch (error) {
		console.error('getSeasons error:', error);
		return [];
	}
};

export const getSeasonEpisodes = async (service, seriesId, seasonId) => {
	try {
		return await service._fetchItems(
			`/Shows/${seriesId}/Episodes?seasonId=${seasonId}&userId=${service.userId}&fields=Overview,SeriesName,ParentIndexNumber,IndexNumber`,
			{},
			'getEpisodes'
		);
	} catch (error) {
		console.error('getEpisodes error:', error);
		return [];
	}
};

export const getUnwatchedSeriesEpisodes = async (service, seriesId, limit = 30, startIndex = 0) => {
	if (!seriesId) return {items: [], totalRecordCount: 0, nextStartIndex: 0, hasMore: false};
	const safeLimit = Math.min(200, Math.max(1, Math.trunc(Number(limit) || 30)));
	const safeStartIndex = Math.max(0, Math.trunc(Number(startIndex) || 0));
	const params = new URLSearchParams({
		userId: service.userId,
		isPlayed: 'false',
		enableImages: 'true',
		enableTotalRecordCount: 'true',
		fields: 'PrimaryImageAspectRatio,BackdropImageTags,ImageTags,PrimaryImageTag,UserData,Overview,PremiereDate',
		limit: String(safeLimit),
		startIndex: String(safeStartIndex)
	});
	const data = await service._request(`/Shows/${encodeURIComponent(seriesId)}/Episodes?${params.toString()}`, {
		context: 'getUnwatchedSeriesEpisodes'
	});
	const items = Array.isArray(data?.Items) ? data.Items : [];
	const totalRecordCount = Number.isInteger(data?.TotalRecordCount) ? data.TotalRecordCount : items.length;
	const nextStartIndex = safeStartIndex + items.length;
	return {items, totalRecordCount, nextStartIndex, hasMore: nextStartIndex < totalRecordCount};
};

export const getNextUpEpisodeForSeries = async (service, seriesId) => {
	try {
		const data = await service._request(
			`/Shows/NextUp?seriesId=${seriesId}&userId=${service.userId}&fields=Overview,SeriesName,ParentIndexNumber,IndexNumber`,
			{
				context: 'getNextUpEpisode'
			}
		);
		if (data.Items && data.Items.length > 0) {
			return data.Items[0];
		}
		const seasonsData = await service._request(
			`/Shows/${seriesId}/Seasons?userId=${service.userId}`,
			{
				context: 'getNextUpEpisode seasons'
			}
		);
		if (seasonsData.Items && seasonsData.Items.length > 0) {
			const firstSeason = seasonsData.Items.find((season) => season.IndexNumber > 0) || seasonsData.Items[0];
			const episodes = await service.getEpisodes(seriesId, firstSeason.Id);
			return episodes[0] || null;
		}

		return null;
	} catch (error) {
		console.error('getNextUpEpisode error:', error);
		return null;
	}
};

export const searchLibraryItemsPage = async (service, searchTerm, itemTypes = null, limit = 25, startIndex = 0, signal) => {
	try {
		const safeStartIndex = Math.max(0, Number(startIndex) || 0);
		let url = `${service.serverUrl}/Users/${service.userId}/Items?searchTerm=${encodeURIComponent(searchTerm)}&limit=${limit}&startIndex=${safeStartIndex}&recursive=true&fields=Overview,PrimaryImageAspectRatio,BackdropImageTags,ImageTags,PrimaryImageTag,SeriesPrimaryImageTag,SeriesName,SeriesId,ParentBackdropItemId,ParentBackdropImageTags,SeasonId,ParentId,ParentIndexNumber,IndexNumber,UserData&imageTypeLimit=1&enableTotalRecordCount=true`;

		if (itemTypes && itemTypes.length > 0) {
			const types = Array.isArray(itemTypes) ? itemTypes.join(',') : itemTypes;
			url += `&includeItemTypes=${types}`;
		}

		const data = await service._request(url, {context: 'search', signal});
		const items = Array.isArray(data?.Items) ? data.Items : [];
		const totalRecordCount = Number(data?.TotalRecordCount);
		return {
			items,
			startIndex: safeStartIndex,
			totalRecordCount: Number.isFinite(totalRecordCount) ? totalRecordCount : null
		};
	} catch (error) {
		if (!signal?.aborted) console.error('search error:', error);
		return {
			items: [],
			startIndex: Math.max(0, Number(startIndex) || 0),
			totalRecordCount: null,
			error
		};
	}
};

export const searchLibraryItems = async (service, searchTerm, itemTypes = null, limit = 25, startIndex = 0) => {
	const page = await searchLibraryItemsPage(service, searchTerm, itemTypes, limit, startIndex);
	return page.items;
};

export const getFavoriteMediaItems = async (
	service,
	itemTypes = ['Movie', 'Series'],
	limit = 100,
	startIndex = 0,
	options = {}
) => {
	try {
		const safeLimit = Number.isFinite(Number(limit)) ? Math.max(1, Math.trunc(Number(limit))) : 100;
		const safeStartIndex = Number.isFinite(Number(startIndex)) ? Math.max(0, Math.trunc(Number(startIndex))) : 0;
		const types = Array.isArray(itemTypes) ? itemTypes.join(',') : itemTypes;
		const params = new URLSearchParams();
		params.set('filters', 'IsFavorite');
		params.set('includeItemTypes', types);
		params.set('limit', String(safeLimit));
		params.set('startIndex', String(safeStartIndex));
		params.set('recursive', 'true');
		params.set('sortBy', 'SortName');
		params.set('sortOrder', 'Ascending');
		params.set('fields', 'Overview,PrimaryImageAspectRatio,BackdropImageTags,ImageTags,PrimaryImageTag,SeriesPrimaryImageTag,SeriesName,SeriesId,ParentBackdropItemId,ParentBackdropImageTags,SeasonId,ParentId,ParentIndexNumber,IndexNumber,UserData');
		params.set('imageTypeLimit', '1');
		if (typeof options?.searchTerm === 'string' && options.searchTerm.trim()) {
			params.set('searchTerm', options.searchTerm.trim());
		}
		return await service._fetchItems(
			`/Users/${service.userId}/Items?${params.toString()}`,
			{},
			'getFavorites'
		);
	} catch (error) {
		console.error('getFavorites error:', error);
		return [];
	}
};

export const getSystemInfo = async (service) => {
	try {
		return await service._request('/System/Info', {
			context: 'getServerInfo'
		});
	} catch (error) {
		console.error('getServerInfo error:', error);
		return null;
	}
};

export const getPublicSystemInfo = async (service) => {
	try {
		return await service._request('/System/Info/Public', {
			includeAuth: false,
			context: 'getPublicServerInfo',
			suppressAuthHandling: true
		});
	} catch (error) {
		console.error('getPublicServerInfo error:', error);
		return null;
	}
};

const SEGMENT_TICKS_PER_SECOND = JELLYFIN_TICKS_PER_SECOND;
const MIN_SEGMENT_DURATION_TICKS = 1 * SEGMENT_TICKS_PER_SECOND;
const MAX_INTRO_LIKE_SEGMENT_DURATION_SECONDS = 8 * 60;
const MAX_SEGMENT_SHARE_OF_RUNTIME = 0.85;
const MAX_INTRO_LIKE_SEGMENT_SHARE_OF_RUNTIME = 0.35;

const INTRO_LIKE_SEGMENT_TYPES = new Set(['intro', 'recap', 'preview']);
const CANONICAL_SEGMENT_TYPE_BY_KEY = {
	intro: 'Intro',
	recap: 'Recap',
	preview: 'Preview',
	outro: 'Outro',
	credits: 'Credits'
};

const toFiniteTick = (value) => {
	const parsed = Number(value);
	if (!Number.isFinite(parsed)) return null;
	return Math.trunc(parsed);
};

const normalizeSegmentType = (value) => {
	const raw = String(value || '').trim();
	if (!raw) return 'Segment';
	const normalizedKey = raw.toLowerCase();
	return CANONICAL_SEGMENT_TYPE_BY_KEY[normalizedKey] || raw;
};

const normalizeRuntimeTicks = (value) => {
	const ticks = toFiniteTick(value);
	if (ticks === null || ticks <= 0) return null;
	return ticks;
};

const normalizeMediaSegment = (segment, index, runtimeTicks = null) => {
	const startTicksRaw = toFiniteTick(segment?.StartTicks);
	const endTicksRaw = toFiniteTick(segment?.EndTicks);
	if (startTicksRaw === null || endTicksRaw === null) return null;

	const startTicks = Math.max(0, startTicksRaw);
	let endTicks = endTicksRaw;
	if (runtimeTicks !== null) {
		if (startTicks >= runtimeTicks) return null;
		endTicks = Math.min(endTicks, runtimeTicks);
	}
	if (endTicks <= startTicks) return null;

	const durationTicks = endTicks - startTicks;
	if (durationTicks < MIN_SEGMENT_DURATION_TICKS) return null;

	const normalizedType = normalizeSegmentType(segment?.Type);
	const normalizedTypeKey = normalizedType.toLowerCase();
	const isIntroLike = INTRO_LIKE_SEGMENT_TYPES.has(normalizedTypeKey);
	const durationSeconds = durationTicks / SEGMENT_TICKS_PER_SECOND;
	if (isIntroLike && durationSeconds > MAX_INTRO_LIKE_SEGMENT_DURATION_SECONDS) return null;
	if (runtimeTicks !== null) {
		const segmentShare = durationTicks / runtimeTicks;
		if (segmentShare >= MAX_SEGMENT_SHARE_OF_RUNTIME) return null;
		if (isIntroLike && segmentShare >= MAX_INTRO_LIKE_SEGMENT_SHARE_OF_RUNTIME) return null;
	}

	const normalizedId = segment?.Id || `${normalizedTypeKey || 'segment'}-${startTicks}-${endTicks}-${index}`;
	return {
		...segment,
		Id: normalizedId,
		Type: normalizedType,
		StartTicks: startTicks,
		EndTicks: endTicks
	};
};

export const getItemMediaSegments = async (service, itemId, options = {}) => {
	if (!service.serverUrl || !service.accessToken || !itemId) return [];
	try {
		const data = await service._request(`/MediaSegments/${itemId}`, {
			context: 'getMediaSegments'
		});
		const runtimeTicks = normalizeRuntimeTicks(options?.itemRunTimeTicks);
		const rawSegments = Array.isArray(data?.Items) ? data.Items : [];
		const normalizedSegments = rawSegments
			.map((segment, index) => normalizeMediaSegment(segment, index, runtimeTicks))
			.filter(Boolean);
		const droppedCount = rawSegments.length - normalizedSegments.length;
		if (droppedCount > 0) {
			console.warn(
				`[libraryApi] Filtered ${droppedCount}/${rawSegments.length} invalid media segments for item ${itemId}.`
			);
		}
		return normalizedSegments;
	} catch (error) {
		console.error('getMediaSegments error:', error);
		return [];
	}
};
