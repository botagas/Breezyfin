import {getTransitionPreview} from '../transitionPreview';

const info = {Width: 320, Height: 180, TileWidth: 5, TileHeight: 4, Interval: 10000, ThumbnailCount: 45};
const source = {Id: 'version', __trickplay: {version: {320: info}}};

it('matches Jellyfin UUID format variants without collapsing distinct opaque source IDs', () => {
	const Id = 'ABCDEF01-1234-5678-90AB-CDEF01234567';
	expect(getTransitionPreview({Id}, 12, {abcdef011234567890abcdef01234567: {320: info}})?.index).toBe(0);
	expect(getTransitionPreview({Id: 'a-b'}, 12, {ab: {320: info}})).toBeNull();
});

it('crops the requested frame from the correct sprite sheet', () => {
	expect(getTransitionPreview(source, 279.9)).toEqual({
		width: 320, index: 1, style: {left: '-200%', top: '-100%', width: '500%', height: '400%'}
	});
});

it('falls back for initial load, wrong edition, bad metadata or an unavailable frame', () => {
	expect(getTransitionPreview(source, 0)).toBeNull();
	expect(getTransitionPreview({...source, Id: 'other'}, 12)).toBeNull();
	expect(getTransitionPreview(source, 450)).toBeNull();
	expect(getTransitionPreview({Id: 'a', __trickplay: {a: [null, {...info, Interval: 0}]}}, 12)).toBeNull();
});
