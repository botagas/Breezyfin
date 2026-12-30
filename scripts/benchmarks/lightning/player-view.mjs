import {buttons, rail, timeline, clockLabel} from './transport.mjs';
import {skin, chip, buttonState, paint} from './panel-skin.mjs';

const template = `<Element w="1920" h="1080" :alpha="$shown">
	<Element w="1920" h="1080" :alpha="$hud">
		<Element x="65" y="41" w="1790" h="108" rounded="54" color="${skin.pane}"/>
		<Text x="264" y="72" size="35" weight="600" maxwidth="1090" maxlines="1" :content="$title"/>
		<Text x="1800" y="79" mount="{x:1}" size="26" color="${skin.accent}" :content="$mode"/>
		<Element x="62" y="696" w="1796" h="340" rounded="57" color="${skin.rim}"/>
		<Element x="64" y="698" w="1792" h="336" rounded="55" color="${skin.pane}"/>
		<Text x="125" y="734" size="29" maxwidth="1190" maxlines="1" :content="$hint"/>
		<Text x="1795" y="734" size="29" mount="{x:1}" :content="$times"/>
		<Element x="${rail.x}" y="${rail.y-5}" w="${rail.width}" h="10" rounded="5" color="${skin.rim}"/>
		<Element x="${rail.x}" y="${rail.y-5}" :w="$bar" h="10" rounded="5" :color="$tone"/>
		<Element :x="$head" y="${rail.y}" w="32" h="32" rounded="16" mount="{x:0.5,y:0.5}" :color="$tone"/>
		${buttons.map((box, i) => chip(i, ...box)).join('')}
	</Element>
	<Element x="206" :y="$captionY" w="1508" h="126" rounded="18" color="${skin.shade}" :alpha="$captionVisible">
		<Text x="754" y="8" mount="{x:0.5}" maxwidth="1468" align="center" maxlines="2" lineheight="52" size="43" :content="$caption"/>
	</Element>
</Element>`;

export function playerView(Blits) {
	return Blits.Component('LabPlayer', {
		template, state: () => buttonState({
			shown: 0, hud: 1, title: '', mode: '', hint: '', times: '', bar: 0, head: 0,
			tone: skin.idle, captionY: 0, captionVisible: 0, caption: ''
		}, buttons.length)
	});
}

export function paintPlayer(view, data) {
	view.shown = data ? 1 : 0;
	if (!data) {
		view.title = view.mode = view.hint = view.times = view.caption = '';
		view.captionVisible = 0;
		return;
	}
	const {focus, visible, time, duration, labels} = data;
	view.title = data.title;
	view.mode = data.mode;
	view.hint = data.hint;
	view.hud = visible ? 1 : 0;
	view.captionY = visible ? 545 : 873;
	view.caption = data.caption;
	view.captionVisible = data.caption ? 1 : 0;
	const target = duration > 0 ? Math.min(1, time / duration) : 0;
	view.times = clockLabel(time) + '     /     ' + clockLabel(duration);
	view.bar = Math.round(target * rail.width);
	view.head = rail.x + view.bar;
	view.tone = focus === timeline ? skin.accent : skin.idle;
	labels.forEach((label, i) => paint(view, i, i === focus, label));
}
