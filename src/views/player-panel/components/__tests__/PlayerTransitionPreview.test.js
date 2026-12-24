import {act, fireEvent, render, screen} from '@testing-library/react';
import PlayerMediaSurface from '../PlayerMediaSurface';

const getPreviewItem = jest.fn();

const info = {Width: 320, Height: 180, Interval: 10000, TileWidth: 10, TileHeight: 10, ThumbnailCount: 747};
const movie = {Id: 'film', Type: 'Movie'};
const propsFor = (id, seconds) => ({
	getPreviewItem,
	item: movie, mediaSourceData: {Id: id, __itemId: movie.Id}, videoRef: {current: null},
	getTileUrl: (itemId, version, width, index) => `${version}-${index}.jpg`,
	loading: Boolean(seconds), showBackdrop: Boolean(seconds), previewSeconds: seconds,
	backdropUrls: ['backdrop.jpg']
});

beforeEach(() => { getPreviewItem.mockReset(); });

it('loads missing metadata without a resume refresh and reuses a hidden sheet after detach', async () => {
	let complete;
	getPreviewItem.mockReturnValue(new Promise(resolve => { complete = resolve; }));
	const initial = propsFor('source');
	const {rerender} = render(<PlayerMediaSurface {...initial} />);
	expect(getPreviewItem).toHaveBeenCalledWith('film');
	const video = initial.videoRef.current;
	video.currentTime = 1367;
	rerender(<PlayerMediaSurface {...propsFor('source', 1367)} />);
	expect(screen.queryByAltText('Playback')).toBeNull();
	await act(async () => { complete({Id: 'film', Trickplay: {source: {320: info}}, UserData: {PlaybackPositionTicks: 0}}); });
	expect(video.currentTime).toBe(1367);
	const tile = screen.getByAltText('');
	expect(tile.getAttribute('src')).toBe('source-1.jpg');
	fireEvent.load(tile);
	rerender(<PlayerMediaSurface {...propsFor('source')} />);
	expect(tile.closest('[hidden]')).not.toBeNull();
	rerender(<PlayerMediaSurface {...propsFor('source', 1410)} mediaSourceData={null} />);
	expect(tile.closest('[hidden]')).not.toBeNull();
	rerender(<PlayerMediaSurface {...propsFor('source', 1410)} />);
	expect(screen.getByAltText('')).toBe(tile);
	expect(tile.closest('[hidden]')).toBeNull();
	expect(tile.style.left).toBe('-100%');
	expect(getPreviewItem).toHaveBeenCalledTimes(1);
});

it('ignores a late response from a replaced version even if it includes the new version', async () => {
	let complete;
	getPreviewItem.mockReturnValueOnce(new Promise(resolve => { complete = resolve; }))
		.mockResolvedValueOnce({Id: 'film', Trickplay: {second: {320: info}}});
	const {rerender} = render(<PlayerMediaSurface {...propsFor('first', 1400)} />);
	rerender(<PlayerMediaSurface {...propsFor('second', 1400)} />);
	const tile = await screen.findByAltText('');
	await act(async () => { complete({Id: 'film', Trickplay: {second: {320: {...info, Interval: 30000}}}}); });
	expect(screen.getByAltText('')).toBe(tile);
	expect(tile.getAttribute('src')).toBe('second-1.jpg');
});

it.each(['absent', 'failed', 'wrong item'])('falls back once for %s metadata', async kind => {
	if (kind === 'failed') getPreviewItem.mockRejectedValueOnce(new Error('offline'));
	else {
		getPreviewItem.mockResolvedValueOnce(kind === 'absent' ? {Id: 'film'} :
			{Id: 'other', Trickplay: {source: {320: info}}});
	}
	const {rerender} = render(<PlayerMediaSurface {...propsFor('source', 1367)} />);
	await screen.findByAltText('Playback');
	rerender(<PlayerMediaSurface {...propsFor('source')} />);
	rerender(<PlayerMediaSurface {...propsFor('source', 1400)} />);
	expect(screen.queryByAltText('')).toBeNull();
	expect(getPreviewItem).toHaveBeenCalledTimes(1);
});

it('does not fetch a confirmed empty manifest or reuse a previous account’s preview', async () => {
	getPreviewItem.mockResolvedValueOnce({Id: 'film', Trickplay: {source: {320: info}}});
	const props = propsFor('source', 1367);
	const {rerender} = render(<PlayerMediaSurface {...props} previewScope="first" />);
	const tile = await screen.findByAltText('');
	fireEvent.load(tile);
	rerender(<PlayerMediaSurface {...props} previewScope="second"
		mediaSourceData={{...props.mediaSourceData, __trickplay: {}}} />);
	expect(screen.queryByAltText('')).toBeNull();
	expect(screen.getByAltText('Playback')).toBeTruthy();
	expect(getPreviewItem).toHaveBeenCalledTimes(1);
});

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
