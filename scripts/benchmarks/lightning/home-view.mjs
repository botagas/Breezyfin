import Blits from '@lightningjs/blits';
import {WebPlatform} from '@lightningjs/renderer/platforms';
import {artworkPlatform} from './platform.mjs';
import {actions, actionX, home, menu} from './home-scene.mjs';
import {shaders} from './home-shaders.mjs';

export const viewport = (vertical = 0) => [vertical, 640, vertical, 640];
export const windows = [0, 1, 2];
const columns = Array.from({length: home.maxCards}, (_, i) => i);
export const focusColor = {fill: '#f6faffec', ink: '#101a29', idle: '#f4f9ff'};
const toolbar = [...menu, ...actions];

const iconPaths = [
	'M6 19A15 15 0 0 1 32 10L35 14M35 5V14H26M34 21A15 15 0 0 1 8 30L5 26M5 35V26H14',
	'M20 3A17 17 0 1 0 20 37A17 17 0 0 0 20 3M20 3V37M20 29A9 9 0 0 0 20 11',
	'M4 5H10V35H4ZM15 5H21V35H15ZM25 7L31 5L38 33L32 35Z',
	'M20 4A7 7 0 1 0 20 18A7 7 0 0 0 20 4M6 35C6 18 34 18 34 35Z'
];

// Rasterize the four line icons once, not the toolbar or the glass effect.
export function icon(path) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 80;
	const context = canvas.getContext('2d');
	context.scale(2, 2);
	context.strokeStyle = '#ecf1f7';
	context.lineWidth = 2.4;
	context.lineJoin = context.lineCap = 'round';
	context.stroke(new window.Path2D(path));
	return canvas.toDataURL();
}

const poster = (i, column, ring) => `
<Element x="${home.left + column * home.pitch}" y="${home.posterTop}" w="602" h="479" :alpha="$shown${i}">
	${ring ? `<Element x="-3" y="-3" w="608" h="345.5" rounded="27" color="#edf7ff" :alpha="$ring${i}"/>` : ''}
	<Element w="602" h="339.5" rounded="24" :color="$edge${i}"/>
	<Element x="1" y="1" w="600" h="337.5" rounded="23" color="#182130"/>
	<Element ref="img${i}" x="1" y="1" w="600" h="337.5" shader="homePoster" fit="cover"
		:src="$art${i}" @loaded="$loaded${i}" @error="$failed"/>
	<Element x="20" y="336" w="562" h="2" color="#ffffff38" :alpha="$bar${i}">
		<Element :w="$progress${i}" h="2" color="#3cb2f0"/>
	</Element>
	<Element x="512" y="13" w="74" h="44" rounded="22" color="#08101dde" :alpha="$tag${i}">
		<Text x="37" y="7" mount="{x:0.5}" size="25" :content="$badge${i}"/>
	</Element>
	<Text x="23" y="353" size="24" weight="600" maxwidth="554" maxlines="1" color="#ecf1f7f5" :content="$title${i}"/>
	<Text x="23" y="416" size="27" maxwidth="554" maxlines="1" color="#adb9cbe0" :content="$meta${i}"/>
</Element>`;

const row = ring => `
<Element :y="$y" :alpha="$active" w="1920" h="583">
	<Text x="30" y="7" size="31.5" weight="700" color="#ecf1f7f5" :content="$section"/>
	<Element :x="$moreX" w="55" h="55" rounded="27.5" :color="$moreFill">
		<Element x="18.5" y="18.5" w="18" h="18" :src="$arrow"/>
	</Element>
	<Element ref="track" :x="$offset" w="6308" h="583">
		${columns.map(c => poster(c, c, ring)).join('')}
	</Element>
</Element>`;

const template = surface => `<Element w="1920" h="1080">
	<Element ref="scene" w="1920" h="1080" rtt="true" color="#ffffffff" :shader="$glass" :alpha="$sceneOpacity">
		<Element w="1920" h="1080" color="#0b121e"/>
		<Element ref="background" w="1920" h="1080" fit="cover" shader="homeBackdrop" :src="$backdrop" @error="$failed"/>
		${windows.map(r => `<HomeRow ref="row${r}" rail="${r}"/>`).join('')}
		${surface.scene || ''}
	</Element>
	<Element :alpha="$header" w="1920" h="108">
	<Text x="77" y="45" size="34" weight="600" color="#f4f9ff" :content="$heading"/>
	${menu.map(([title,x,w],i)=>`<Element x="${x}" y="37" w="${w}" h="59">
		<Element w="${w}" h="59" rounded="${surface.controls ? 29.5 : 22}" :color="$nav${i}"/>
		<Text x="${w/2}" y="11" mount="{x:0.5}" size="30" :color="$ink${i}">${title}</Text>
	</Element>`).join('')}
	${actions.map((_,i)=>`<Element x="${actionX(i)}" y="23" w="85" h="85">
		<Element w="85" h="85" rounded="42" :color="$nav${menu.length+i}"/>
		<Element x="23" y="23" w="40" h="40" :color="$ink${menu.length+i}" :src="$icon${i}"/>
	</Element>`).join('')}
	</Element>
	${surface.controls || ''}
	<Element x="260" y="445" w="1400" h="190" rounded="30" color="#0a1120f8" :alpha="$modal">
		<Text x="700" y="38" mount="{x:0.5}" size="40" align="center" maxwidth="1300" maxlines="1" :content="$message"/>
		<Text x="700" y="111" mount="{x:0.5}" size="28" color="#adb9cb" :content="$hint"/>
	</Element>
</Element>`;

function state(shell) {
	const s = {shell, header: 1, sceneOpacity: 1, glass: 'homeGlass', backdrop: '', heading: 'Home', modal: 0, message: '', hint: ''};
	toolbar.forEach((_,i)=>{ s['ink'+i] = i < menu.length ? '#f4f9fff2' : '#ffffff'; s['nav'+i] = '#00000000'; });
	iconPaths.forEach((path,i)=>{ s['icon'+i] = icon(path); });
	return s;
}

let arrow;
function rowState() {
	arrow ||= icon('M13 6L27 20L13 34');
	const s = {arrow, moreX: 0, moreFill: '#00000000', section: '', y: 0, active: 0, offset: 0};
	for (const i of columns) {
		s['ring'+i] = s['shown'+i] = s['bar'+i] = s['progress'+i] = s['tag'+i] = 0;
		s['edge'+i] = '#ffffff29';
		for (const key of ['art','badge','title','meta']) s[key+i] = '';
	}
	return s;
}

export function header(view, focused, current = 0) {
	toolbar.forEach((_, i) => {
		const focus = focused === i;
		if (view.shell) view['ink'+i] = focus ? focusColor.ink : focusColor.idle;
		view['nav'+i] = focus ? (view.shell ? focusColor.fill : '#cce0ff58') : i === current ? '#ffffff28' : '#00000000';
	});
}

export function launch(textures, mount, extend) {
	const surface = extend?.(Blits, textures) || {};
	const HomeRow = Blits.Component('HomeRow', {
		template: row(Boolean(extend)), props: ['rail'], state: rowState,
		methods: {
			...Object.fromEntries(columns.map(i => ['loaded'+i, function (_, el) {
				textures.loaded(this.rail * home.maxCards + i, el?.node?.src);
			}])),
			failed() { textures.errors++; }
		}
	});
	const app = Blits.Application({
		template: template(surface), state: () => state(Boolean(extend)), components: {HomeRow, ...surface.components},
		methods: {failed() { textures.errors++; }},
		hooks: {ready() { mount(this); }}
	});
	Blits.Launch(app, document.body, {
		w: home.width, h: home.height, pixelRatio: 1, renderMode: 'webgl', shaders: surface.shaders ? [...shaders, ...surface.shaders] : shaders,
		webWorkersLimit: 0, viewportMargin: viewport(),
		advanced: surface.fontEngines ? {fontEngines: surface.fontEngines} : {},
		rendererPlatform: artworkPlatform(WebPlatform, (read, events, request) => {
			textures.memory = read;
			textures.events = events;
			textures.request = request;
		},
			(url, compatible) => textures.handoff?.take(url, compatible)),
		gpuMemory: {max: 96, target: 0.7, cleanupInterval: 3000}
	});
}
