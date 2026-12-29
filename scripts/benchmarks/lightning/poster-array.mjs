import {slotCount} from './model.mjs';

// Match the lab's requested 400 px artwork and center-cropped 16:9 cards.
export const width = 400;
export const height = 225;
export const textureBytes = width * height * 4 * slotCount;

// Use unpack offsets for an unscaled crop. On the TV, creating a new
// ImageBitmap for each such upload stalled the next input by several frames.
export function uploadPoster(gl, slot, {source, x = 0, y = 0}) {
	if (x) gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x);
	if (y) gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
	try {
		gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, slot, width, height, 1, gl.RGBA, gl.UNSIGNED_BYTE, source);
	} finally {
		if (x) gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
		if (y) gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
	}
}

const vertex = `#version 300 es
uniform vec3 cards[${slotCount}];
uniform float offsetY;
out vec3 uv;
flat out float ready;
void main() {
	vec3 card = cards[gl_InstanceID];
	vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
	vec2 point = card.xy + vec2(0., offsetY) + corner * vec2(568., 320.);
	gl_Position = card.z == 0. ? vec4(2.,2.,0.,1.) :
		vec4(point / vec2(960., -540.) + vec2(-1.,1.), 0., 1.);
	uv = vec3(corner, float(gl_InstanceID));
	ready = card.z;
}`;

const fragment = `#version 300 es
precision highp float;
uniform highp sampler2DArray posters;
uniform vec3 placeholder;
in vec3 uv;
flat in float ready;
out vec4 color;
void main() {
	color = ready == 2. ? texture(posters, uv) : vec4(placeholder, 1.);
}`;

export function posterArray(canvas) {
	const gl = canvas.getContext('webgl2', {alpha: true, antialias: false, depth: false, stencil: false});
	if (!gl || gl.isContextLost()) throw Error('WebGL2 unavailable');
	const program = gl.createProgram();
	const texture = gl.createTexture();
	function destroy() {
		gl.useProgram(null);
		gl.deleteTexture(texture);
		gl.deleteProgram(program);
	}
	function attach(type, source) {
		const shader = gl.createShader(type);
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
		gl.deleteShader(shader);
	}
	try {
		attach(gl.VERTEX_SHADER, vertex);
		attach(gl.FRAGMENT_SHADER, fragment);
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
		gl.useProgram(program);
		gl.viewport(0, 0, canvas.width, canvas.height);
		gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
		gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, width, height, slotCount);
		for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
			gl.texParameteri(gl.TEXTURE_2D_ARRAY, axis, gl.CLAMP_TO_EDGE);
		}
		gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		if (gl.getError() !== gl.NO_ERROR) throw Error('Cannot initialize the poster array');
	} catch (error) {
		destroy();
		throw error;
	}
	const regions = gl.getUniformLocation(program, 'cards[0]');
	const offset = gl.getUniformLocation(program, 'offsetY');
	const border = gl.getUniformLocation(program, 'placeholder');
	return {
		upload: (slot, image) => uploadPoster(gl, slot, image),
		draw(cards, y, rgb) {
			gl.clear(gl.COLOR_BUFFER_BIT);
			gl.uniform3fv(regions, cards);
			gl.uniform1f(offset, y);
			gl.uniform3f(border, (rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255);
			gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, slotCount);
		},
		destroy
	};
}
