import {useRef, useState} from 'react';
import Popup from '../../../components/BreezyPopup';
import BodyText from '@enact/sandstone/BodyText';
import Button from '../../../components/BreezyButton';
import {usePopupInitialFocus} from '../../../hooks/usePopupInitialFocus';
import {popupShellCss} from '../../../styles/popupStyles';
import popupStyles from '../../../styles/popupStyles.module.less';
import css from '../../PlayerPanel.module.less';

const formatTrack = (track) => {
	if (!track) return 'the supported audio track';
	return [
		track.displayTitle || track.title || track.language,
		track.codec ? String(track.codec).toUpperCase() : '',
		track.channels ? `${track.channels}ch` : ''
	].filter(Boolean).join(' · ');
};

const PlayerPlaybackDecisionPrompt = ({
	open = false,
	prompt: activePrompt = null,
	onConfirm,
	onAlternate,
	onDecline,
	onBack,
	onHide
}) => {
	const contentRef = useRef(null);
	usePopupInitialFocus(open, contentRef);

	// Sandstone animates the popup out after the decision has been cleared.
	const [lastPrompt, setLastPrompt] = useState(activePrompt);
	if (activePrompt && activePrompt !== lastPrompt) setLastPrompt(activePrompt);
	const prompt = activePrompt || lastPrompt;
	const type = prompt?.type;
	const reason = prompt?.reason || '';
	const copy = {
		'bitmap-burn-in-fragility': {
			title: 'Try image subtitle burn-in?',
			message: 'Image-based subtitles such as PGS/PGSSUB are fragile to burn in and may fail on servers using hardware transcoding such as NVENC/CUDA. Try server burn-in anyway?',
			confirm: 'Yes, try burn-in',
			decline: 'Back to details'
		},
		'no-subtitles': {
			title: 'Play without subtitles?',
			message: 'The selected subtitles could not be delivered with the current renderer or server configuration. Continue without subtitles, or go back?',
			confirm: 'Continue without subtitles',
			decline: 'Back to details'
		},
		'hdr-dv-burn-in': {
			title: 'Burn in subtitles?',
			message: 'These subtitles cannot currently be rendered on the TV. Burning them in may lose HDR/Dolby Vision quality and increases server load.',
			confirm: 'Yes, burn in subtitles',
			decline: 'No, play without subtitles'
		},
		'unsupported-audio-switch': {
			title: 'Switch audio track?',
			message: `The selected ${formatTrack(prompt?.selectedTrack)} track is not supported by this TV. Use ${formatTrack(prompt?.proposedTrack)} instead?`,
			confirm: 'Use supported track',
			alternate: prompt?.canTranscodeAudio ? 'Transcode selected audio' : null,
			decline: 'Back to details'
		},
		'dolby-vision-original-quality': {
			title: 'Try original quality?',
			message: `Jellyfin wants to re-encode Dolby Vision because it exceeds the current ${prompt?.configuredBitrateMbps || 'configured'} Mbps limit. Try Direct Play or video-copy remux at the detected client maximum of ${prompt?.proposedBitrateMbps || 120} Mbps, or transcode to SDR at the current limit?`,
			confirm: 'Try original quality',
			alternate: 'Transcode in SDR',
			decline: 'Back to details'
		},
		'dynamic-range-fallback': {
			title: prompt?.proposedRange === 'sdr' ? 'Continue in SDR?' : 'Continue in HDR?',
			message: prompt?.proposedRange === 'sdr'
				? 'HDR playback is not available for this stream. Continue in SDR with reduced dynamic range?'
				: 'Jellyfin selected an unsafe Dolby Vision video transcode. Continue in HDR instead? Video quality or dynamic range may change.',
			confirm: prompt?.proposedRange === 'sdr' ? 'Continue in SDR' : 'Continue in HDR',
			decline: 'Back to details'
		}
	}[type] || {
		title: 'Playback decision required',
		message: 'Choose how to continue playback.',
		confirm: 'Continue',
		decline: 'Back to details'
	};

	return (
		<Popup open={open} onClose={onBack || onDecline} onHide={onHide} css={popupShellCss}>
			<div
				ref={contentRef}
				data-popup-focus-scope="true"
				className={`${popupStyles.popupSurface} ${css.subtitleBurnInPrompt}`}
			>
				<BodyText className={css.subtitleBurnInPromptTitle}>{copy.title}</BodyText>
				<BodyText className={css.subtitleBurnInPromptMessage}>
					{copy.message}
				</BodyText>
				{reason ? (
					<BodyText className={css.subtitleBurnInPromptReason}>
						Reason: {reason}
					</BodyText>
				) : null}
				<div className={css.subtitleBurnInPromptActions}>
					<Button className={css.subtitleBurnInPromptButton} onClick={onConfirm}>
						{copy.confirm}
					</Button>
					{copy.alternate ? (
						<Button className={css.subtitleBurnInPromptButton} onClick={onAlternate}>
							{copy.alternate}
						</Button>
					) : null}
					<Button className={css.subtitleBurnInPromptButton} onClick={onDecline}>
						{copy.decline}
					</Button>
				</div>
			</div>
		</Popup>
	);
};

export default PlayerPlaybackDecisionPrompt;
