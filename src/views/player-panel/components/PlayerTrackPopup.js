import {memo, useRef} from 'react';
import {VirtualList} from '@enact/sandstone/VirtualList';
import ri from '@enact/ui/resolution';
import {SCROLLER_OVERSCROLL_EFFECT_OFF} from '../../../constants/scroller';
import Popup from '../../../components/BreezyPopup';
import BodyText from '@enact/sandstone/BodyText';
import Scroller from '../../../components/AppScroller';
import SelectionOptionButton from '../../../components/SelectionOptionButton';
import {usePopupInitialFocus} from '../../../hooks/usePopupInitialFocus';
import {usePerformanceMode} from '../../../hooks/usePerformanceMode';
import {PERFORMANCE_MODES} from '../../../utils/performanceMode';
import css from '../../PlayerPanel.module.less';
import popupStyles from '../../../styles/popupStyles.module.less';
import {popupShellCss} from '../../../styles/popupStyles';

const TRACK_ROW_SIZE = ri.scale(120);
const VIRTUAL_TRACK_THRESHOLD = 20;

const TrackOption = ({index, tracks, includeOffOption, offLabel, currentTrack, getTrackLabel, onTrackClick, ...rest}) => {
	const off = includeOffOption && index === 0;
	const track = tracks[index - (includeOffOption ? 1 : 0)];
	if (!off && !track) return null;
	const trackIndex = off ? -1 : track.Index;
	return (
		<SelectionOptionButton
			{...rest}
			className={css.trackOption}
			data-track-index={trackIndex}
			selected={currentTrack === trackIndex}
			onClick={onTrackClick}
		>
			{off ? offLabel : getTrackLabel(track)}
		</SelectionOptionButton>
	);
};

const TrackOptions = memo(function TrackOptions (props) {
	const count = props.tracks.length + Number(props.includeOffOption);
	if (count >= VIRTUAL_TRACK_THRESHOLD) {
		return (
			<VirtualList
				className={css.virtualTrackList}
				dataSize={count}
				itemSize={TRACK_ROW_SIZE}
				itemRenderer={TrackOption}
				childProps={props}
				overscrollEffectOn={SCROLLER_OVERSCROLL_EFFECT_OFF}
				snapToCenter={false}
			/>
		);
	}
	return (
		<Scroller className={css.trackList}>
			<div className={css.trackOptionList}>
				{Array.from({length: count}, (_, index) => (
					<TrackOption key={index} index={index} {...props} />
				))}
			</div>
		</Scroller>
	);
});

const PlayerTrackPopup = ({
	open,
	onClose,
	title,
	tracks,
	currentTrack,
	onTrackClick,
	getTrackLabel,
	includeOffOption = false,
	offLabel = 'Off'
}) => {
	const popupContentRef = useRef(null);
	const mode = usePerformanceMode();
	usePopupInitialFocus(open, popupContentRef);

	return (
		<Popup
			open={open}
			noAnimation={mode !== PERFORMANCE_MODES.NORMAL}
			onClose={onClose}
			position="center"
			css={popupShellCss}
		>
			<div
				ref={popupContentRef}
				className={`${popupStyles.popupSurface} ${css.trackPopup}`}
				data-popup-focus-scope="true"
			>
				<BodyText className={css.popupTitle}>{title}</BodyText>
				<TrackOptions key={includeOffOption ? 'subtitle' : 'audio'} {...{tracks, currentTrack, onTrackClick, getTrackLabel, includeOffOption, offLabel}} />
			</div>
		</Popup>
	);
};

export default memo(PlayerTrackPopup);
