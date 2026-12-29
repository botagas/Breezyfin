import {useLayoutEffect, useRef} from 'react';

const ATTRIBUTE = 'data-bf-library-image-layers';

export const useLibraryImageLayers = active => {
	const viewport = useRef(null);
	useLayoutEffect(() => {
		const node = viewport.current;
		if (!active || !node) return undefined;
		const clear = () => node.removeAttribute(ATTRIBUTE);
		const sync = () => {
			if (document.hidden || !document.hasFocus()) clear();
			else node.setAttribute(ATTRIBUTE, 'on');
		};
		// The webOS screensaver can take window focus without hiding the document.
		window.addEventListener('blur', clear);
		window.addEventListener('focus', sync);
		document.addEventListener('visibilitychange', sync);
		sync();
		return () => {
			window.removeEventListener('blur', clear);
			window.removeEventListener('focus', sync);
			document.removeEventListener('visibilitychange', sync);
			clear();
		};
	}, [active]);
	return viewport;
};
