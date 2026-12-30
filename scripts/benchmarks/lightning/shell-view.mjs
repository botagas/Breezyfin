import {choiceView} from './choice-view.mjs';
import {searchView} from './search-view.mjs';
import {playerView} from './player-view.mjs';
import {sectionView} from './section-view.mjs';
import {CanvasTextRenderer} from '@lightningjs/renderer/canvas';
import {movieText} from './movie-text.mjs';
import {labelRetention} from './label-retention.mjs';
import {actions, castSlots} from './detail-model.mjs';
import {icon, focusColor} from './home-view.mjs';
import {shellShaders} from './lens.mjs';
import {panelShaders} from './panel-glass.mjs';
import {slotCount} from './model.mjs';

export const filmSlot = i => 'movie:' + i;
export const actorSlot = i => 'cast:' + i;
const repeat = (count, create) => Array.from({length: count}, (_, i) => create(i)).join('');
const invisible = '#00000000';
const secondary = '#ccd6e5';
const buttonIcons = [
	'M4 16H11L20 8V32L11 24H4ZM26 14Q32 20 26 26M30 9Q41 20 30 31',
	'M3 6H37V29H16L9 35V29H3ZM10 15H16M22 15H30M10 21H30',
	'M11 6L34 20L11 34Z', 'M20 34C-17 9 14 -1 20 12C26 -1 57 9 20 34Z',
	'M9 4H31V36L20 28L9 36Z', 'M5 21L15 31L35 9', 'M26 6L12 20L26 34'
];

const movie = `<Element :alpha="$shown" w="568" h="555">
	<Element x="-3" y="-3" w="574" h="326" rounded="27" color="#edf7ff" :alpha="$ring"/>
	<Element w="568" h="320" rounded="24" :color="$edge"/>
	<Element x="1" y="1" w="566" h="318" rounded="23" color="#182130"/>
	<Element ref="img" x="1" y="1" w="566" h="318" shader="moviePoster" fit="cover" :src="$art" @loaded="$loaded" @error="$failed"/>
	<Element x="409" y="14" w="144" h="42" rounded="21" color="#0b121edb" :alpha="$tag">
		<Text x="72" y="7" mount="{x:0.5}" size="23" align="center" maxwidth="138" maxlines="1" :content="$badge" @loaded="$label"/>
	</Element>
	<Text x="12" y="330" size="27" weight="600" maxwidth="544" maxlines="2" :content="$title" @loaded="$label"/>
	<Text x="23" y="402" size="27" color="${secondary}" maxwidth="522" maxlines="1" :content="$meta" @loaded="$label"/>
</Element>`;

function grid(Blits, textures) {
	const MovieTile = Blits.Component('MovieTile', {
		template: movie, props: ['cell'],
		state: () => ({shown: 0, art: '', edge: invisible, ring: 0, title: '', meta: '', badge: '', tag: 0}),
		methods: {
			loaded(_, el) { textures.loaded(filmSlot(this.cell), el.node.src); },
			label(_, el) { textures.labels.touch(el.node.texture); },
			failed() { textures.errors++; }
		}
	});
	return Blits.Component('MoviesGrid', {
		components: {MovieTile},
		state() {
			const state = {shown: 0, scroll: 0, count: '', heading: '', action: '', empty: '',
				fill: invisible, ink: focusColor.idle};
			for (let i = 0; i < slotCount; i++) state['left'+i] = state['top'+i] = 0;
			return state;
		},
		template: `<Element :alpha="$shown" w="1920" h="1080">
			<Text x="32" y="165" weight="600" size="34" maxlines="1" maxwidth="1090" :content="$heading"/>
			<Text x="1540" y="166" mount="{x:1}" size="28" color="${secondary}" :content="$count"/>
			<Element x="1570" y="151" w="316" h="64" rounded="32" :color="$fill">
				<Text x="158" y="15" mount="{x:0.5}" align="center" size="27" weight="600" :color="$ink" :content="$action"/>
			</Element>
			<Text x="960" y="502" mount="{x:0.5}" size="36" maxwidth="1520" maxlines="3" align="center" :content="$empty"/>
			<Element y="251" w="1920" h="829" clipping="true">
				<Element ref="rail" :y="$scroll" w="1920" h="2364">
					${repeat(slotCount, i => `<MovieTile ref="movie${i}" cell="${i}" :x="$left${i}" :y="$top${i}" w="568" h="555"/>`)}
				</Element>
			</Element>
		</Element>`
	});
}

const buttons = actions.map(([label, x, y, w, h], i) => `
<Element x="${x}" y="${y}" w="${w}" h="${h}">
	<Element x="3" y="3" w="${w-6}" h="${h-6}" rounded="${h/2-3}" :color="$button${i}"/>
	<Element x="${i < 3 ? 19 : 13}" y="${h/2-15}" w="30" h="30" :color="$ink${i}" :src="$icon${i}"/>
	${i < 3 ? `<Text x="58" y="29" size="30" :color="$ink${i}">${label}</Text>` : ''}
</Element>`).join('');

const info = `<Element :y="$offset" :alpha="$shown" w="1920" h="1080">
	<Text x="132" y="35" size="29" maxwidth="1650" maxlines="1" :content="$title"/>
	<Element x="24" y="421" w="1110" h="230">
		<Text y="142" size="66" weight="700" maxwidth="1110" maxlines="1" :alpha="$plain" :content="$title"/>
		<Element ref="logo" fit="contain" y="230" mount="{y:1}" :w="$logoWidth" :h="$logoHeight" :src="$logo" @loaded="$loaded" @error="$failed"/>
	</Element>
	<Text x="1896" y="586" mount="{x:1}" align="right" maxwidth="660" maxlines="1" size="25" :content="$genres"/>
	<Text x="1896" y="624" mount="{x:1}" align="right" maxwidth="660" maxlines="1" size="25" color="${secondary}" :content="$credit"/>
	<Text x="24" y="698" size="28" weight="600" :content="$meta"/>
	<Text x="43" y="778" maxwidth="1834" maxlines="3" size="33" lineheight="42" :content="$overview"/>
	<Text x="720" y="981" maxwidth="925" maxlines="1" size="25" color="${secondary}" :content="$selection"/>
	<Text x="1857" y="976" mount="{x:1}" size="26">More</Text>
	<Element x="1870" y="983" w="24" h="24" :src="$down"/>
	${buttons}
</Element>`;

const people = `<Element :y="$offset" w="1920" h="1080" :alpha="$shown">
	<Element w="1920" h="1080" color="#050a14ad"/>
	<Text x="1896" y="52" size="26" mount="{x:1}">Overview  ^</Text>
	<Element x="24" y="77" w="159" h="47" rounded="23" :color="$toggle">
		<Text x="22" y="7" size="27" weight="600" :content="$count"/>
	</Element>
	<Element x="200" y="77" w="252" h="47" rounded="23" :color="$related">
		<Text x="30" y="7" size="27" weight="600">More like this</Text>
	</Element>
	${repeat(castSlots, i => `<Element x="${24+i*380}" y="124" w="374" h="447" :alpha="$show${i}">
		<Element w="374" h="447" rounded="28" :color="$edge${i}"/>
		<Element x="3" y="3" w="368" h="441" rounded="25" color="#121c29"/>
		<Element x="67" y="30" w="240" h="240" rounded="120" color="#243449"/>
		<Element ref="actor${i}" x="67" y="30" w="240" h="240" fit="cover" rounded="120" :src="$art${i}" @loaded="$loaded${i}" @error="$failed"/>
		<Text x="187" y="298" mount="{x:0.5}" align="center" maxwidth="350" maxlines="1" size="28" :content="$name${i}"/>
		<Text x="187" y="345" mount="{x:0.5}" align="center" maxwidth="350" maxlines="2" size="24" color="${secondary}" :content="$role${i}"/>
	</Element>`)}
	<Text x="42" y="676" size="36" maxwidth="1800" maxlines="1" :content="$title"/>
	<Text x="42" y="760" size="30" maxwidth="1800" maxlines="6" lineheight="40" color="${secondary}" :content="$overview"/>
</Element>`;

function actors() {
	const s = {shown: 0, offset: 1080, up: icon('M6 27L20 13L34 27'), count: '', toggle: invisible, related: invisible, title: '', overview: ''};
	for (let i = 0; i < castSlots; i++) {
		s['show' + i] = 0;
		s['edge' + i] = invisible;
		for (const name of ['art','name','role']) s[name+i] = '';
	}
	return s;
}

function controls() {
	const s = {shown: 0, offset: 0, down: icon('M6 13L20 27L34 13'), title: '', overview: '', credit: '', meta: '', genres: '', logo: '', logoWidth: 1110, logoHeight: 230, plain: 1};
	s.selection = '';
	buttonIcons.forEach((path, i) => {
		s['icon' + i] = icon(path);
		s['button' + i] = invisible;
		s['ink' + i] = focusColor.idle;
	});
	return s;
}

export function surfaces(Blits, textures) {
	const failed = () => { textures.errors++; };
	textures.movieText = movieText(CanvasTextRenderer);
	textures.labels = labelRetention();
	return {
		fontEngines: [textures.movieText.engine],
		scene: '<MoviesGrid ref="movies"/><Feature ref="feature"/>',
		controls: '<Info ref="info"/><Cast ref="cast"/><LabPlayer ref="player"/><Sections ref="sections"/><SearchInput ref="query"/><Choices ref="choices"/>',
		shaders: [...shellShaders, ...panelShaders],
		components: {
			MoviesGrid: grid(Blits, textures),
			Feature: Blits.Component('Feature', {
				template: `<Element w="1920" h="1080" :alpha="$shown">
					<Element ref="hero" w="1920" h="1080" fit="cover" shader="featureArt" :src="$art" @loaded="$loaded" @error="$failed"/>
				</Element>`,
				state: () => ({art: '', shown: 0}),
				methods: {loaded(_, el) { textures.loaded('hero', el.node.src); }, failed}
			}),
			Info: Blits.Component('Info', {
				template: info, state: controls,
				methods: {
					loaded(event, el) {
						if (!this.logo || el.node.src !== this.logo) return;
						const {w: width, h: height} = event;
						if (!(width > 0 && height > 0)) return;
						const scale = Math.min(1110 / width, 230 / height);
						this.logoWidth = Math.round(width * scale);
						this.logoHeight = Math.round(height * scale);
						this.plain = 0;
					},
					failed() { this.plain = 1; failed(); }
				}
			}),
			Cast: Blits.Component('Cast', {
				template: people, state: actors,
				methods: {
					...Object.fromEntries(Array.from({length: castSlots}, (_, i) => ['loaded'+i, function (event, el) {
						textures.loaded(actorSlot(i), el.node.src);
					}])),
					failed
				}
			}),
			LabPlayer: playerView(Blits),
			Sections: sectionView(Blits),
			SearchInput: searchView(Blits),
			Choices: choiceView(Blits)
		}
	};
}
