import Scroller from '../../../components/AppScroller';
import {useSettingsTab} from '../hooks/useSettingsTab';
import SettingsSections from './SettingsSections';
import css from '../../SettingsPanel.module.less';

const SettingsScroller = ({isActive, cbScrollTo, onScroll, onScrollStop, ...sections}) => {
	const {activeTabKey, firstSectionOnly, selectTab, contentRef} = useSettingsTab(isActive);
	return (
		<Scroller
			className={css.settingsContainer}
			cbScrollTo={cbScrollTo}
			onScroll={onScroll}
			onScrollStop={onScrollStop}
		>
			<SettingsSections
				{...sections}
				contentRef={contentRef}
				activeTabKey={activeTabKey}
				firstSectionOnly={firstSectionOnly}
				onActiveTabChange={selectTab}
			/>
		</Scroller>
	);
};

export default SettingsScroller;
