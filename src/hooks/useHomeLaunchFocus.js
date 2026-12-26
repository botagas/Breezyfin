import {useEffect, useRef} from 'react';
import {usePopupInitialFocus} from './usePopupInitialFocus';
import {focusDirectionalGridTarget} from '../utils/gridFocus';
import {KeyCodes} from '../utils/keyCodes';

const directions = {
	[KeyCodes.LEFT]: 'left', [KeyCodes.RIGHT]: 'right', [KeyCodes.UP]: 'up', [KeyCodes.DOWN]: 'down'
};
const selector = '[data-home-action]:not([disabled]):not([aria-disabled="true"])';

// A cold launch or pointer exit can leave the underlying panel holding focus.
export const useHomeLaunchFocus = (primary = false) => {
	const ref = useRef(null);
	usePopupInitialFocus(true, ref, {selector: primary ? '[data-home-primary]' : selector, focusOnMount: true});
	useEffect(() => {
		const navigate = (event) => {
			const direction = directions[event.keyCode || event.which] || /^Arrow(Left|Right|Up|Down)$/.exec(event.key)?.[1]?.toLowerCase();
			if (!direction || event.defaultPrevented || document.hidden || !ref.current) return;
			const cards = Array.from(ref.current.querySelectorAll(selector)).filter((node) => node.getClientRects().length);
			const currentCard = cards.find((node) => node.contains(document.activeElement));
			if (!currentCard) {
				(cards.find((card) => card.hasAttribute('data-home-primary')) || cards[0])?.focus();
			} else {
				focusDirectionalGridTarget({cards, currentCard, direction});
			}
			if (!ref.current?.contains(document.activeElement)) return;
			event.preventDefault();
			event.stopImmediatePropagation();
		};
		window.addEventListener('keydown', navigate, true);
		return () => window.removeEventListener('keydown', navigate, true);
	}, []);
	return ref;
};
