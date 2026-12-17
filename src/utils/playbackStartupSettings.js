export const DEFAULT_NATIVE_HLS_STARTUP_TIMEOUT_SECONDS = '10';

export const NATIVE_HLS_STARTUP_TIMEOUT_OPTIONS = [5, 10, 15, 20, 30].map((seconds) => ({
	value: String(seconds),
	label: `${seconds} seconds${seconds === 10 ? ' (Default)' : ''}`
}));

export const normalizeNativeHlsStartupTimeoutSeconds = (value) => {
	if (typeof value !== 'number' && typeof value !== 'string') return DEFAULT_NATIVE_HLS_STARTUP_TIMEOUT_SECONDS;
	const normalized = String(value).trim();
	return NATIVE_HLS_STARTUP_TIMEOUT_OPTIONS.some((option) => option.value === normalized)
		? normalized
		: DEFAULT_NATIVE_HLS_STARTUP_TIMEOUT_SECONDS;
};
