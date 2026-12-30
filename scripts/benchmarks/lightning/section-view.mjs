import {sectionsLayout as layout} from './section-panel.mjs';
import {skin, chip, buttonState, paint, repeat} from './panel-skin.mjs';

const {left, width, tabTop, stride, rowsLeft, rowsWidth, height, slots, close} = layout;
const template = `<Element w="1920" h="1080" :alpha="$shown">
	<Element w="1920" h="1080" color="${skin.veil}"/>
	<Element x="88" y="90" w="1744" h="910" color="#ffffffff" shader="paneGlass"/>
	<Text x="154" y="153" size="52" weight="600" maxwidth="440" maxlines="1" :content="$title"/>
	<Text x="644" y="166" size="36" weight="600" maxwidth="855" maxlines="1" :content="$category"/>
	${chip(2*slots, close.x, close.y, close.w, close.h, 26)}
	<Element x="145" y="247" w="1597" h="2" color="${skin.well}"/>
	${repeat(slots, i => chip(i, left, tabTop + i * stride, width, height, 30))}
	${repeat(slots, i => `<Element x="${rowsLeft}" y="${tabTop + i * stride}" w="${rowsWidth}" h="${height}"
		rounded="32" :color="$fill${slots + i}" :alpha="$active${i}">
		<Text x="34" y="22" size="29" weight="600" maxlines="1" :maxwidth="$space${i}"
			:color="$ink${slots + i}" :content="$text${slots + i}"/>
		<Text x="${rowsWidth - 34}" y="24" mount="{x:1}" size="26" align="right" maxlines="1" maxwidth="440"
			:color="$ink${slots + i}" :content="$value${i}"/>
	</Element>`)}
	<Text x="160" y="908" size="24" color="${skin.accent}" maxwidth="425" maxlines="1" :content="$access"/>
	<Text x="650" y="900" size="24" color="${skin.secondary}" maxwidth="1090" maxlines="2" :content="$hint"/>
</Element>`;

export function sectionView(Blits) {
	return Blits.Component('Sections', {
		template,
		state() {
			const state = buttonState({shown: 0, title: '', category: '', access: '', hint: ''}, 2 * slots + 1);
			for (let i = 0; i < slots; i++) {
				state['active' + i] = 0;
				state['space' + i] = rowsWidth - 68;
				state['value' + i] = '';
			}
			return state;
		}
	});
}

export function paintSection(view, data) {
	view.shown = data ? 1 : 0;
	view.title = data?.title || '';
	const page = data?.pages[data.section];
	view.category = page?.title || '';
	view.access = page?.access || '';
	view.hint = data?.focus === 'rows' && data.rows[data.row]?.hint || page?.hint || '';
	paint(view, slots * 2, data?.focus === 'back', 'Back');
	for (let i = 0; i < slots; i++) {
		const tab = data?.pages[i];
		const row = data?.rows[i];
		paint(view, i, data?.focus === 'tabs' && data.section === i, tab?.label || '', data?.section === i);
		if (!tab) view['fill' + i] = skin.transparent;
		paint(view, slots + i, data?.focus === 'rows' && data.row === i, row?.label || '');
		view['value' + i] = row?.value || '';
		view['space' + i] = rowsWidth - (row?.value ? 540 : 68);
		view['active' + i] = row ? 1 : 0;
	}
}
