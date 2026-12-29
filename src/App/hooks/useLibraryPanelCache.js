import {useMemo, useRef} from 'react';
import {clearKeyedPanelState, upsertKeyedPanelState} from '../utils/panelStateCache';

// Library owns live pages. Only navigation needs the latest restoration snapshot.
export const useLibraryPanelCache = () => {
	const pages = useRef({});
	return useMemo(() => ({
		read: () => pages.current,
		save(id, page) {
			pages.current = upsertKeyedPanelState(pages.current, id, page);
		},
		clear(id) {
			pages.current = id ? clearKeyedPanelState(pages.current, id) : {};
		}
	}), []);
};
