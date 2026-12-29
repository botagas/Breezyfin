import {fireEvent, screen} from '@testing-library/react';
import {renderWithBreezyfin} from '../../testUtils/renderWithBreezyfin';
import {getPosterCardImageUrls} from '../../utils/mediaItemUtils';
import SearchResultCard from '../../views/search-panel/components/SearchResultCard';
import PanelPosterMediaCard from '../PanelPosterMediaCard';

jest.mock('../../utils/mediaItemUtils', () => ({
	getPosterCardImageUrls: jest.fn(() => []),
	mergeMediaItemImageCandidates: (item, urls) => urls,
	getSeriesUnplayedCount: () => null,
	hasStartedWatching: () => false
}));

it.each([['Search', SearchResultCard], ['Library', PanelPosterMediaCard]])(
	'%s skips unchanged artwork but updates a recycled card and its events', (_, Card) => {
		getPosterCardImageUrls.mockClear();
		const first = {Id: '1', Name: 'First', Type: 'Movie'};
		const second = {Id: '2', Name: 'Second', Type: 'Movie'};
		const onClick = jest.fn();
		const onFocus = jest.fn();
		const card = item => <Card item={item} index={2} onClick={onClick} onFocus={onFocus} />;
		const {rerender} = renderWithBreezyfin(card(first));
		rerender(card(first));
		expect(getPosterCardImageUrls).toHaveBeenCalledTimes(1);
		rerender(card(second));
		expect(getPosterCardImageUrls).toHaveBeenCalledTimes(2);
		const root = screen.getByLabelText('Second');
		expect(root.dataset.itemId).toBe('2');
		fireEvent.focus(root);
		fireEvent.click(root);
		expect(onFocus).toHaveBeenCalled();
		expect(onClick).toHaveBeenCalledTimes(1);
	}
);
