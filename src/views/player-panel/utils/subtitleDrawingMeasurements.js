const ms = value => Number.isFinite(value) ? Math.round(value) : 'n/a';

export const createDrawingMeasurements = (report, retry) => {
	if (!report) return null;
	const started = performance.now();
	let warmupMs;
	let sentAt;
	let sent = 0;
	let presented = 0;
	let discarded = 0;
	let maxRoundTrip = 0;
	let first;
	let reported = 0;
	const emit = (stage, status, reason, message) => report({
		scope: 'subtitle-worker', stage, status, reason,
		message: `${retry ? 'retry' : 'initial'}: ${message}`
	});
	const summary = () => [
		`requested=${sent}`, `presented=${presented}`, `discarded=${discarded}`,
		`firstDrawMs=${ms(first?.drawMs)}`, `firstTransferMs=${ms(first?.transferMs)}`,
		`firstRoundTripMs=${ms(first?.roundTrip)}`, `maxRoundTripMs=${ms(maxRoundTrip)}`
	].join(' ');
	if (retry) emit('recovery', 'info', 'frame-timeout', 'starting after idle');
	return {
		warmed (duration) {
			warmupMs = duration;
		},
		ready () {
			emit('ready', 'info', '', `preparationMs=${ms(performance.now() - started)} warmupTransferMs=${ms(warmupMs)}`);
		},
		send () {
			sentAt = performance.now();
			sent++;
			return sent === 1;
		},
		reply (timing, invalid) {
			const roundTrip = performance.now() - sentAt;
			if (!first) first = {...timing, roundTrip};
			maxRoundTrip = Math.max(maxRoundTrip, roundTrip);
			if (invalid) discarded++;
		},
		presented () {
			presented++;
		},
		flush () {
			if (reported === sent) return;
			reported = sent;
			emit('frames', 'info', '', summary());
		},
		fail (reason) {
			emit('fallback', 'warning', reason, summary());
		}
	};
};
