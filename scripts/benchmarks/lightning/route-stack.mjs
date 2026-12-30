export function routeStack() {
	const home = {route: 'home'};
	const steps = [];
	const current = () => steps[steps.length - 1] || home;
	function discard(index) {
		const [step] = steps.splice(index, 1);
		step?.grid?.dispose?.();
	}
	function clear() {
		while (steps.length) discard(-1);
	}
	return {
		current, clear,
		enter(step, mode = 'push') {
			if (mode === 'root') clear();
			if (mode === 'replace') discard(-1);
			if (step.route === 'home') clear();
			else {
				// Alternating cast and title links can otherwise retain unbounded pagers.
				if (steps.length === 6) discard(0);
				steps.push(step);
			}
			return current();
		},
		back() {
			discard(-1);
			return current();
		}
	};
}
