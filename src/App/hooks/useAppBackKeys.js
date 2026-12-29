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
		const down = event => {
			const code = event.keyCode || event.which;
			if (!isBackKey(code)) return;
			if (event.repeat && handled.has(code)) {
				consume(event);
				return;
			}
			handled.delete(code);
			if (code === KeyCodes.BACKSPACE && isEditableTarget(event.target)) return;
			if (back()) {
				handled.add(code);
				consume(event);
			}
		};
		// Sandstone Panels also cancels on release, possibly in the newly restored panel.
		const up = event => {
			if (handled.delete(event.keyCode || event.which)) consume(event);
		};
		const reset = () => handled.clear();
		document.addEventListener('keydown', down, true);
		window.addEventListener('keyup', up, true);
		window.addEventListener('blur', reset);
		return () => {
			document.removeEventListener('keydown', down, true);
			window.removeEventListener('keyup', up, true);
			window.removeEventListener('blur', reset);
		};
	}, [back]);
};
