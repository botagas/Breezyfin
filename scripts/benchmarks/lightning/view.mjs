import Blits from '@lightningjs/blits';
import {WebPlatform} from '@lightningjs/renderer/platforms';
import {artworkPlatform} from './platform.mjs';
import {slots, x} from '../library/scene.mjs';
import {pitch, top} from './model.mjs';
import {tabX, tabs, themes} from './navigation.mjs';

const cardTemplate = i => `
	<Element :x="$x${i}" :y="$y${i}" :alpha="$shown${i}">
		<Text :x="$labelX${i}" y="-49" size="31" :color="$accent" :content="$label${i}"/>
		<Element x="-5" y="-5" w="578" h="330" :color="$edge${i}"/>
		<Element w="568" h="320" :color="$border"/>
		<Element w="568" h="320" fit="cover" :src="$art${i}" @loaded="$loaded${i}" @error="$failed"/>
		<Element x="399" y="12" w="155" h="43" color="#0b141ee0" :alpha="$tag${i}">
			<Text x="14" y="6" size="25" :content="$badge${i}"/>
		</Element>
		<Text y="335" size="32" maxwidth="568" maxlines="2" :content="$title${i}"/>
		<Text y="422" size="26" :color="$secondary" :content="$meta${i}"/>
	</Element>`;

const template = `<Element>
	<Element :alpha="$browse">
		<Element w="1920" h="1080" :color="$background"/>
		<Element :y="$offset">${slots.map(cardTemplate).join('')}</Element>
		<Element w="1920" h="193" :color="$background">
			<Text x="26" y="48" size="34" :color="$accent">Breezyfin Lab</Text>
			${tabs.map((name, i) => `<Element x="${tabX(i)}" y="32">
				<Text x="32" y="16" size="32" :color="$nav${i}" :content="$tab${i}"/>
				<Element x="30" y="68" w="134" h="4" :color="$accent" :alpha="$line${i}"/>
			</Element>`).join('')}
			<Text x="1480" y="52" size="25" :color="$secondary" :content="$counter"/>
			<Text x="24" y="128" size="32" :color="$secondary" :content="$status"/>
		</Element>
		<Element w="1920" h="1080" :color="$background" :alpha="$open">
			<Element x="80" y="230" w="880" h="495" fit="cover" :src="$cover"/>
			<Text x="1020" y="220" size="50" maxwidth="810" maxlines="3" :content="$heading"/>
			<Text x="1020" y="426" size="30" :color="$accent" :content="$year"/>
			<Text x="1020" y="490" size="26" maxwidth="805" maxlines="7" :color="$secondary" :content="$description"/>
			<Text x="1020" y="794" size="30" :color="$accent" :content="$action"/>
		</Element>
	</Element>
	<Element :alpha="$playing" y="900">
		<Element w="1920" h="180" color="#05111de0"/>
		<Text x="60" y="25" size="34" :content="$playerTitle" maxwidth="1770" maxlines="1"/>
		<Text x="60" y="95" size="28" :color="$accent" :content="$playerStatus"/>
	</Element>
	<Element :alpha="$captionVisible" x="280" y="750">
		<Element w="1360" h="125" color="#000000c0"/>
		<Text x="30" y="10" size="36" maxwidth="1300" maxlines="2" :content="$caption"/>
	</Element>
</Element>`;

function state() {
	const values = {
		...themes.elegant, offset: top, open: 0, counter: '', heading: '', year: '', cover: '', description: '',
		status: '', action: '', browse: 1, playing: 0, playerStatus: '', playerTitle: '', captionVisible: 0, caption: ''
	};
	tabs.forEach((name, i) => {
		values['nav' + i] = '#ffffff';
		values['line' + i] = 0;
		values['tab' + i] = name;
	});
	for (const i of slots) {
		values['x' + i] = x(i);
		values['y' + i] = Math.floor(i / 3) * pitch;
		values['labelX' + i] = 0;
		values['shown' + i] = values['tag' + i] = 0;
		values['edge' + i] = themes.elegant.border;
		for (const field of ['art', 'title', 'meta', 'badge', 'label']) values[field + i] = '';
	}
	return values;
}

export function launch(mount, textures) {
	const app = Blits.Application({
		template, state,
		methods: {
			...Object.fromEntries(slots.map(i => ['loaded' + i, (info, element) => textures.loaded(i, element?.node?.src)])),
			failed() { textures.errors++; }
		},
		hooks: {ready() { mount(this); }}
	});
	Blits.Launch(app, document.body, {
		// In Blits this ratio scales the CSS canvas, not only its drawing buffer.
		w: 1920, h: 1080, pixelRatio: 1, renderMode: 'webgl', webWorkersLimit: 0,
		rendererPlatform: artworkPlatform(WebPlatform, read => { textures.memory = read; }),
		gpuMemory: {max: 96, target: 0.7, cleanupInterval: 3000}
	});
}
