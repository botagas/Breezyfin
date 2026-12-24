import {fireEvent, render, screen} from '@testing-library/react';
import PlayerMediaSurface from '../PlayerMediaSurface';

it('shows artwork only if the preview fails and removes both layers when ready', () => {
	const url = jest.fn().mockReturnValue('tile.jpg');
	const props = {
		getTileUrl: url,
		item: {Id: 'film'}, videoRef: {current: null}, backdropUrls: ['backdrop.jpg'],
		mediaSourceData: {
			__itemId: 'film', Id: 'source',
			__trickplay: {source: {320: {Width: 320, Height: 180, Interval: 10000, TileWidth: 5, TileHeight: 5, ThumbnailCount: 100}}}
		}
	};
	const {rerender} = render(<PlayerMediaSurface {...props} showBackdrop loading previewSeconds={312} />);
	expect(url).toHaveBeenCalledWith('film', 'source', 320, 1);
	expect(screen.queryByAltText('Playback')).toBeNull();
	fireEvent.error(screen.getByAltText(''));
	expect(screen.queryByAltText('')).toBeNull();
	expect(screen.getByAltText('Playback').getAttribute('src')).toBe('backdrop.jpg');
	rerender(<PlayerMediaSurface {...props} />);
	expect(screen.queryByAltText('Playback')).toBeNull();
});

it('updates the crop at interval boundaries and replaces the image only on a new sheet', () => {
	const props = {
		getTileUrl: (itemId, version, width, index) => `tile-${index}.jpg`,
		item: {Id: 'film'}, videoRef: {current: null}, backdropUrls: ['backdrop.jpg'],
		loading: true, showBackdrop: true
	};
	const source = {
		__itemId: 'film', Id: 'source',
		__trickplay: {source: {320: {Width: 320, Height: 180, Interval: 10000, TileWidth: 10, TileHeight: 10, ThumbnailCount: 747}}}
	};
	const {rerender} = render(<PlayerMediaSurface {...props} previewSeconds={1406.926} />);
	expect(screen.queryByAltText('Playback')).toBeNull();
	const frame = seconds => <PlayerMediaSurface {...props} mediaSourceData={source} previewSeconds={seconds} />;
	rerender(frame(1406.926));
	const tile = screen.getByAltText('');
	fireEvent.load(tile);
	expect(tile.style.top).toBe('-400%');
	expect(tile.style.left).toBe('0%');
	rerender(frame(1410));
	expect(screen.getByAltText('')).toBe(tile);
	expect(tile.style.left).toBe('-100%');
	rerender(frame(999));
	expect(screen.getByAltText('').getAttribute('src')).toBe('tile-0.jpg');
	expect(screen.getByAltText('').style.left).toBe('-900%');
	expect(screen.queryByAltText('Playback')).toBeNull();
});
