import {focusColor} from './home-view.mjs';

export const skin = {
	...focusColor, transparent: '#00000000', rim: '#eaf6ff46', pane: '#111e31f4', well: '#d8edff12',
	shade: '#03091589', veil: '#0309153b', selected: '#9acfff42', secondary: '#c7d7ea', accent: '#a5dcff'
};

export const repeat = (count, create) => Array.from({length: count}, (_, i) => create(i)).join('');

export function buttonState(state, count) {
	for (let i = 0; i < count; i++) {
		state['fill' + i] = skin.transparent;
		state['ink' + i] = skin.idle;
		state['text' + i] = '';
	}
	return state;
}

export function paint(target, i, focused, label, selected = false) {
	target['fill' + i] = focused ? skin.fill : selected ? skin.selected : skin.well;
	target['ink' + i] = focused ? skin.ink : selected ? skin.accent : skin.idle;
	target['text' + i] = label;
}

export function chip(i, x, y, w, h, size = 28) {
	return `<Element x="${x}" y="${y}" w="${w}" h="${h}" rounded="${h / 2}" :color="$fill${i}">
		<Text x="${w / 2}" y="${Math.round(h / 2 - size * 0.6)}" maxwidth="${w - 20}" maxlines="1"
			size="${size}" weight="600" mount="{x:0.5}" align="center" :color="$ink${i}" :content="$text${i}"/>
	</Element>`;
}
