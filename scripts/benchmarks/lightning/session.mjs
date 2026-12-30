import {bounded, checkAbort, deviceIdentifier} from './request-compat.mjs';
import {buildTokenAuthHeaders, AUTH_QUERY_PARAM} from '../../../src/utils/auth.js';

export function normalizeServer(address) {
	const url = new URL(address);
	if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
		throw Error('Enter a Jellyfin server address without credentials.');
	}
	return url.href.replace(/\/+$/, '');
}

const pause = (delay, signal) => new Promise((resolve, reject) => {
	checkAbort(signal);
	const timer = setTimeout(() => {
		signal.removeEventListener('abort', cancel);
		resolve();
	}, delay);
	function cancel() {
		clearTimeout(timer);
		reject(signal.reason);
	}
	signal.addEventListener('abort', cancel, {once: true});
});

// A lab session has a distinct device ID and never enters the app's account store.
export function createSession(address, {request = fetch, wait = pause, deviceId = deviceIdentifier()} = {}) {
	const server = normalizeServer(address);
	const lifetime = new AbortController();
	const client = {Authorization: `MediaBrowser Client="Breezyfin Lightning Lab", Device="webOS Lab", DeviceId="${deviceId}", Version="0.0.2"`};
	let token, userId, started = false;

	function endpoint(path) {
		if (!path.startsWith('/') || path.startsWith('//')) throw Error('Invalid API path');
		const url = new URL(server + path);
		if (!url.href.startsWith(server + '/')) throw Error('Invalid API origin');
		return url;
	}
	async function send(path, {method = 'GET', body, signal, binary = false, connect = false} = {}) {
		checkAbort(lifetime.signal);
		if (!connect && !token) throw Error('Session required');
		const signals = signal ? [lifetime.signal, signal] : [lifetime.signal];
		return bounded(signals, 12000, async combined => {
			const response = await request(endpoint(path), {
				method, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
				signal: combined,
				headers: {...(connect ? client : buildTokenAuthHeaders(token)), ...(body ? {'Content-Type': 'application/json'} : {})},
				...(body ? {body: JSON.stringify(body)} : {})
			});
			if (!response.ok) throw Object.assign(Error('Jellyfin request failed'), {status: response.status});
			return binary ? response.blob() : response.json();
		});
	}
	async function logout(accessToken) {
		if (!accessToken) return;
		await bounded([], 5000, signal => request(endpoint('/Sessions/Logout'), {
			method: 'POST', credentials: 'omit', redirect: 'error', keepalive: true,
			signal, headers: buildTokenAuthHeaders(accessToken)
		})).catch(() => {});
	}
	async function authenticate(showCode) {
		if (started) throw Error('Create a fresh session to retry');
		started = true;
		const {Secret, Code} = await send('/QuickConnect/Initiate', {connect: true, method: 'POST'});
		checkAbort(lifetime.signal);
		if (!Secret || !Code) throw Error('Quick Connect is unavailable');
		showCode(String(Code));
		const deadline = Date.now() + 180000;
		while (Date.now() < deadline) {
			await wait(2000, lifetime.signal);
			const result = await send('/QuickConnect/Connect?' + new URLSearchParams({Secret}), {connect: true});
			if (!result.Authenticated) continue;
			const auth = await send('/Users/AuthenticateWithQuickConnect', {connect: true, method: 'POST', body: {Secret}});
			if (lifetime.signal.aborted || auth.User?.Name !== 'TestUser' || !auth.User?.Id || !auth.AccessToken) {
				await logout(auth.AccessToken);
				checkAbort(lifetime.signal);
				throw Error('Only TestUser can use the lab');
			}
			token = auth.AccessToken;
			userId = auth.User.Id;
			return;
		}
		throw Error('Quick Connect expired');
	}
	return {
		authenticate, get userId() { return userId; }, serverUrl: server,
		json: (path, signal) => send(path, {signal}),
		blob: (path, signal) => send(path, {signal, binary: true}),
		// Native media elements cannot send a custom Authorization header.
		mediaUrl(path) {
			if (!token || !path.startsWith('/Videos/')) throw Error('Invalid media request');
			const url = endpoint(path);
			url.searchParams.set(AUTH_QUERY_PARAM, token);
			return url.href;
		},
		close() {
			lifetime.abort();
			const old = token;
			token = userId = undefined;
			return logout(old);
		}
	};
}
