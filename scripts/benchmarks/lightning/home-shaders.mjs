// The renderer supplies the standard quad vertex shader. Node coordinates remain
// top-down even when the input is a vertically flipped render texture.
export const inputs = `
precision highp float;
uniform sampler2D u_texture;
varying vec2 v_textureCoords;
varying vec2 v_nodeCoords;
varying vec4 v_color;

float rounded(vec2 p, vec2 halfSize, float r) {
	vec2 q = abs(p) - halfSize + r;
	return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;
}
`;

const glass = live => inputs + `
vec3 scene(vec2 delta) {
	return texture2D(u_texture, v_textureCoords + delta / vec2(1920., -1080.)).rgb;
}

// Four rotations per radius keep both axes at the same spread (0.7rem at 24px).
vec3 ring(vec2 c, vec2 d) {
	vec2 ortho = vec2(-d.y, d.x);
	return scene(c + d) + scene(c - d) + scene(c + ortho) + scene(c - ortho);
}

vec3 blur(vec2 center) {
	vec3 sum = scene(center);
	sum += ring(center, vec2(7.52, 4.45));
	sum += ring(center, vec2(4.07, 13.40));
	sum += ring(center, vec2(8.04, 16.79));
	sum += ring(center, vec2(21.71, 8.74));
	sum += ring(center, vec2(27.34, 10.26));
	sum += ring(center, vec2(17.60, 34.63));
	return sum / 25.;
}

void main() {
	vec2 p = v_nodeCoords * vec2(1920.,1080.) - vec2(960.,66.);
	vec3 bg = scene(vec2(0.));
	if (abs(p.y) > 61. || abs(p.x) > 524.) {
		gl_FragColor = vec4(bg,1.);
		return;
	}
	float dist = rounded(p, vec2(502.,39.), 27.6);
	vec3 outside = bg * (1. - .22 * (1. - smoothstep(0.,19.,dist)));
	if (dist > .5) {
		gl_FragColor = vec4(outside,1.);
		return;
	}
	vec2 uv = p / vec2(1004.,78.) + .5;
	${live ? `
	// Approximate the SVG displacement near the curved edges of the pill.
	vec2 slope = p / vec2(502.,39.);
	vec3 c = blur(-slope * (1. + 5. * smoothstep(-16.,0.,dist)));
	float luma = dot(c,vec3(.2126,.7152,.0722));
	c = mix(vec3(luma),c,1.14) * 1.04;
	` : 'vec3 c = mix(bg,vec3(8.,13.,20.)/255.,.42);'}
	c = mix(c,mix(vec3(16.,22.,31.),vec3(12.,18.,28.),uv.y)/255.,mix(.16,.23,uv.y));
	float light = length((uv-vec2(.88,-.5))/vec2(1.3,1.2));
	c = mix(c,vec3(.91,.96,1.),.2*(1.-clamp(light/.54,0.,1.)));
	float glint = length((uv-vec2(.15,-.6))/vec2(1.7,1.3));
	c = mix(c,vec3(1.),mix(.4,.03,clamp(glint/.58,0.,1.)));
	c = mix(c,vec3(1.),smoothstep(-2.,-.8,dist)*mix(.34,.08,uv.y));
	gl_FragColor = vec4(mix(c,outside,smoothstep(-.5,.5,dist)),1.);
}`;

// Combine the image clip and bottom fade so moving a card needs no extra gradient quad.
export const posterShader = (width, height) => inputs + `
void main() {
	vec2 p = (v_nodeCoords - .5) * vec2(${width.toFixed(2)},${height.toFixed(2)});
	float clip = 1. - smoothstep(-.5,.5,rounded(p,vec2(${(width / 2).toFixed(2)},${(height / 2).toFixed(2)}),23.));
	vec4 art = texture2D(u_texture,v_textureCoords) * v_color;
	float fade = clamp((v_nodeCoords.y-.55)/.45,0.,1.)*.92;
	art.rgb = mix(art.rgb,vec3(6.,10.,17.)/255.*art.a,fade);
	gl_FragColor = art * clip;
}`;

const backdrop = inputs + `
void main() {
	float y = v_nodeCoords.y;
	vec4 im = texture2D(u_texture,v_textureCoords);
	vec3 bg = mix(vec3(.035,.05,.08),im.rgb,.72);
	float dim = y < .48 ? mix(.2,.4,y/.48) : mix(.4,.72,(y-.48)/.52);
	gl_FragColor = vec4(mix(bg,vec3(.02,.04,.07),dim),1.) * v_color;
}`;

export const shaders = [
	{name: 'homeGlass', type: {fragment: glass(true)}},
	{name: 'homeStatic', type: {fragment: glass(false)}},
	{name: 'homePoster', type: {fragment: posterShader(600, 337.5)}},
	{name: 'homeBackdrop', type: {fragment: backdrop}}
];
