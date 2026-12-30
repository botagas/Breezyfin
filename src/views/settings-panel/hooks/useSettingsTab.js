import {useCallback, useEffect, useRef, useState} from 'react';
import {DEFAULT_SETTINGS_TAB_KEY, isSettingsTabKey} from '../utils/settingsViewModel';

const stagedTabs = new Set(['playback', 'diagnostics', 'subtitles']);

// Keep both commits above AppScroller so Sandstone measures the completed content.
export const useSettingsTab = (isActive) => {
	const contentRef = useRef(null);
	const [tab, setTab] = useState({key: DEFAULT_SETTINGS_TAB_KEY, pending: false});
	const selectTab = useCallback((key) => {
		if (!isSettingsTabKey(key)) return;
		setTab(current => current.key === key ? current : {key, pending: stagedTabs.has(key)});
	}, []);

	useEffect(() => {
		if (!isActive || !tab.pending) return undefined;
		const reveal = () => setTab(current => current === tab ? {...current, pending: false} : current);
		const content = contentRef.current;
		const rows = content?.querySelectorAll('[data-settings-row]');
		if (rows?.length && typeof window.IntersectionObserver === 'function') {
			let observing = true;
			const observer = new window.IntersectionObserver(entries => {
				if (observing && entries.some(entry => entry.isIntersecting)) reveal();
			});
			const last = rows[rows.length - 1];
			const onFocus = event => {
				if (last.contains(event.target) || rows[rows.length - 2]?.contains(event.target)) reveal();
			};
			observer.observe(last);
			content.addEventListener('focusin', onFocus);
			return () => {
				observing = false;
				observer.disconnect();
				content.removeEventListener('focusin', onFocus);
			};
		}
		let frame = window.requestAnimationFrame(() => {
			frame = window.requestAnimationFrame(reveal);
		});
		return () => window.cancelAnimationFrame(frame);
	}, [isActive, tab]);

	return {activeTabKey: tab.key, firstSectionOnly: tab.pending, selectTab, contentRef};
};
