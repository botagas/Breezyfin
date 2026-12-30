import {getItemDetails, getLibraryChildItems, getLatestMediaItems, getNextUpItems, getRecentlyAddedItems, getResumeMediaItems} from '../../../src/services/jellyfin/libraryApi.js';
import {card} from './catalog.mjs';
import {browseApi} from './browse-api.mjs';

// The production query builders accept a service-shaped transport. Keep the
// session and response envelope local, without importing React or saved accounts.
export function queries(session) {
	const userId = session.userId;
	const service = (signal, envelope = false) => ({
		serverUrl: '', userId,
		_request: path => session.json(path, signal),
		async _fetchItems(path) {
			const result = await session.json(path, signal);
			if (!Array.isArray(result?.Items)) throw Error('Invalid item list');
			return envelope ? result : result.Items;
		}
	});
	return {
		...browseApi(session, service),
		details(id, signal) {
			return getItemDetails({
				userId, _request: path => session.json(path, signal)
			}, encodeURIComponent(id));
		},
		async movies(signal, filters) {
			const {Items} = await session.json('/Users/' + userId + '/Views', signal);
			const movies = Items.filter(item => item.CollectionType === 'movies');
			const library = movies.find(item => item.Name === 'Movies') || movies[0];
			if (!library) throw Error('No Movies library');
			return (cursor, size, abort) => getLibraryChildItems(
				service(abort, true), library.Id, ['Movie'], size, cursor, {throwOnError: true, filters}
			);
		},
		async homePreview(signal, count) {
			const api = service(signal);
			const options = {throwOnError: true};
			return Promise.allSettled([
				getResumeMediaItems(api, count, 0, options),
				getNextUpItems(api, count, 0, options),
				getRecentlyAddedItems(api, count, 0, options),
				getLatestMediaItems(api, ['Movie'], count, 0, options),
				getLatestMediaItems(api, ['Series'], count, 0, options)
			]);
		},
		async home(signal) {
			const api = service(signal);
			const options = {throwOnError: true};
			const rows = [
				['Continue Watching', getResumeMediaItems(api, 12, 0, options)],
				['Next Up', getNextUpItems(api, 12, 0, options)],
				['Latest Movies', getLatestMediaItems(api, ['Movie'], 16, 0, options)],
				['Latest Series', getLatestMediaItems(api, ['Series'], 16, 0, options)]
			];
			const results = await Promise.allSettled(rows.map(([, request]) => request));
			return results.flatMap((result, i) => result.status === 'fulfilled' && result.value?.length
				? [{name: rows[i][0], items: result.value.map(card)}] : []);
		}
	};
}
