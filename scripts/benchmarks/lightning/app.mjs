import {tabX, tabs} from './navigation.mjs';
import {browser} from './browser.mjs';
import {samples} from './samples.mjs';
import {pitch, snapshot} from './model.mjs';
import {createSession} from './session.mjs';
import {queries} from './queries.mjs';
import {inspectMovie, videoProbe} from './probe.mjs';

export function mount(view, textures, {renderer, setMargin}) {
	const form = document.getElementById('server'), address = document.getElementById('address');
	const browse = browser(view, textures);
	const probe = videoProbe(view, message => browse.message(message || ''));
	let session, code, phase, controller, preload = false;
	function setPreload(enabled) {
		if (typeof enabled !== 'boolean' || probe.active || !setMargin) return false;
		if (enabled !== preload) setMargin(enabled ? [pitch, 0, pitch, 0] : 0);
		preload = enabled;
		return true;
	}
	function disconnect() {
		const previous = session;
		session = undefined;
		controller?.abort();
		probe.stop();
		setPreload(false);
		code = '';
		phase = 'offline';
		form.hidden = true;
		address.value = '';
		browse.offline(samples(), 'Sample');
		return previous?.close();
	}
	async function connect(server) {
		disconnect();
		let current;
		try {
			current = createSession(server);
			session = current;
			controller = new AbortController();
			phase = 'connecting';
			browse.message('Requesting Quick Connect code');
			await current.authenticate(value => {
				if (session !== current) return;
				phase = 'authorize';
				code = value;
				browse.message('Jellyfin Quick Connect: ' + value + '     TestUser only     Back: cancel');
			});
			if (session !== current) return;
			code = '';
			phase = 'connected';
			await browse.live(current, queries(current));
		} catch (error) {
			if (current !== session) return;
			disconnect();
			phase = 'failed';
			browse.message('Connection failed. Select Connect to retry' + (error.status ? ' (' + error.status + ')' : ''));
		}
	}
	function activate(index) {
		if (index !== 3) return browse.open(index);
		if (session) return disconnect();
		form.hidden = false;
		address.focus();
	}
	form.onsubmit = event => {
		event.preventDefault();
		void connect(address.value.trim());
	};
	document.getElementById('cancel').onclick = () => { form.hidden = true; };
	function navigate(button) {
		const back = button === 27 || button === 461;
		if (!form.hidden) {
			if (back) form.hidden = true;
			return back;
		}
		if (probe.active) { probe.key(button); return true; }
		if (phase === 'connecting' || phase === 'authorize') {
			if (back) disconnect();
			return true;
		}
		if (button === 13 && browse.state().details && session) {
			void probe.start(session, browse.selected(), true);
			return true;
		}
		return browse.key(button, activate);
	}
	window.addEventListener('keydown', event => {
		if (![37, 38, 39, 40, 13, 27, 461].includes(event.keyCode)) return;
		if (navigate(event.keyCode)) {
			event.preventDefault();
			event.stopImmediatePropagation();
		}
	}, true);
	const point = event => {
		if (!form.hidden || probe.active || phase === 'connecting' || phase === 'authorize') return;
		const x = event.clientX * 1920 / window.innerWidth;
		const y = event.clientY * 1080 / window.innerHeight;
		const click = event.type === 'click';
		if (!browse.state().details && y < 120) {
			const index = tabs.findIndex((_, i) => x >= tabX(i) && x < tabX(i) + 225);
			if (index >= 0 && click) void activate(index);
		} else browse.point(x, y, click);
	};
	window.addEventListener('mousemove', point);
	window.addEventListener('click', point);
	window.addEventListener('wheel', event => {
		if (event.deltaY && !probe.active) navigate(event.deltaY > 0 ? 40 : 38);
	});
	document.addEventListener('visibilitychange', () => {
		if (document.hidden) {
			probe.stop();
			if (phase === 'connecting' || phase === 'authorize') disconnect();
		}
	});
	window.addEventListener('pagehide', () => {
		controller?.abort();
		probe.stop();
		browse.reset();
		void session?.close();
	});
	disconnect();
	window.lightningLab = {
		connect: server => { void connect(server); },
		load(data) { disconnect(); browse.offline(snapshot(data), 'Snapshot'); },
		reset: disconnect,
		reload: () => phase === 'connected' && !probe.active && browse.live(session, queries(session)),
		memory: () => textures.memory?.(),
		setPreload,
		state: () => ({...browse.state(), renderer, phase, code, preload, video: probe.state()}),
		async probe(name, subtitles = false) {
			if (phase !== 'connected' || probe.active || document.hidden) return false;
			const current = session;
			const movie = await inspectMovie(current, name, controller.signal);
			if (current !== session || document.hidden) return false;
			return probe.start(current, {id: movie.Id, title: movie.Name, type: movie.Type}, subtitles);
		}
	};
}
