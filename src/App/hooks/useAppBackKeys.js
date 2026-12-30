import {useEffect} from 'react';
import {useCommittedCallback} from '../../hooks/useCommittedCallback';
import {isBackKey, KeyCodes} from '../../utils/keyCodes';
import {isEditableTarget} from '../utils/appInput';

const consume = event => {
	event.preventDefault();
	event.stopImmediatePropagation();
};

export const useAppBackKeys = (handleBack) => {
	const back = useCommittedCallback(handleBack);
	useEffect(() => {
		const handled = new Set();
		const pushBackState = () => window.history.pushState({breezyfin: true}, document.title);
		const press = code => {
			handled.delete(code);
			if (!back()) return false;
			handled.add(code);
			return true;
		};
		// webOS can send popstate instead of keydown, followed by a normal Back keyup.
		const pop = event => {
			if (!press(KeyCodes.BACK)) return;
			event.preventDefault();
			pushBackState();
		};
		const down = event => {
			const code = event.keyCode || event.which;
			if (!isBackKey(code)) return;
			if (event.repeat && handled.has(code)) {
				consume(event);
				return;
			}
			if (code === KeyCodes.BACKSPACE && isEditableTarget(event.target)) {
				handled.delete(code);
				return;
			}
			if (press(code)) consume(event);
		};
		// Sandstone Panels also cancels on release, possibly in the newly restored panel.
		const up = event => {
			if (handled.delete(event.keyCode || event.which)) consume(event);
		};
		const reset = () => handled.clear();
		if (!window.history.state?.breezyfin) pushBackState();
		window.addEventListener('popstate', pop);
		document.addEventListener('keydown', down, true);
		window.addEventListener('keyup', up, true);
		window.addEventListener('blur', reset);
		return () => {
			window.removeEventListener('popstate', pop);
			document.removeEventListener('keydown', down, true);
			window.removeEventListener('keyup', up, true);
			window.removeEventListener('blur', reset);
		};
	}, [back]);
};
