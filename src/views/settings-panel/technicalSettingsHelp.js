export const TECHNICAL_SETTINGS_HELP = {
	nativeHlsStartupTimeoutSeconds: {
		title: 'Native HLS Startup Timeout',
		text: 'Default: 10 seconds. Wait this long before trying HLS.js when eligible native HLS does not start. A longer wait can help distant or slow servers, but delays recovery from a stalled source. Explicit errors still trigger immediate recovery. This does not enable HLS.js for incompatible HDR/DV media or force video transcoding.'
	},
	maxBitrate: {
		title: 'Maximum Bitrate',
		text: 'Default: 100 Mbps. Limit the requested streaming bitrate to suit your network. Lower values can require server video transcoding and reduce quality. Direct Play uses the original media; Direct Stream can copy video while changing the container or audio. Video transcoding re-encodes video and can change HDR/DV output.'
	},
	enableTranscoding: {
		title: 'Enable Transcoding',
		text: 'Default: enabled. Allow the server to convert incompatible media when required. This does not force conversion of compatible media. Disabling conversion can prevent playback when the TV cannot decode the selected streams. HDR/DV quality-downgrade consent remains separate.'
	},
	forceTranscoding: {
		title: 'Force Transcoding (always)',
		text: 'Default: off. Force server transcoding rather than quality-first playback. Use this for troubleshooting incompatible media. Video re-encoding increases server load and can reduce quality or change HDR/DV output. Leave this off for normal playback.'
	},
	enableFmp4HlsContainerPreference: {
		title: 'Enable fMP4-HLS Container Preference',
		text: 'Default: off. Prefer fragmented MP4 for eligible HLS streams. This is a container preference, not a guarantee of Dolby Vision or a request to re-encode video. Leave this off unless testing compatibility with your TV and server.'
	},
	forceFmp4HlsContainerPreference: {
		title: 'Force fMP4-HLS Container Preference',
		text: 'Default: off. Require the fMP4 preference in the eligible negotiation path. This option only takes effect when Enable fMP4-HLS Container Preference is on. Forcing a container can reduce compatibility. Leave this off unless troubleshooting a known container issue.'
	},
	smartSubtitleTranscoding: {
		title: 'Smart Subtitle Handling',
		text: 'Default: enabled. Select a client subtitle renderer and quality-first fallback automatically. Client rendering can preserve the original HDR/DV video. Server burn-in re-encodes video and can reduce quality. Smart mode manages the renderer controls and burn-in formats; turn Smart mode off to use manual burn-in policy.'
	},
	assSubtitleRenderer: {
		title: 'ASS/SSA Subtitle Renderer',
		text: 'Default: Auto. Choose how the client renders styled ASS/SSA subtitles. Auto uses the available renderer policy. Lightweight rendering can cost less TV processing but may not reproduce every authored effect. External renderers can cost more resources. This control is available only with Smart Subtitle Handling enabled.'
	},
	bitmapSubtitleRenderer: {
		title: 'Bitmap Subtitle Renderer',
		text: 'Default: Auto. Choose client rendering for supported bitmap subtitles, such as PGS, without burning subtitles into video. Compatibility depends on the subtitle format and available engine. This control is available only with Smart Subtitle Handling enabled; unsupported formats retain the existing fallback flow.'
	},
	enableSubtitleBurnIn: {
		title: 'Manual Subtitle Burn-in',
		text: 'Default: enabled for manual mode. Allow the server to burn selected subtitle formats into video when Smart Subtitle Handling is off. Smart mode manages this policy instead and disables this control. Burn-in requires video re-encoding and can reduce quality or change HDR/DV output.'
	},
	forceTranscodingWithSubtitles: {
		title: 'Force Subtitle Burn-in on HDR/DV',
		text: 'Default: off. Permit forced subtitle burn-in for HDR/DV playback instead of the quality-first client-rendering path. Burn-in re-encodes video and can lose HDR/DV information. Enable this only when subtitles cannot otherwise be displayed and that quality tradeoff is acceptable.'
	},
	subtitleBurnInTextCodecs: {
		title: 'Subtitle Burn-in Formats',
		text: 'Default: ASS and SSA in manual mode. Select formats that should prefer server burn-in when manual burn-in is enabled. Smart Subtitle Handling manages formats automatically and disables this picker. An empty selection keeps quality-first playback. Burn-in re-encodes video; HDR/DV restrictions still apply.'
	}
};
