export function probeCaptions(view, run, changed) {
	let controller, url;
	function clear() {
		controller?.abort();
		controller = undefined;
		run.video.replaceChildren();
		if (url) URL.revokeObjectURL(url);
		url = undefined;
		view.caption = '';
		view.captionVisible = 0;
		run.track = 0;
	}
	async function select(subtitle) {
		clear();
		changed();
		if (!Number.isInteger(subtitle?.Index) || subtitle.Index < 0) return;
		controller = new AbortController();
		const signal = controller.signal;
		function failed() {
			if (signal.aborted) return;
			clear();
			run.track = -1;
			changed();
		}
		try {
			const prefix = '/Videos/' + encodeURIComponent(run.itemId) + '/' + encodeURIComponent(run.info.id);
			const blob = await run.session.blob(prefix + '/Subtitles/' + subtitle.Index + '/Stream.vtt', signal);
			if (signal.aborted) return;
			if (blob.size > 2000000) return failed();
			const element = document.createElement('track');
			element.kind = 'subtitles';
			url = URL.createObjectURL(new Blob([blob], {type: 'text/vtt'}));
			element.src = url;
			element.addEventListener('load', () => {
				if (signal.aborted) return;
				run.track = element.track.cues?.length || 0;
				changed();
			}, {signal});
			element.addEventListener('error', failed, {signal});
			run.video.appendChild(element);
			element.track.mode = 'hidden';
			element.track.addEventListener('cuechange', () => {
				if (signal.aborted) return;
				const cues = Array.from(element.track.activeCues || []);
				view.caption = cues.map(cue => cue.getCueAsHTML().textContent).join(' ').slice(0, 180);
				view.captionVisible = view.caption ? 1 : 0;
				if (view.caption) run.cues++;
				changed();
			}, {signal});
		} catch {
			failed();
		}
	}
	return {select, clear};
}
