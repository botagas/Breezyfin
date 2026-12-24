import {observePlaybackReveal} from '../playbackReveal';

it('bounds a confirmed but motionless presentation without accepting a stale pause', () => {
	jest.useFakeTimers();
	try {
		const video = document.createElement('video');
		video.pause = jest.fn(() => expect(video.muted).toBe(true));
		Object.defineProperty(video, 'paused', {value: false});
		const ready = jest.fn();
		const timeout = jest.fn();
		const gate = observePlaybackReveal(video, ready, timeout, jest.fn());
		gate.confirm();
		video.dispatchEvent(new Event('pause'));
		jest.advanceTimersByTime(29999);
		expect(timeout).not.toHaveBeenCalled();
		jest.advanceTimersByTime(1);
		expect(timeout).toHaveBeenCalledTimes(1);
		expect(video.pause).toHaveBeenCalledTimes(1);
		expect(video.muted).toBe(false);
		expect(ready).not.toHaveBeenCalled();
	} finally {
		jest.useRealTimers();
	}
});
