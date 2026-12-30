import {useCallback, useRef} from 'react';
import jellyfinService from '../../../services/jellyfinService';

const SERIES_UNPLAYED_CACHE_TTL_MS = 5 * 60 * 1000;
const SERIES_UNPLAYED_CACHE_MAX_ENTRIES = 40;

const pruneSeriesUnplayedCache = (cache, now = Date.now()) => {
	if (!cache || typeof cache.entries !== 'function') return;
	for (const [seriesId, value] of cache.entries()) {
		if (!value?.timestamp || now - value.timestamp >= SERIES_UNPLAYED_CACHE_TTL_MS) {
			cache.delete(seriesId);
		}
	}
	if (cache.size <= SERIES_UNPLAYED_CACHE_MAX_ENTRIES) return;
	const oldestEntries = [...cache.entries()]
		.sort(([, left], [, right]) => (left?.timestamp || 0) - (right?.timestamp || 0));
	oldestEntries
		.slice(0, Math.max(0, cache.size - SERIES_UNPLAYED_CACHE_MAX_ENTRIES))
		.forEach(([seriesId]) => cache.delete(seriesId));
};

export const useHomeEpisodeProgress = () => {
	const seriesUnplayedCacheRef = useRef(new Map());
	return useCallback(async (episodeGroups = []) => {
		const normalizedGroups = episodeGroups.map((group) => (Array.isArray(group) ? group : []));
		const allEpisodes = normalizedGroups.reduce((episodes, group) => episodes.concat(group), []);
		const seriesIds = [...new Set(
			allEpisodes
				.filter((episode) => episode?.Type === 'Episode' && episode?.SeriesId)
				.map((episode) => episode.SeriesId)
		)];
		if (seriesIds.length === 0) {
			return normalizedGroups;
		}

		const cache = seriesUnplayedCacheRef.current;
		const now = Date.now();
		pruneSeriesUnplayedCache(cache, now);
		const missingSeriesIds = seriesIds.filter((seriesId) => {
			const cached = cache.get(seriesId);
			return !(cached && now - cached.timestamp < SERIES_UNPLAYED_CACHE_TTL_MS);
		});

		if (missingSeriesIds.length > 0) {
			const seriesItems = await jellyfinService.getItemsUserData(missingSeriesIds);
			const fetchedAt = Date.now();
			seriesItems.forEach((series) => {
				if (!series?.Id) return;
				const count = Number(series?.UserData?.UnplayedItemCount);
				cache.set(series.Id, {
					count: Number.isFinite(count) ? count : 0,
					timestamp: fetchedAt
				});
			});
			pruneSeriesUnplayedCache(cache);
		}

		return normalizedGroups.map((episodes) => episodes.map((episode) => {
			if (episode?.Type !== 'Episode' || !episode?.SeriesId) return episode;
			const cached = cache.get(episode.SeriesId);
			if (!cached || cached.count <= 0) return episode;
			return {
				...episode,
				UnplayedItemCount: cached.count
			};
		}));
	}, []);
};
