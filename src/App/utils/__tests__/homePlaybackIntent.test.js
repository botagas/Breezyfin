import {consumePlaybackIntent} from '../homePlaybackIntent';

const original = window.PalmServiceBridge;
const request = {requestId: 'a'.repeat(32)};
const ok = {returnValue: true, consumed: true, ...request};

afterEach(() => {
	window.PalmServiceBridge = original;
	jest.useRealTimers();
});

it('claims once for the lifetime of a parsed request and never by request ID alone', async () => {
	const send = jest.fn();
	window.PalmServiceBridge = class {
		call(uri, data) {
			send(uri, data);
			this.onservicecallback(JSON.stringify(ok));
		}
	};
	const pending = consumePlaybackIntent(request);
	expect(consumePlaybackIntent(request)).toBe(pending);
	expect(await pending).toBe(true);
	expect(send).toHaveBeenCalledWith('luna://tld.my.minimalhome.service/consumePlaybackIntent', JSON.stringify(request));
	await consumePlaybackIntent({...request});
	expect(send).toHaveBeenCalledTimes(2);
});

it.each(['bad', '{}', JSON.stringify({...ok, consumed: false}), JSON.stringify({...ok, requestId: 'other'}),
	JSON.stringify({...ok, returnValue: false})])('fails closed on %s', async (reply) => {
	window.PalmServiceBridge = class { call() { this.onservicecallback(reply); } };
	expect(await consumePlaybackIntent({...request})).toBe(false);
});

it('cancels the bridge on timeout and ignores late success', async () => {
	jest.useFakeTimers();
	const cancel = jest.fn();
	let late;
	window.PalmServiceBridge = class {
		call() { this.cancel = cancel; late = () => this.onservicecallback(JSON.stringify(ok)); }
	};
	const pending = consumePlaybackIntent({...request});
	jest.advanceTimersByTime(4000);
	late();
	expect(await pending).toBe(false);
	expect(cancel).toHaveBeenCalledTimes(1);
});
