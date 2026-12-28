import {memo} from 'react';
import {useCommittedCallback} from '../../../hooks/useCommittedCallback';
import SandstoneSlider from '@enact/sandstone/Slider';
import BodyText from '@enact/sandstone/BodyText';
import BreezyButton from '../../../components/BreezyButton';
import {formatPlaybackTime, getPlayerHeaderTitle} from '../utils/playerPanelHelpers';
import css from '../../PlayerPanel.module.less';

const Button = memo(BreezyButton);
const Slider = memo(SandstoneSlider);

const Progress = memo(function Progress ({currentTime, remaining, duration, handleSeek, actionsLocked}) {
	return (
		<div className={css.progressContainer} data-seekable="true">
			<BodyText className={css.time}>
				{formatPlaybackTime(currentTime)}
			</BodyText>
			<Slider
				className={css.progressSlider}
				min={0}
				max={duration}
				step={1}
				value={currentTime}
				onChange={handleSeek}
				disabled={actionsLocked}
				data-seekable="true"
				data-player-progress-slider="true"
			/>
			<BodyText className={css.time}>
				-{formatPlaybackTime(remaining)}
			</BodyText>
		</div>
	);
}, (previous, next) => previous.actionsLocked === next.actionsLocked && previous.handleSeek === next.handleSeek && (
	next.covered || (previous.currentTime === next.currentTime && previous.duration === next.duration && previous.remaining === next.remaining)
));

const ControlContents = ({
	state,
	actions,
	refs
}) => {
	const {
		show,
		item,
		currentTime,
		duration,
		hasPreviousEpisode,
		playing,
		hasNextEpisode,
		audioTracks,
		subtitleTracks,
		muted,
		volume,
		debugOverlayEnabled,
		debugOverlayVisible,
		syncPlayGroup,
		watchPartyAvailable,
		watchPartyRoom,
		actionsLocked = false
	} = state;
	const {
		handleBackButton,
		handlePlayPreviousEpisode,
		handlePlayNextEpisode,
		openAudioPopup,
		openSubtitlePopup,
		toggleMute,
		handleVolumeChange,
		handleToggleDebugOverlay,
		openSyncPlayPopup,
		openWatchPartyPopup
	} = actions;
	const handlePlay = useCommittedCallback(actions.handlePlay);
	const handlePause = useCommittedCallback(actions.handlePause);
	const handleSeek = useCommittedCallback(actions.handleSeek);
	const {playPauseButtonRef} = refs;

	if (!show) return null;

	return (
		<>
			<div className={css.topBar} data-player-top-controls="true">
				<Button
					onClick={handleBackButton}
					size="large"
					icon="arrowlargeleft"
					className={css.playerBackButton}
				/>
				{debugOverlayEnabled && (
					<Button
						onClick={handleToggleDebugOverlay}
						size="small"
						className={css.playerDebugToggleButton}
						disabled={actionsLocked}
					>
						{debugOverlayVisible ? 'Hide Debug' : 'Show Debug'}
					</Button>
				)}
				<BodyText className={css.title}>{getPlayerHeaderTitle(item)}</BodyText>
			</div>

			<div className={css.bottomBar} data-player-bottom-controls="true" data-player-actions-locked={actionsLocked ? 'true' : undefined}>
				<Progress
					covered={state.trackPopupOpen}
					currentTime={Math.floor(currentTime)}
					duration={Math.floor(duration) || 1}
					remaining={Math.floor(Math.max(0, duration - currentTime))}
					handleSeek={handleSeek}
					actionsLocked={actionsLocked}
				/>

				<div className={css.controlButtons}>
					{item?.Type === 'Episode' && (
						<Button
							onClick={handlePlayPreviousEpisode}
							size="large"
							icon="jumpbackward"
							disabled={actionsLocked || !hasPreviousEpisode}
							className={css.playerControlButton}
						/>
					)}

					{playing ? (
						<Button
							spotlightId="player-primary-playback-action"
							onClick={handlePause}
							disabled={actionsLocked}
							size="large"
							icon="pause"
							componentRef={playPauseButtonRef}
							className={css.playerControlButton}
						/>
					) : (
						<Button
							spotlightId="player-primary-playback-action"
							onClick={handlePlay}
							disabled={actionsLocked}
							size="large"
							icon="play"
							componentRef={playPauseButtonRef}
							className={css.playerControlButton}
						/>
					)}

					{item?.Type === 'Episode' && (
						<Button
							onClick={handlePlayNextEpisode}
							size="large"
							icon="jumpforward"
							disabled={actionsLocked || !hasNextEpisode}
							className={css.playerControlButton}
						/>
					)}

					<div className={css.trackButtons}>
						{watchPartyAvailable ? (
							<Button
								size="small"
								onClick={openWatchPartyPopup}
								disabled={actionsLocked}
								className={css.playerControlButton}
							>
								{watchPartyRoom ? 'Watch Party' : 'Parties'}
							</Button>
						) : null}
						{syncPlayGroup ? (
							<Button
								size="small"
								icon="dlna"
								aria-label="SyncPlay"
								onClick={openSyncPlayPopup}
								disabled={actionsLocked}
								className={css.playerControlButton}
							/>
						) : null}
						{audioTracks.length > 1 && (
							<Button
								size="small"
								icon="speaker"
								onClick={openAudioPopup}
								disabled={actionsLocked}
								className={css.playerControlButton}
							/>
						)}
						{subtitleTracks.length > 0 && (
							<Button
								size="small"
								icon="subtitle"
								onClick={openSubtitlePopup}
								disabled={actionsLocked}
								className={css.playerControlButton}
							/>
						)}
					</div>

					<div className={css.volumeControl}>
						<Button
							size="small"
							icon={muted || volume === 0 ? 'soundmute' : 'sound'}
							onClick={toggleMute}
							disabled={actionsLocked}
							className={css.playerControlButton}
						/>
						<Slider
							className={css.volumeSlider}
							min={0}
							max={100}
							value={muted ? 0 : volume}
							onChange={handleVolumeChange}
							disabled={actionsLocked}
						/>
					</div>
				</div>
			</div>
		</>
	);
};

// Keep the last visible tree while hidden. The next reveal always receives fresh props.
const RetainedControls = memo(ControlContents, (previous, next) => !next.state.show);

const PlayerControlsOverlay = (props) => {
	const {state: {show, loading, error, actionsLocked, item}, refs} = props;
	if ((loading && !actionsLocked) || error) return null;
	return (
		<div
			className={css.controls}
			ref={show ? refs.controlsRef : null}
			hidden={!show}
			inert={show ? undefined : ''}
			data-spotlight-container-disabled={!show}
		>
			<RetainedControls key={item?.Id} {...props} />
		</div>
	);
};

export default PlayerControlsOverlay;
