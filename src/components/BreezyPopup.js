import {useCallback, useRef} from 'react';
import {off} from '@enact/core/dispatcher';
import Popup from '@enact/sandstone/Popup';

const BreezyPopup = (props) => {
	const instance = useRef(null);
	const attach = useCallback(next => {
		const previous = instance.current;
		instance.current = next;
		if (!previous || previous === next) return;
		// WA-012: an interrupted transition skips Sandstone's normal hide cleanup.
		// Only the owning Pause instance can release this lock.
		previous.paused?.resume?.();
		if (typeof previous.handleKeyDown === 'function') off('keydown', previous.handleKeyDown);
	}, []);

	return <Popup {...props} ref={attach} />;
};

export default Popup.prototype?.isReactComponent ? BreezyPopup : Popup;
