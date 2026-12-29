export function deviceIdentifier(provider = crypto) {
	if (provider.randomUUID) return provider.randomUUID();
	const bytes = provider.getRandomValues(new Uint8Array(16));
	return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
}

export function checkAbort(signal) {
	if (signal.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
}

// Some TV engines have AbortController but no AbortSignal.any or timeout.
// Keep cancellation active through response decoding, not only until headers.
export async function bounded(signals, ms, read, api = AbortSignal) {
	for (const source of signals) checkAbort(source);
	if (api.any && api.timeout) return read(api.any([...signals, api.timeout(ms)]));
	const controller = new AbortController();
	const cancel = () => controller.abort();
	const timer = setTimeout(cancel, ms);
	for (const source of signals) source.addEventListener('abort', cancel, {once: true});
	try {
		return await read(controller.signal);
	} finally {
		clearTimeout(timer);
		for (const source of signals) source.removeEventListener('abort', cancel);
	}
}
