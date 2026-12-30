import {fireEvent, screen} from '@testing-library/react';
import {renderWithBreezyfin} from '../../../../testUtils/renderWithBreezyfin';
import FavoriteGridCard from '../FavoriteGridCard';

jest.mock('../../../../utils/mediaItemUtils', () => ({getPosterCardImageUrls: () => []}));

it('mounts actions for focus or pointer entry and resets on card recycling', () => {
	const focus = jest.fn();
	const card = Id => (
		<FavoriteGridCard item={{Id, Name: Id, Type: 'Movie'}} index={0} onVirtualItemFocusEvent={focus} />
	);
	const view = renderWithBreezyfin(card('first'));
	const root = screen.getByLabelText('first');
	expect(screen.queryByTitle('Remove from favorites')).toBeNull();
	fireEvent.focus(root);
	expect(focus).toHaveBeenCalled();
	expect(screen.getByTitle('Mark as watched')).toBeTruthy();
	fireEvent.blur(root);
	expect(screen.getByTitle('Remove from favorites')).toBeTruthy();
	view.rerender(card('second'));
	expect(screen.queryByTitle('Remove from favorites')).toBeNull();
	fireEvent.mouseEnter(screen.getByLabelText('second'));
	expect(screen.getByTitle('Remove from favorites').dataset.itemId).toBe('second');
});
