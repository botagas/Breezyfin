import {fireEvent, render, screen} from '@testing-library/react';
import MediaCardImage from '../MediaCardImage';

it('mounts the placeholder only after the WebP retry and remaining candidates fail', () => {
	const card = candidates => <MediaCardImage candidates={candidates} alt="Artwork" placeholder="Unavailable" />;
	const view = render(card(['/poster?format=Webp', '/other', '/other']));
	const image = screen.getByAltText('Artwork');
	expect(screen.queryByText('Unavailable')).toBeNull();
	fireEvent.error(image);
	expect(image.src).not.toContain('format=');
	fireEvent.error(image);
	expect(image.src).toContain('/other');
	expect(screen.queryByText('Unavailable')).toBeNull();
	fireEvent.error(image);
	expect(screen.getByText('Unavailable')).toBeTruthy();
	view.rerender(card(['/next']));
	expect(screen.queryByText('Unavailable')).toBeNull();
	fireEvent.load(screen.getByAltText('Artwork'));
	expect(screen.queryByText('Unavailable')).toBeNull();
	view.rerender(card([]));
	expect(screen.getByText('Unavailable')).toBeTruthy();
});
