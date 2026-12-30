import {inputs} from './home-shaders.mjs';

// Half-pixel taps use bilinear filtering. Rotate the pattern to avoid repeating glyph edges.
const offsets = [[1.5, 0.5], [3.5, -1.5], [2.5, 4.5], [6.5, 3.5]]
	.flatMap(([x, y]) => [[x, y], [-x, -y], [y, -x], [-y, x]]);

const frost = offsets.map(([x, y]) =>
	`base += texture2D(u_texture, v_textureCoords + stepPx * vec2(${x}, ${y})).rgb;`
).join('\n\t');

// Reuse the catalog render target. Text and controls stay outside the sampled scene.
const backdrop = live => inputs + `
void main() {
	vec2 stepPx = vec2(1./1920., -1./1080.);
	vec3 base = ${live ? 'vec3(0.)' : 'texture2D(u_texture, v_textureCoords).rgb'};
	${live ? frost : ''}
	base /= ${live ? offsets.length : 1}.;
	float luma = dot(base, vec3(.2126,.7152,.0722));
	vec3 tint = mix(vec3(luma), base, 1.26);
	tint *= ${live ? '.95 - .32 * smoothstep(.34,.98,luma)' : '.25'};
	gl_FragColor = vec4(max(tint, vec3(.01)), 1.) * v_color;
}`;

const pane = inputs + `
uniform vec2 u_dimensions;
void main() {
	vec2 halfSize = u_dimensions * .5;
	vec2 p = (v_nodeCoords - .5) * u_dimensions;
	float radius = min(54., halfSize.y);
	float d = rounded(p, halfSize, radius);
	vec2 edge = p - clamp(p, radius - halfSize, halfSize - radius);
	edge /= max(.001, length(edge));
	float light = dot(edge, vec2(-.52,-.85));
	float spec = pow(max(0., light), 5.) + .65 * pow(max(0., -light), 7.);
	float wash = 1. - smoothstep(.0, .90, length(v_nodeCoords - vec2(.02, -.12)));
	vec3 c = mix(vec3(.034,.064,.111), vec3(.125,.184,.259), wash);
	c += vec3(.060,.068,.084) * smoothstep(-24.,.0,d) * (.28+spec);
	float rim = smoothstep(-3.,-1.,d);
	c = mix(c, vec3(.92,.97,1.), rim * (.19 + .56 * spec));
	float a = (.62 + .10 * v_nodeCoords.y + .14 * rim) * (1.-smoothstep(-.7,.0,d));
	gl_FragColor = vec4(c * a,a) * v_color;
}`;

export const panelShaders = [
	{name: 'panelFrost', type: {fragment: backdrop(true)}},
	{name: 'panelDim', type: {fragment: backdrop(false)}},
	{name: 'paneGlass', type: {fragment: pane}}
];
