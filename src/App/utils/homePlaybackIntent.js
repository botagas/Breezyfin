import {verifyHomeSignature} from '../../services/homeSwitchPolicy';

const claims = new WeakMap();

const helperCall = (method, request, accept) => new Promise((resolve) => {
	let bridge, timer;
	let finished = false;
	const finish = (accepted) => {
		if (finished) return;
		finished = true;
		clearTimeout(timer);
		try { bridge?.cancel?.(); } catch { /* The bridge may already be closed. */ }
		resolve(accepted);
	};
	timer = setTimeout(() => finish(false), 4000);
	try {
		bridge = new window.PalmServiceBridge();
		bridge.onservicecallback = (text) => {
			try {
				const reply = JSON.parse(text);
				finish(reply.returnValue === true && accept(reply));
			} catch { finish(false); }
		};
		bridge.call('luna://tld.my.minimalhome.service/' + method, JSON.stringify(request));
	} catch { finish(false); }
});

export const checkHomeHelper = () => helperCall('status', {}, (reply) =>
	reply.running === true && reply.caller === 'breezyfin');

export const getHomePairingKey = async () => {
	let key;
	const ok = await helperCall('homePairingKey', {}, (reply) => {
		key = reply.publicKey;
		return true;
	});
	return ok ? key : null;
};

const claim = async (request) => {
	let proof;
	const ok = await helperCall('consumePlaybackIntent', request, (reply) => {
		proof = reply.proof;
		return reply.consumed === true && reply.requestId === request.requestId;
	});
	if (ok && proof) await verifyHomeSignature(request, proof);
	return ok;
};

// One helper call per parsed request, including effect retries and login continuation.
export const consumePlaybackIntent = (request) => {
	if (!claims.has(request)) claims.set(request, claim(request));
	return claims.get(request);
};
