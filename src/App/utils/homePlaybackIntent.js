const claims = new WeakMap();

const claim = (request) => new Promise((resolve) => {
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
				finish(reply.returnValue === true && reply.consumed === true && reply.requestId === request.requestId);
			} catch { finish(false); }
		};
		bridge.call('luna://tld.my.minimalhome.service/consumePlaybackIntent', JSON.stringify(request));
	} catch { finish(false); }
});

// One helper call per parsed request, including effect retries and login continuation.
export const consumePlaybackIntent = (request) => {
	if (!claims.has(request)) claims.set(request, claim(request));
	return claims.get(request);
};
