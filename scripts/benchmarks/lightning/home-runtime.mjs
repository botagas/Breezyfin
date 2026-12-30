import {samples} from './samples.mjs';
import {textureTracker} from './textures.mjs';
import {createSession} from './session.mjs';
import {queries} from './queries.mjs';
import {homeRows} from './home-catalog.mjs';
import {actions, headerHit, home, menu, sections} from './home-scene.mjs';
import {browseHome} from './home-browser.mjs';
import {launch} from './home-view.mjs';

export function runLab({create = browseHome, renderer = 'lightning-glass', surface} = {}) {
	const textures = textureTracker();
	const form = document.getElementById('server');
	const address = document.getElementById('address');
	const submit = document.getElementById('connect'), cancel = document.getElementById('cancel');
	if (surface) document.body.classList.add('shell');

	function sampleRows() {
		const data = samples();
		return sections.map((name, r) => ({
			name, subtitle: r < 2,
			items: Array.from({length: home.maxCards}, (_, i) => ({
				...data[(r * home.maxCards + i) % data.length], progress: r ? 0 : (i + 1) * 9,
				meta: r < 2 ? 'S1:E' + (i + 1) : '', badge: i % 4 ? '' : '8',
				backdrop: {src: data[2].src}
			}))
		}));
	}

	launch(textures, view => {
		let session, request, phase, code = '', connectedAt, readyMs;
		const browse = create(view, textures, {message, account});
		function account() {
			if (session) return reset();
			form.hidden = false;
			address.focus();
		}
		const offline = sampleRows();
		function message(text = '', hint = '') {
			view.message = text;
			view.hint = hint;
			view.modal = text ? 1 : 0;
		}
		function closeForm() {
			if (form.contains(document.activeElement)) document.activeElement.blur();
			form.hidden = true;
			address.value = '';
		}
		function reset() {
			const previous = session;
			session = undefined;
			request?.abort();
			code = '';
			readyMs = undefined;
			phase = 'offline';
			closeForm();
			message();
			view.heading = 'Home Lab';
			browse.show(offline);
			return previous?.close();
		}
		async function connect(server) {
			reset();
			let current;
			try {
				current = createSession(server);
				session = current;
				request = new AbortController();
				phase = 'connecting';
				message('Preparing Quick Connect', 'Back to cancel');
				await current.authenticate(value => {
					if (current !== session) return;
					phase = 'authorize';
					code = value;
					message('Jellyfin Quick Connect: ' + value, 'TestUser only   /   Back to cancel');
				});
				if (session !== current) return;
				code = '';
				phase = 'loading';
				message('Loading Home');
				connectedAt = performance.now();
				const rows = homeRows(await queries(current).homePreview(request.signal, home.maxCards));
				if (current !== session) return;
				if (!rows.length) throw Error('Home unavailable');
				browse.show(rows, current);
				view.heading = 'Home';
				readyMs = Math.round(performance.now() - connectedAt);
				phase = 'connected';
				message();
			} catch {
				if (current !== session) return;
				reset();
				phase = 'failed';
				message('Could not connect as TestUser', 'Back to retry');
			}
		}
		const busy = () => ['connecting','authorize','loading'].includes(phase);
		function activate(index) {
			if (index === menu.length + actions.length - 1) account();
			else if (index === 0) browse.key(40);
			else if (index === -1) message(browse.title(), 'Home preview only   /   Back to return');
			else message(menu[index]?.[0] || actions[index - menu.length], 'Home lab only   /   Back to return');
		}
		function navigate(keyCode) {
			const back = keyCode === 27 || keyCode === 461;
			if (!form.hidden) {
				if (back) closeForm();
				else if (keyCode === 38) address.focus();
				else if (keyCode === 40) submit.focus();
				else if (document.activeElement !== address && keyCode === 37) submit.focus();
				else if (document.activeElement !== address && keyCode === 39) cancel.focus();
				else return false;
				return true;
			}
			if (busy()) {
				if (back) reset();
			} else if (view.modal) {
				if (back || keyCode === 13) {
					browse.cancel?.();
					message();
				}
			} else if (browse.input) return browse.input(keyCode);
			else if (keyCode === 13) activate(browse.state().focused);
			else if (back && browse.state().focused < 0 && !browse.state().more) {
				if (!session) return false;
				reset();
			} else browse.key(keyCode);
			return true;
		}
		window.addEventListener('keydown', e => {
			// A handled key stops here, before the document-level test guard.
			if (surface && e.isTrusted) window.dispatchEvent(new window.Event('lightning-lab-interrupt'));
			const typed = form.hidden && !view.modal && !busy() && !e.ctrlKey && !e.metaKey && !e.altKey &&
				browse.type?.(e.key);
			if (typed || ([13, 27, 37, 38, 39, 40, 461].includes(e.keyCode) && navigate(e.keyCode))) {
				e.preventDefault();
				e.stopImmediatePropagation();
			}
		}, true);
		function point(e) {
			if (!form.hidden || (e.target instanceof window.Node && form.contains(e.target)) || busy()) return;
			const click = e.type === 'click';
			if (view.modal) {
				if (click) {
					browse.cancel?.();
					message();
				}
				return;
			}
			const x = e.clientX * home.width / window.innerWidth;
			const y = e.clientY * home.height / window.innerHeight;
			if (browse.pointer) return browse.pointer(x, y, click);
			const index = headerHit(x, y);
			if (index >= 0) {
				browse.focus(index);
				if (click) activate(index);
			} else if (browse.point(x, y) && click) activate(-1);
		}
		window.addEventListener('mousemove', point);
		window.addEventListener('click', point);
		window.addEventListener('wheel', e => { if (e.deltaY) navigate(e.deltaY > 0 ? 40 : 38); });
		form.onsubmit = e => {
			e.preventDefault();
			void connect(address.value.trim());
		};
		cancel.onclick = closeForm;
		document.addEventListener('visibilitychange', () => {
			if (!document.hidden) return;
			browse.suspend();
			if (busy()) reset();
		});
		window.addEventListener('pagehide', () => {
			const previous = session;
			session = undefined;
			request?.abort();
			browse.reset();
			void previous?.close();
		});
		reset();
		window.lightningLab = {
			connect: server => { void connect(server); },
			reset,
			...browse.controls,
			matchesOrder: browse.matchesOrder,
			setGlass: mode => browse.glass.set(mode),
			memory: () => textures.memory?.(),
			state: () => ({
				renderer, tab: 0, details: Boolean(view.modal), video: false,
				...browse.state(), phase, code, readyMs, source: phase === 'connected' ? 'TestUser' : 'Sample'
			})
		};
	}, surface);
}
