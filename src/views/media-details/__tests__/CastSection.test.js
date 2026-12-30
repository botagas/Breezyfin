import {fireEvent, screen} from '@testing-library/react';
import {renderWithBreezyfin} from '../../../testUtils/renderWithBreezyfin';
import CastSection from '../sections/CastSection';

jest.mock('../../../services/jellyfinService', () => ({getImageUrl: jest.fn()}));

const cast = Array.from({length: 12}, (_, id) => ({Id: String(id), Name: `Actor ${id}`}));

it('stages the cast tail until reveal and keeps the first card mounted', async () => {
	const view = renderWithBreezyfin(<CastSection cast={cast} revealed={false} />);
	const first = screen.getByText('Actor 0');
	expect(screen.queryByText('Actor 11')).toBeNull();
	view.rerender(<CastSection cast={cast} revealed />);
	await screen.findByText('Actor 11');
	expect(screen.getByText('Actor 0')).toBe(first);
});

it('makes the full cast available on early focus and on a restored second section', () => {
	const {unmount} = renderWithBreezyfin(<CastSection cast={cast} revealed={false} />);
	fireEvent.focus(screen.getByLabelText('Hide cast'));
	expect(screen.getByText('Actor 11')).toBeTruthy();
	unmount();
	renderWithBreezyfin(<CastSection cast={cast} restore revealed={false} />);
	expect(screen.getByText('Actor 11')).toBeTruthy();
});

it('cancels the pending cast expansion on unmount', () => {
	const frame = jest.spyOn(window, 'requestAnimationFrame').mockReturnValue(123);
	const cancel = jest.spyOn(window, 'cancelAnimationFrame');
	try {
		const view = renderWithBreezyfin(<CastSection cast={cast} revealed />);
		view.unmount();
		expect(cancel).toHaveBeenCalledWith(123);
	} finally {
		frame.mockRestore();
		cancel.mockRestore();
	}
});
