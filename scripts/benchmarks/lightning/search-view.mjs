import {searchKeys} from './search-input.mjs';
import {skin, chip, buttonState, paint} from './panel-skin.mjs';

const template = `<Element w="1920" h="1080" :alpha="$shown">
	<Element w="1920" h="1080" color="${skin.veil}"/>
	<Element x="127" y="146" w="1666" h="794" color="#ffffffff" shader="paneGlass"/>
	<Text x="186" y="195" size="46" weight="600">Search library</Text>
	<Element x="182" y="275" w="1044" h="80" rounded="40" color="${skin.well}"/>
	<Text x="218" y="294" size="33" maxlines="1" maxwidth="972" :color="$tone" :content="$query"/>
	<Text x="1303" y="303" size="29" weight="600" color="${skin.secondary}">Recent searches</Text>
	<Text x="1303" y="402" size="25" maxwidth="420" maxlines="3" color="${skin.secondary}" :content="$note"/>
	${searchKeys.map(({x, y, w, h}, i) => chip(i, x, y, w, h, i < 36 ? 30 : 26)).join('')}
	<Text x="193" y="884" size="22" color="${skin.secondary}">Searches are cleared when you sign out.</Text>
</Element>`;

export function searchView(Blits) {
	return Blits.Component('SearchInput', {
		template, state: () => buttonState({shown: 0, query: '', tone: skin.idle, note: ''}, searchKeys.length)
	});
}

export function paintSearch(view, data) {
	view.shown = data ? 1 : 0;
	view.note = data && !data.history.length ? 'Your recent searches will appear here.' : '';
	const text = data?.query || '';
	view.tone = text ? skin.idle : skin.secondary;
	const chars = Array.from(text);
	view.query = chars.length > 27 ? '... ' + chars.slice(-25).join('') : text || 'Movies, shows and episodes';
	searchKeys.forEach((key, i) => {
		const value = data ? key.label || data.history[i - 40] : '';
		paint(view, i, data?.focus === i, value, i === 39);
		if (!value) {
			view['fill'+i] = skin.transparent;
			view['text'+i] = '';
		}
	});
}
