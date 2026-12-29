import {act, fireEvent, screen} from '@testing-library/react';
import {renderWithBreezyfin} from '../../testUtils/renderWithBreezyfin';
import {getMediaPanelBackdropUrls} from '../../utils/mediaItemUtils';
import {getMediaBackdropProfile} from '../../utils/performanceMode';
import {getRuntimePlatformCapabilities} from '../../utils/platformCapabilities';
import {useLibraryPagination} from '../library-panel/hooks/useLibraryPagination';
import LibraryPanel from '../LibraryPanel';

jest.mock('../../components/Toolbar', () => () => null);
jest.mock('../../components/MediaFilterControls', () => function TestFilter({filterPopupOpen, onTrigger, onClose}) {
	return <button onClick={filterPopupOpen ? onClose : onTrigger}>Toggle filters</button>;
});
jest.mock('../library-panel/hooks/useLibraryPagination', () => ({useLibraryPagination: jest.fn()}));
jest.mock('../../utils/platformCapabilities', () => ({getRuntimePlatformCapabilities: jest.fn()}));
jest.mock('../../utils/mediaItemUtils', () => ({
	getMediaPanelBackdropUrls: jest.fn(),
	uniqueImageCandidates: urls => urls.filter(Boolean),
	getPosterCardImageUrls: item => ['/' + item.Id + '?format=Webp', '/' + item.Id + '-alternate'],
	mergeMediaItemImageCandidates: (item, urls) => urls,
	getSeriesUnplayedCount: () => null,
	hasStartedWatching: () => false
}));
jest.mock('@enact/sandstone/VirtualList', () => ({
	VirtualGridList: function TestGrid(props) {
		return (
			<div data-testid="grid" data-overhang={props.overhang}>
				{props.itemRenderer({...props.childProps, index: 0})}
			</div>
		);
	}
}));

const tv = {webos: true, version: 25, chrome: 120};
const originalMemory = Object.getOwnPropertyDescriptor(navigator, 'deviceMemory');
const setMemory = value => Object.defineProperty(navigator, 'deviceMemory', {configurable: true, value});
const library = {Id: 'movies', Name: 'Movies', CollectionType: 'movies'};
const panel = () => <LibraryPanel isActive library={library} />;
const grid = () => screen.getByTestId('grid');
const page = id => useLibraryPagination.mockReturnValue({items: [{Id: id, Name: id, Type: 'Movie'}]});
const setMode = settings => act(() => {
	window.dispatchEvent(new CustomEvent('breezyfin-settings-changed', {detail: settings}));
});

beforeEach(() => {
	getRuntimePlatformCapabilities.mockReturnValue(tv);
	setMemory(2);
	getMediaPanelBackdropUrls.mockReturnValue([]);
	page('First');
});

afterEach(() => {
	jest.restoreAllMocks();
	if (originalMemory) Object.defineProperty(navigator, 'deviceMemory', originalMemory);
	else delete navigator.deviceMemory;
});

it.each([
	[tv, 2, true],
	[{webos: true, version: 26, chrome: 132}, 4, true],
	[tv, 1, false],
	[tv, undefined, false],
	[tv, Infinity, false],
	[tv, '4', false],
	[{...tv, webos: false}, 4, false],
	[{...tv, version: null}, 4, false],
	[{...tv, chrome: null}, 4, false],
	[{webos: true, version: 22, chrome: 87}, 2, false],
	[{webos: true, version: 6, chrome: 79}, 2, false]
])('uses the measured window and image policy for %j with memory %p', (runtime, memory, balanced) => {
	getRuntimePlatformCapabilities.mockReturnValue(runtime);
	setMemory(memory);
	jest.spyOn(document, 'hasFocus').mockReturnValue(true);
	renderWithBreezyfin(panel());
	const layered = () => Boolean(grid().closest('[data-bf-library-image-layers="on"]'));
	const expectProfile = mode => expect(getMediaPanelBackdropUrls).toHaveBeenLastCalledWith(
		expect.objectContaining({Id: 'First'}), getMediaBackdropProfile(mode)
	);
	setMode({disableAnimations: true});
	expectProfile('performance');
	expect(grid().dataset.overhang).toBe(balanced ? '2' : '1');
	expect(layered()).toBe(balanced);
	setMode({disableAllAnimations: true});
	expectProfile('performance-plus');
	expect(grid().dataset.overhang).toBe(balanced ? '2' : '1');
	setMode({disableAnimations: false});
	expectProfile('normal');
	expect(grid().dataset.overhang).toBe('2');
	expect(layered()).toBe(balanced);
});

it('limits the image layer hint to the active results without replacing card slots', () => {
	jest.spyOn(document, 'hasFocus').mockReturnValue(true);
	const {rerender} = renderWithBreezyfin(panel());
	const layer = () => grid().closest('[data-bf-library-image-layers="on"]');
	const image = screen.getByAltText('First');
	expect(layer()?.contains(image)).toBe(true);
	expect(layer().parentElement.closest('[data-bf-library-image-layers]')).toBeNull();
	fireEvent.click(screen.getByText('Toggle filters'));
	fireEvent.focus(window);
	expect(layer()).toBeNull();
	fireEvent.click(screen.getByText('Toggle filters'));
	expect(layer()?.contains(image)).toBe(true);
	rerender(<LibraryPanel isActive={false} library={library} />);
	expect(layer()).toBeNull();
	rerender(panel());
	expect(layer()?.contains(image)).toBe(true);
	page('Second');
	rerender(panel());
	expect(screen.getByAltText('Second')).toBe(image);
	expect(layer()?.contains(image)).toBe(true);
	useLibraryPagination.mockReturnValue({items: [], loading: true});
	rerender(panel());
	expect(layer()).toBeNull();
});

it('releases image hints when the TV takes focus without hiding the document', () => {
	const focused = jest.spyOn(document, 'hasFocus').mockReturnValue(false);
	const hidden = jest.spyOn(document, 'hidden', 'get').mockReturnValue(false);
	const {unmount} = renderWithBreezyfin(panel());
	const image = screen.getByAltText('First');
	const layer = () => image.closest('[data-bf-library-image-layers="on"]');
	expect(layer()).toBeNull();
	focused.mockReturnValue(true);
	fireEvent.focus(window);
	expect(layer()).toBeTruthy();
	focused.mockReturnValue(false);
	fireEvent.blur(window);
	expect(layer()).toBeNull();
	hidden.mockReturnValue(true);
	focused.mockReturnValue(true);
	fireEvent.focus(window);
	expect(layer()).toBeNull();
	hidden.mockReturnValue(false);
	fireEvent(document, new Event('visibilitychange'));
	expect(layer()).toBeTruthy();
	unmount();
	focused.mockClear();
	fireEvent.focus(window);
	fireEvent(document, new Event('visibilitychange'));
	expect(focused).not.toHaveBeenCalled();
});

it('keeps the loading hint and retry chain on a recycled instant poster', () => {
	const {rerender} = renderWithBreezyfin(panel());
	const image = screen.getByAltText('First');
	const hint = image.nextElementSibling;
	const pending = [image.className, hint.className];
	expect(image.closest('[data-bf-library-surface="static"]')).toBeTruthy();
	fireEvent.load(image);
	const loaded = [image.className, hint.className];
	expect(loaded[0]).not.toBe(pending[0]);
	expect(loaded[1]).not.toBe(pending[1]);
	page('Second');
	rerender(panel());
	expect(screen.getByAltText('Second')).toBe(image);
	expect([image.className, hint.className]).toEqual(pending);
	fireEvent.error(image);
	expect(image.src).not.toContain('format=');
	fireEvent.error(image);
	expect(image.src).toContain('/Second-alternate');
	expect([image.className, hint.className]).toEqual(pending);
	fireEvent.load(image);
	expect([image.className, hint.className]).toEqual(loaded);
});

it('keeps a static Library surface independent of scroll and page changes', () => {
	const {rerender} = renderWithBreezyfin(panel());
	const surface = grid().closest('[data-bf-library-surface="static"]');
	expect(surface).toBeTruthy();
	fireEvent.scroll(grid());
	expect(grid().closest('[data-bf-browse-motion]')).toBeNull();
	page('Second');
	rerender(panel());
	expect(grid().closest('[data-bf-library-surface]')).toBe(surface);
});

it('keeps the original Library surfaces on legacy webOS', () => {
	getRuntimePlatformCapabilities.mockReturnValue({webos: true, version: 6, chrome: 79});
	renderWithBreezyfin(panel());
	expect(grid().closest('[data-bf-library-surface], [data-bf-browse-motion]')).toBeNull();
	fireEvent.scroll(grid());
	expect(grid().closest('[data-bf-library-surface], [data-bf-browse-motion]')).toBeNull();
});
