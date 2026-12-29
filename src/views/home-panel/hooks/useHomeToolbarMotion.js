import {useCallback, useLayoutEffect, useRef} from 'react';

// Keep the toolbar stable between individual remote presses.
const SCROLL_IDLE_MS = 580;

export const useHomeToolbarMotion = (active, resetToken) => {
	const panel = useRef(null);
	const timer = useRef(null);
	const clear = useCallback(() => {
		window.clearTimeout(timer.current);
		panel.current?.removeAttribute('data-bf-browse-motion');
		panel.current = null;
		timer.current = null;
	}, []);
	useLayoutEffect(() => clear, [active, clear, resetToken]);
	const onScrollCapture = useCallback(({currentTarget}) => {
		if (!panel.current) {
			const {bfNavTheme, bfBackdropFilter, bfAllAnimations} = document.documentElement.dataset;
			if (bfNavTheme !== 'elegant' || bfBackdropFilter !== 'on' || bfAllAnimations === 'off') return;
			panel.current = currentTarget;
			currentTarget.setAttribute('data-bf-browse-motion', 'on');
		}
		window.clearTimeout(timer.current);
		timer.current = window.setTimeout(clear, SCROLL_IDLE_MS);
	}, [clear]);
	return active ? onScrollCapture : undefined;
};
