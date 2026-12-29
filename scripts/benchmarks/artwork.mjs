// Inspector-only experiment. The application must not import this module.
export default async function benchmarkArtwork({backend, layout, scale = 1, active, recycle}) {
	if (recycle && layout !== 'grid') throw new Error('Recycling requires the grid layout');
	if (!['dom', '2d', 'webgl2'].includes(backend) || !['row', 'grid'].includes(layout) ||
		![1, 2].includes(scale) || !active()) throw new Error('Invalid benchmark configuration or session');
	const seen = new Set();
	const images = Array.from(document.images).filter(image => {
		if (!image.complete || image.naturalWidth !== 640 || image.naturalHeight !== 360 ||
			seen.has(image.currentSrc)) return false;
		seen.add(image.currentSrc);
		return true;
	}).slice(0, 12);
	if (images.length !== 12) throw new Error('Need 12 distinct decoded 640x360 images');

	const horizontal = layout === 'row';
	const width = 1584, height = horizontal ? 336 : 672;
	const cols = horizontal ? 12 : 3;
	const tiles = images.map((image, i) => ({image, x: (i % cols) * 536, y: Math.floor(i / cols) * 336}));
	const now = () => performance.now();
	const frame = () => new Promise(resolve => window.requestAnimationFrame(() => resolve(now())));
	const panel = document.createElement('div');
	if (!recycle) panel.setAttribute('aria-hidden', 'true');
	panel.style.cssText = `position:fixed;left:8vw;top:15vh;width:${width}px;height:${height}px;
		overflow:hidden;pointer-events:none;z-index:2147483646;background:#14181e;contain:strict`;
	const layer = () => {
		const el = document.createElement('div');
		el.style.cssText = 'position:absolute;left:0;top:0;will-change:transform';
		panel.appendChild(el);
		return el;
	};
	const started = now();
	let gl, surface, interrupted;
	const stop = event => {
		interrupted = event?.type || 'timeout';
		panel.remove();
	};
	const events = ['keydown', 'pointerdown', 'wheel'];
	const timeout = setTimeout(stop, recycle ? 35000 : 12000);
	events.forEach(name => window.addEventListener(name, stop, true));
	window.addEventListener('blur', stop);
	try {
		const artwork = layer();
		const labels = layer();
		const position = (x, y) => `position:absolute;left:${x}px;top:${y}px;width:512px;`;
		for (const [i, tile] of tiles.entries()) {
			const label = document.createElement('div');
			label.style.cssText = position(tile.x, tile.y + 290) + 'color:white;font:24px/40px sans-serif';
			label.textContent = 'Preview ' + (i + 1);
			labels.appendChild(label);
			if (backend === 'dom') {
				const img = tile.image.cloneNode(false);
				img.removeAttribute('id');
				img.removeAttribute('class');
				img.loading = 'eager';
				img.style.cssText = position(tile.x, tile.y) + 'height:288px';
				artwork.appendChild(img);
			}
		}
		let paint = transform => { artwork.style.transform = transform; };
		let upload;
		if (backend !== 'dom') {
			surface = document.createElement('canvas');
			surface.width = width * scale;
			surface.height = height * scale;
			surface.style.cssText = `display:block;width:${width}px;height:${height}px`;
			artwork.appendChild(surface);
		}
		if (backend === '2d') {
			const ctx = surface.getContext('2d');
			if (!ctx) throw new Error('Canvas 2D unavailable');
			ctx.scale(scale, scale);
			paint = (_, dx, dy) => {
				ctx.clearRect(0, 0, width, height);
				for (const {image, x, y} of tiles) {
					if (x - dx >= width || y - dy >= height || x + 512 <= dx || y + 288 <= dy) continue;
					ctx.drawImage(image, x - dx, y - dy, 512, 288);
				}
			};
		}
		if (backend === 'webgl2') {
			gl = surface.getContext('webgl2', {antialias: false, depth: false});
			if (!gl || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 2560) throw new Error('WebGL2 atlas unavailable');
			const atlas = document.createElement('canvas');
			atlas.width = 2560;
			atlas.height = 1080;
			const ctx = atlas.getContext('2d');
			images.forEach((image, i) => ctx.drawImage(image, (i % 4) * 640, Math.floor(i / 4) * 360));
			gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
			upload = (slot, image) => gl.texSubImage2D(gl.TEXTURE_2D, 0,
				(slot % 4) * 640, Math.floor(slot / 4) * 360, gl.RGBA, gl.UNSIGNED_BYTE, image);
			atlas.width = 0;
			const program = gl.createProgram();
			const shader = (type, source) => {
				const part = gl.createShader(type);
				gl.shaderSource(part, '#version 300 es\n' + source);
				gl.compileShader(part);
				if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(part));
				gl.attachShader(program, part);
				gl.deleteShader(part);
			};
			shader(gl.VERTEX_SHADER, `
				uniform vec2 offset;
				${recycle ? 'uniform int firstRow;' : ''}
				out vec2 uv;
				void main() {
					int i = gl_InstanceID;
					vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
					int row = i / ${cols};
					${recycle ? 'row = firstRow + ((row + 4 - firstRow % 4) % 4);' : ''}
					vec2 pos = vec2(i % ${cols}, row) * vec2(536,336) + corner * vec2(512,288) - offset;
					gl_Position = vec4(pos / vec2(${width},${height}) * vec2(2,-2) + vec2(-1,1), 0, 1);
					uv = (vec2(i % 4, i / 4) + corner) / vec2(4,3);
				}`);
			shader(gl.FRAGMENT_SHADER, `
				precision highp float;
				uniform sampler2D atlas;
				in vec2 uv;
				out vec4 pixel;
				void main() { pixel = texture(atlas, uv); }`);
			gl.linkProgram(program);
			if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
			gl.useProgram(program);
			const offset = gl.getUniformLocation(program, 'offset');
			const firstRow = recycle && gl.getUniformLocation(program, 'firstRow');
			paint = (_, dx, dy) => {
				gl.clear(gl.COLOR_BUFFER_BIT);
				gl.uniform2f(offset, dx, dy);
				if (recycle) gl.uniform1i(firstRow, Math.floor(dy / 336));
				gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, images.length);
			};
		}
		const draw = distance => {
			const dx = horizontal ? distance : 0, dy = horizontal ? 0 : distance;
			const transform = `translate3d(${-dx}px,${-dy}px,0)`;
			labels.style.transform = transform;
			paint(transform, dx, dy);
		};
		if (interrupted || !active()) throw new Error(interrupted || 'Inactive session');
		document.body.appendChild(panel);
		draw(0);
		const setup = now() - started;
		await frame();
		const ready = await frame() - started;
		if (backend === 'dom') await Promise.all(Array.from(artwork.children, img => img.decode()));
		await new Promise(resolve => setTimeout(resolve, 350));
		if (recycle) {
			return await recycle({
				backend, scale, setup, ready, images, tiles, artwork, labels, surface, gl,
				draw, upload, frame, now, active: () => !interrupted && active()
			});
		}
		const gaps = [], submits = [];
		const start = await frame();
		let last = start;
		do {
			if (interrupted || !document.hasFocus()) throw new Error(interrupted || 'Lost focus');
			const t = now();
			draw(Math.round((horizontal ? 1608 : 336) * (1 - Math.cos((last - start) * Math.PI / 1400))));
			submits.push(now() - t);
			const next = await frame();
			gaps.push(next - last);
			last = next;
		} while (last - start < 2800);
		// Read back outside the measured interval to reject blank or misplaced surfaces.
		if (interrupted || !active()) throw new Error(interrupted || 'Inactive session');
		draw(0);
		if (gl && (gl.isContextLost() || gl.getError() !== gl.NO_ERROR)) throw new Error('WebGL draw failed');
		if (surface) {
			const check = document.createElement('canvas').getContext('2d');
			const visible = tiles.filter(({x, y}) => x < width && y < height);
			visible.forEach(({x, y}, i) => {
				check.drawImage(surface, (x + 256) * scale, (y + 144) * scale, 1, 1, i, 0, 1, 1);
			});
			check.drawImage(surface, 520 * scale, 0, 1, 1, visible.length, 0, 1, 1);
			const data = check.getImageData(0, 0, visible.length + 1, 1).data;
			if (visible.some((_, i) => data[i * 4 + 3] !== 255) || data[data.length - 1] !== 0) {
				throw new Error('Invalid tile or gap');
			}
		}
		const percentile = (samples, p) => +samples.sort((a,b) => a-b)[Math.ceil(samples.length*p)-1].toFixed(1);
		return {backend, layout, scale, setup: Math.round(setup), ready: Math.round(ready),
			frames: gaps.length, median: percentile(gaps, 0.5), p95: percentile(gaps, 0.95),
			max: percentile(gaps, 1), over50: gaps.filter(n => n > 50).length, submit95: percentile(submits, 0.95)};
	} finally {
		clearTimeout(timeout);
		window.removeEventListener('blur', stop);
		events.forEach(name => window.removeEventListener(name, stop, true));
		panel.remove();
		gl?.getExtension('WEBGL_lose_context')?.loseContext();
		if (surface) surface.width = 0;
	}
}
