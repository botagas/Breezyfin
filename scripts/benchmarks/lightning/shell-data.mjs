import {pager} from './catalog.mjs';
import {detailCard, previewCard} from './detail-model.mjs';
import {library} from './model.mjs';

// A route owns its initial request until commit. A later Back, reset or request
// must invalidate even an adapter that resolves after abort.
export function routeRequest(notify) {
	let controller;
	function cancel() {
		if (!controller) return;
		controller.abort();
		controller = undefined;
		notify('');
	}
	return {
		cancel,
		get pending() { return Boolean(controller); },
		async run(label, read, commit, fail) {
			cancel();
			const owner = new AbortController();
			controller = owner;
			notify(label);
			let value;
			try {
				value = await read(owner.signal);
			} catch {
				if (controller === owner) {
					cancel();
					fail();
				}
				return;
			}
			if (controller !== owner) return;
			controller = undefined;
			notify('');
			commit(value);
		}
	};
}

export function catalog(api, samples, refresh) {
	let movies, disposed = false;
	return {
		async movies(signal) {
			if (movies) return movies;
			const read = await api?.movies(signal);
			if (signal.aborted || disposed) throw Error('Cancelled');
			const pages = read ? pager(read, () => {
				if (movies && !disposed) refresh();
			}) : undefined;
			if (pages) {
				signal.addEventListener('abort', pages.dispose, {once: true});
				await pages.next();
			}
			const items = pages ? pages.items : samples;
			if (signal.aborted || disposed || !items.length) {
				pages?.dispose();
				throw Error(signal.aborted || disposed ? 'Cancelled' : 'Movies unavailable');
			}
			movies = {items, pages, model: library(items, true)};
			return movies;
		},
		async details(item, signal) {
			if (!api) return previewCard(item, samples);
			const response = await api.details(item.id, signal);
			if (signal.aborted || disposed) throw Error('Cancelled');
			return detailCard(response, item);
		},
		dispose() {
			disposed = true;
			movies?.pages?.dispose();
			movies = undefined;
		}
	};
}
