/* eslint-disable react/prop-types */
import {useState} from 'react';
import {fireEvent, screen, waitFor} from '@testing-library/react';
import {renderWithBreezyfin} from '../../../../testUtils/renderWithBreezyfin';
import PlayerPlaybackDecisionPrompt from '../PlayerPlaybackDecisionPrompt';

jest.mock('@enact/sandstone/Popup', () => function TestPopup(props) {
	const React = require('react');
	const {children, onClose, onHide, open} = props;
	const wasOpenRef = React.useRef(open);
	React.useEffect(() => {
		if (wasOpenRef.current && !open) onHide?.();
		wasOpenRef.current = open;
	}, [onHide, open]);
	// Sandstone still renders its children during the exit animation.
	return (
		<section data-open={open}>
			<button type="button" onClick={onClose}>Popup Back</button>
			{children}
		</section>
	);
});

jest.mock('@enact/sandstone/BodyText', () => function TestBodyText(props) {
	return <div>{props.children}</div>;
});

jest.mock('../../../../components/BreezyButton', () => function TestButton(props) {
	return <button type="button" onClick={props.onClick}>{props.children}</button>;
});

const PromptHarness = ({onBack, onConfirm, onDecline, onHide}) => {
	const [open, setOpen] = useState(true);
	const handleBack = () => {
		onBack();
		setOpen(false);
	};
	return (
		<PlayerPlaybackDecisionPrompt
			open={open}
			prompt={{type: 'no-subtitles', reason: 'renderer-failed'}}
			onBack={handleBack}
			onConfirm={onConfirm}
			onDecline={onDecline}
			onHide={onHide}
		/>
	);
};

describe('PlayerPlaybackDecisionPrompt lifecycle', () => {
	it('keeps the audio decision visible during close instead of flashing a burn-in prompt', () => {
		const {rerender} = renderWithBreezyfin(
			<PlayerPlaybackDecisionPrompt
				open
				prompt={{type: 'unsupported-audio-switch', proposedTrack: {title: 'Japanese FLAC'}}}
			/>
		);
		rerender(<PlayerPlaybackDecisionPrompt open={false} prompt={null} />);
		expect(screen.queryByText('Burn in subtitles?')).toBeNull();
		expect(screen.getByText('Switch audio track?')).toBeTruthy();
		expect(screen.getByText(/Japanese FLAC/)).toBeTruthy();

		rerender(<PlayerPlaybackDecisionPrompt open prompt={{type: 'hdr-dv-burn-in'}} />);
		expect(screen.getByText('Burn in subtitles?')).toBeTruthy();
		expect(screen.queryByText('Switch audio track?')).toBeNull();
	});

	it('routes Popup Back through the exit path without starting a fallback', async () => {
		const onBack = jest.fn();
		const onConfirm = jest.fn();
		const onDecline = jest.fn();
		const onHide = jest.fn();
		renderWithBreezyfin(
			<PromptHarness
				onBack={onBack}
				onConfirm={onConfirm}
				onDecline={onDecline}
				onHide={onHide}
			/>
		);

		fireEvent.click(screen.getByText('Popup Back'));

		expect(onBack).toHaveBeenCalledTimes(1);
		expect(onConfirm).not.toHaveBeenCalled();
		expect(onDecline).not.toHaveBeenCalled();
		await waitFor(() => expect(onHide).toHaveBeenCalledTimes(1));
	});

	it('offers lower-bitrate SDR transcoding for a bitrate-limited DV path', () => {
		const onAlternate = jest.fn();
		renderWithBreezyfin(
			<PlayerPlaybackDecisionPrompt
				open
				prompt={{
					type: 'dolby-vision-original-quality',
					configuredBitrateMbps: 20,
					proposedBitrateMbps: 120
				}}
				onConfirm={jest.fn()}
				onAlternate={onAlternate}
				onDecline={jest.fn()}
			/>
		);

		fireEvent.click(screen.getByText('Transcode in SDR'));

		expect(onAlternate).toHaveBeenCalledTimes(1);
		expect(screen.getByText(/current 20 Mbps limit/)).not.toBeNull();
	});
});
