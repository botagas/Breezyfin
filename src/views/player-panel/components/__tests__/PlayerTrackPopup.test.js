import {render, screen} from '@testing-library/react';

import PlayerTrackPopup from '../PlayerTrackPopup';
import {usePerformanceMode} from '../../../../hooks/usePerformanceMode';
import {PERFORMANCE_MODES} from '../../../../utils/performanceMode';

jest.mock('../../../../hooks/usePerformanceMode', () => ({usePerformanceMode: jest.fn(() => 'normal')}));
jest.mock('@enact/ui/resolution', () => ({scale: (n) => n}));
jest.mock('@enact/sandstone/VirtualList', () => ({
	VirtualList: ({itemRenderer: Row, dataSize, childProps}) => (
		<div><Row {...childProps} index={0} /><Row {...childProps} index={dataSize - 1} /></div>
	)
}));
jest.mock('@enact/sandstone/Popup', () => ({children, open, noAnimation}) => (
	open ? <div role="dialog" data-instant={noAnimation}>{children}</div> : null
));
jest.mock('@enact/sandstone/BodyText', () => ({children, ...props}) => (
	<div {...props}>{children}</div>
));
jest.mock('../../../../components/BreezyButton', () => (
	require('../../../../testUtils/mocks/SelectedControl').default
));
jest.mock('@enact/sandstone/Icon', () => ({children, ...props}) => (
	<span {...props}>{children}</span>
));
jest.mock('../../../../components/AppScroller', () => ({children, ...props}) => (
	<div {...props}>{children}</div>
));
jest.mock('../../../../hooks/usePopupInitialFocus', () => ({
	usePopupInitialFocus: jest.fn()
}));

describe('PlayerTrackPopup', () => {
	it.each([
		[PERFORMANCE_MODES.NORMAL, 'false'],
		[PERFORMANCE_MODES.PERFORMANCE, 'true'],
		[PERFORMANCE_MODES.PERFORMANCE_PLUS, 'true']
	])('uses the %s transition policy', (mode, expected) => {
		usePerformanceMode.mockReturnValueOnce(mode);
		render(<PlayerTrackPopup open tracks={[]} />);
		expect(screen.getByRole('dialog').dataset.instant).toBe(expected);
	});

	it('reuses one shell but replaces rows and their actions when switching kind', () => {
		const audio = jest.fn();
		const subtitle = jest.fn();
		const props = {open: true, tracks: [{Index: 1}], getTrackLabel: () => 'English'};
		const {rerender} = render(<PlayerTrackPopup {...props} currentTrack={1} onTrackClick={audio} />);
		const dialog = screen.getByRole('dialog');
		const oldRow = screen.getByText('English');
		rerender(<PlayerTrackPopup {...props} includeOffOption currentTrack={-1} onTrackClick={subtitle} />);
		expect(screen.getByRole('dialog')).toBe(dialog);
		expect(oldRow.isConnected).toBe(false);
		expect(screen.getByText('Off').closest('button').dataset.selected).toBe('true');
		screen.getByText('English').click();
		expect(subtitle).toHaveBeenCalledTimes(1);
		expect(audio).not.toHaveBeenCalled();
	});

	it('marks the active track independently from focus', () => {
		render(
			<PlayerTrackPopup
				open
				onClose={jest.fn()}
				title="Audio"
				tracks={[
					{Index: 1, DisplayTitle: 'English'},
					{Index: 2, DisplayTitle: 'Japanese'}
				]}
				currentTrack={2}
				onTrackClick={jest.fn()}
				getTrackLabel={(track) => track.DisplayTitle}
			/>
		);

		expect(screen.getByText('Selected')).toBeTruthy();
		const selectedButton = screen.getByText('Japanese').closest('button');
		expect(selectedButton?.getAttribute('aria-current')).toBe('true');
		expect(selectedButton?.getAttribute('data-selected')).toBe('true');
		expect(selectedButton?.className).toContain('selectedControl');
		expect(screen.queryByText('English')?.closest('button')?.getAttribute('aria-current')).toBeNull();
	});
});

it('does not process closed lists or repeat labels on unrelated updates', () => {
	const props = {tracks: [{Index: 5}], getTrackLabel: jest.fn(() => 'Japanese')};
	const view = render(<PlayerTrackPopup {...props} open={false} />);
	expect(props.getTrackLabel).not.toHaveBeenCalled();
	view.rerender(<PlayerTrackPopup {...props} open />);
	view.rerender(<PlayerTrackPopup {...props} open />);
	expect(props.getTrackLabel).toHaveBeenCalledTimes(1);
});

it.each([false, true])('virtualizes at 20 options including Off when enabled (%s)', includeOffOption => {
	const tracks = Array.from({length: 20 - Number(includeOffOption)}, (_, i) => ({Index: 2 * i + 1}));
	const select = jest.fn();
	const props = {
		open: true, includeOffOption, currentTrack: tracks.at(-1).Index,
		getTrackLabel: track => 'Track ' + track.Index,
		onTrackClick: event => select(event.currentTarget.dataset.trackIndex)
	};
	const view = render(<PlayerTrackPopup {...props} tracks={tracks.slice(0, -1)} />);
	expect(screen.getAllByRole('button')).toHaveLength(19);
	view.rerender(<PlayerTrackPopup {...props} tracks={tracks} />);
	const options = screen.getAllByRole('button');
	expect(options).toHaveLength(2);
	expect(options[1].getAttribute('aria-current')).toBe('true');
	options[0].click();
	options[1].click();
	expect(select.mock.calls).toEqual([[includeOffOption ? '-1' : '1'], [String(props.currentTrack)]]);
});

it('maps virtual rows to Off and source indices, not viewport positions', () => {
	const select = jest.fn();
	const tracks = Array.from({length: 71}, (_, i) => ({Index: 20 + i}));
	const getTrackLabel = jest.fn(track => 'Audio ' + track.Index);
	render(<PlayerTrackPopup open tracks={tracks} currentTrack={90} includeOffOption
		getTrackLabel={getTrackLabel} onTrackClick={event => select(event.currentTarget.dataset.trackIndex)} />);
	expect(getTrackLabel).toHaveBeenCalledTimes(1);
	screen.getByText('Off').click();
	const selected = screen.getByText('Audio 90').closest('button');
	expect(selected.getAttribute('aria-current')).toBe('true');
	selected.click();
	expect(select.mock.calls).toEqual([['-1'], ['90']]);
});
