import {fireEvent, render, screen} from '@testing-library/react';
import PlayerControlsOverlay from '../PlayerControlsOverlay';

jest.mock('@enact/sandstone/BodyText', () => ({children}) => <span>{children}</span>);
jest.mock('@enact/sandstone/Slider', () => ({value}) => <span>{value}</span>);
jest.mock('../../../../components/BreezyButton', () => ({icon, onClick, disabled}) => (
	<button disabled={disabled} onClick={onClick}>{icon}</button>
));

const state = {
	item: {Id: 'film'}, currentTime: 1, duration: 100, playing: true,
	audioTracks: [], subtitleTracks: [], volume: 5
};
const controls = (changes, refs, actions = {}) => (
	<PlayerControlsOverlay state={{...state, ...changes}} refs={refs} actions={actions} />
);

it('mounts on demand, hides from navigation and reuses the tree with fresh callbacks', () => {
	const refs = {controlsRef: {current: null}};
	const pause = jest.fn();
	const view = render(controls({show: false}, refs));
	expect(screen.queryByText('pause')).toBeNull();
	view.rerender(controls({show: true}, refs));
	const button = screen.getByText('pause');
	const surface = refs.controlsRef.current;
	view.rerender(controls({show: false, currentTime: 17}, refs));
	expect(surface.hidden).toBe(true);
	expect(surface.hasAttribute('inert')).toBe(true);
	expect(refs.controlsRef.current).toBeNull();
	expect(screen.queryByRole('button')).toBeNull();
	view.rerender(controls({show: true, currentTime: 21}, refs, {handlePause: pause}));
	expect(screen.getByText('pause')).toBe(button);
	expect(screen.getByText('21')).toBeTruthy();
	fireEvent.click(button);
	expect(pause).toHaveBeenCalledTimes(1);
});

it('holds the covered timeline, not transport state, and catches up on dismissal', () => {
	const {rerender} = render(controls({show: true}, {}));
	rerender(controls({show: true, currentTime: 9.5, trackPopupOpen: true, playing: false}, {}));
	expect(screen.getByText('play')).toBeTruthy();
	expect(screen.getByText('0:01')).toBeTruthy();
	expect(screen.getByText('-1:39')).toBeTruthy();
	rerender(controls({show: true, currentTime: 10.5, trackPopupOpen: false}, {}));
	expect(screen.getByText('0:10')).toBeTruthy();
	expect(screen.getByText('-1:29')).toBeTruthy();
});

it('drops retained controls on item replacement, loading and errors', () => {
	const refs = {};
	const view = render(controls({show: true}, refs));
	for (const change of [{item: {Id: 'next'}}, {loading: true}, {error: 'failed'}]) {
		view.rerender(controls({show: false, ...change}, refs));
		expect(screen.queryByText('pause')).toBeNull();
		view.rerender(controls({show: true, actionsLocked: true, loading: true}, refs));
		expect(screen.getByText('pause').disabled).toBe(true);
	}
});
