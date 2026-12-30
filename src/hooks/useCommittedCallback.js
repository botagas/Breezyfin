import {useCallback, useLayoutEffect, useRef} from 'react';

// For UI events only: a stable listener must still use the latest committed state.
export const useCommittedCallback = (callback) => {
	const current = useRef(callback);
	useLayoutEffect(() => {
		current.current = callback;
	}, [callback]);
	return useCallback((...args) => current.current(...args), []);
};
