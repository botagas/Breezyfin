import {memo} from 'react';
import PosterMediaCard from '../../../components/PosterMediaCard';
import {getPosterCardImageUrls} from '../../../utils/mediaItemUtils';
import {getMediaCardPresentation} from '../../../utils/mediaCardPresentation';
import css from '../../SearchPanel.module.less';

const SearchResultCard = ({item, index, ...cardProps}) => {
	const presentation = getMediaCardPresentation(item, {includePersonRole: true});
	return (
		<PosterMediaCard
			{...cardProps}
			data-index={index}
			itemId={item.Id}
			className={css.resultCard}
			imageCandidates={getPosterCardImageUrls(item)}
			title={presentation.title}
			subtitle={presentation.subtitle}
			contextBadge={presentation.contextBadge}
			ariaLabel={presentation.ariaLabel}
			placeholderText={item.Name?.charAt(0) || '?'}
			showWatched={item.UserData?.Played === true}
			progressPercent={item.UserData?.PlayedPercentage}
		/>
	);
};

export default memo(SearchResultCard);
