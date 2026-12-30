import {useCallback, useState} from 'react';
import Button from '../../../components/BreezyButton';
import PosterMediaCard from '../../../components/PosterMediaCard';
import {getPosterCardImageUrls} from '../../../utils/mediaItemUtils';
import {getMediaCardPresentation} from '../../../utils/mediaCardPresentation';
import css from '../../FavoritesPanel.module.less';

const FavoriteGridCard = ({
	item, index, onVirtualItemFocusEvent, handleFavoriteCardClick,
	handleUnfavoriteClick, handleToggleWatchedClick, ...itemProps
}) => {
	const [activeItem, setActiveItem] = useState(null);
	const showActions = useCallback(() => setActiveItem(item.Id), [item.Id]);
	const imageCandidates = getPosterCardImageUrls(item);
	const presentation = getMediaCardPresentation(item);
	return (
		<PosterMediaCard
			{...itemProps}
			data-index={index}
			itemId={item.Id}
			className={css.favoriteCard}
			imageCandidates={imageCandidates}
			title={presentation.title}
			subtitle={presentation.subtitle}
			contextBadge={presentation.contextBadge}
			contextBadgeExtras={(
				<>
					<span className={css.favoriteBadge}>{'\u2665'}</span>
					{item.UserData?.Played === true ? <span className={css.watchedBadge}>{'\u2713'}</span> : null}
				</>
			)}
			ariaLabel={presentation.ariaLabel}
			placeholderText={item.Name?.charAt(0) || '?'}
			progressPercent={item.UserData?.PlayedPercentage}
			onClick={handleFavoriteCardClick}
			onFocus={onVirtualItemFocusEvent}
			onMouseEnter={showActions}
			onFocusCapture={showActions}
			overlayContent={activeItem === item.Id && (
				<div className={css.favoriteOverlayFrame}>
					<div className={css.favoriteActionColumn}>
						<Button
							className={css.unfavoriteButton}
							icon="heart"
							css={{icon: css.favoriteActionIcon}}
							size="small"
							data-item-id={item.Id}
							onClick={handleUnfavoriteClick}
							title="Remove from favorites"
						/>
						<Button
							className={`${css.watchedToggleButton} ${item.UserData?.Played ? css.watchedToggleButtonActive : ''}`}
							icon="check"
							css={{icon: css.watchedActionIcon}}
							size="small"
							data-item-id={item.Id}
							onClick={handleToggleWatchedClick}
							title={item.UserData?.Played ? 'Mark as unwatched' : 'Mark as watched'}
						/>
					</div>
				</div>
			)}
		/>
	);
};

export default FavoriteGridCard;
