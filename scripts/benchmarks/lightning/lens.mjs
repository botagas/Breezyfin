import {actions} from './detail-model.mjs';
import {actionX} from './home-scene.mjs';
import {inputs, posterShader} from './home-shaders.mjs';

// One scene texture. Only fragments in a button's bounds sample the surrounding image.
function boxes(list) {
	return list.map(([, x, y, w, h], i) => {
		// Adjacent circular controls have a four-pixel gap but ten-pixel shadows.
		const next = list[i + 1];
		const gap = next && next[2] === y ? next[1] - (x + w) : Infinity;
		const split = gap >= 0 && gap < 20 ? 'px.x < ' + (x + w + gap / 2).toFixed(2) + ' && ' : '';
		const vec = (a, b) => 'vec2(' + a.toFixed(2) + ',' + b.toFixed(2) + ')';
		return `if (${split}all(lessThan(abs(px - ${vec(x + w / 2, y + h / 2)}), ${vec(w / 2 + 10, h / 2 + 10)}))) {
			p = px - ${vec(x + w / 2, y + h / 2)};
			size = ${vec(w / 2, h / 2)};
		}`;
	}).join(' else ') + ' else { gl_FragColor = vec4(base,1.); return; }';
}

const toolbar = [['Tabs', 458, 27, 1004, 78], ...Array.from({length: 4}, (_, i) => ['Icon', actionX(i), 23, 85, 85])];
const frost = `
	vec2 shift = -n * (1.5 + 11.0 * rim);
	vec3 rgb = sampleAt(shift) * .10;
	float spread = 1. - .76 * rim;
	${[[2,11],[5,-5],[8,20],[11,-2],[15,-14],[23,7]].map(([x,y]) =>
		`rgb += .075 * (sampleAt(shift + spread * vec2(${x}.,${y}.)) + sampleAt(shift - spread * vec2(${x}.,${y}.)));`
	).join('\n')}
`;

const headingShade = `
	float shade = (1. - smoothstep(188.,445.,px.x)) * (1. - smoothstep(78.,154.,px.y));
	base = mix(base,vec3(.024,.039,.067),.68 * shade);
`;

const lens = (list, live) => inputs + `
vec3 sampleAt(vec2 offset) {
	return texture2D(u_texture,v_textureCoords + offset / vec2(1920.,-1080.)).rgb;
}
void main() {
	vec2 px = v_nodeCoords * vec2(1920.,1080.);
	vec3 base = sampleAt(vec2(0.));
	${list === toolbar ? headingShade : ''}
	vec2 p, size;
	${boxes(list)}
	float radius = min(size.x,size.y);
	float d = rounded(p,size,radius);
	vec3 shadow = base * (.72 + .28 * smoothstep(0.,10.,d));
	if (d > .5) { gl_FragColor = vec4(shadow,1.); return; }
	vec2 n = p - clamp(p, radius-size, size-radius);
	n /= max(.001,length(n));
	float rim = smoothstep(-14.,0.,d);
	${live ? frost : 'vec3 rgb = base * .48;'}
	float luma = dot(rgb, vec3(.2126,.7152,.0722));
	vec3 saturated = mix(vec3(luma),rgb,1.16);
	vec3 glass = mix(vec3(.063,.093,.145), saturated, .80 - .53 * smoothstep(.08,.59,luma) - .06 * smoothstep(.62,1.,luma));
	float light = dot(n,vec2(-.49,-.87));
	float angle = p.y / size.y;
	float shine = pow(max(light,0.),4.) + .55 * pow(max(-light,0.),8.);
	glass += vec3(.051,.061,.075) * (.8 - .65 * angle + .94 * rim * shine);
	glass = mix(glass,vec3(.94,.98,1.),(.14 + .68 * shine) * smoothstep(-2.85,-.65,d));
	gl_FragColor = vec4(mix(glass,shadow,smoothstep(-.5,.5,d)),1.);
}`;

const hero = inputs + `
void main() {
	vec3 c = texture2D(u_texture,v_textureCoords).rgb;
	float base = smoothstep(.15,1.03,v_nodeCoords.y);
	float top = 1. - smoothstep(.0,.22,v_nodeCoords.y);
	float lower = 1. - smoothstep(.0,.86,v_nodeCoords.x);
	float dim = max(.52*top,base*.94 + lower*.18);
	gl_FragColor = vec4(mix(c,vec3(.02,.032,.055),clamp(dim,.06,.98)),1.) * v_color;
}`;

const fragment = (name, source) => ({name, type: {fragment: source}});
export const shellShaders = [
	fragment('plainScene', inputs + 'void main() { gl_FragColor = texture2D(u_texture,v_textureCoords); }'),
	fragment('navLens', lens(toolbar, true)), fragment('navTint', lens(toolbar, false)),
	fragment('detailLens', lens(actions, true)), fragment('detailTint', lens(actions, false)),
	fragment('featureArt', hero), fragment('moviePoster', posterShader(566, 318))
];
