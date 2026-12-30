import {sheetLayout as sheet} from './choice-sheet.mjs';
import {skin, paint, repeat, buttonState} from './panel-skin.mjs';

const {left, top, width, rowTop, inset, height, stride, tail, slots} = sheet;
const rowWidth = width - 2 * inset;
const template = `<Element w="1920" h="1080" :alpha="$shown">
	<Element w="1920" h="1080" color="${skin.shade}"/>
	<Element x="${left}" y="${top}" w="${width}" :h="$edge" color="#ffffffff" shader="paneGlass">
		<Text x="42" y="24" size="35" weight="600" maxwidth="545" maxlines="1" :content="$title"/>
		<Element x="${width-inset-132}" y="17" w="132" h="64" rounded="32" color="${skin.well}">
			<Text x="66" y="16" size="26" align="center" mount="{x:0.5}">Back</Text>
		</Element>
		${repeat(slots, i => `<Element x="${inset}" y="${rowTop + i * stride}" w="${rowWidth}" h="${height}"
			rounded="32" :alpha="$show${i}" :color="$fill${i}">
			<Text x="28" y="22" size="30" weight="600" maxlines="1" :maxwidth="$space${i}" :color="$ink${i}" :content="$text${i}"/>
			<Text x="${rowWidth-28}" y="24" mount="{x:1}" size="26" align="right" maxlines="1" maxwidth="245"
				:color="$ink${i}" :content="$value${i}"/>
		</Element>`)}
		<Element x="${inset}" :y="$footer" w="${rowWidth}" h="64">
			<Text x="20" y="4" size="22" maxlines="2" maxwidth="492" color="${skin.secondary}" :content="$hint"/>
			<Element x="${rowWidth-222}" w="222" h="60" :alpha="$paged">
				<Element w="106" h="56" rounded="28" color="${skin.well}"/>
				<Element x="116" w="106" h="56" rounded="28" color="${skin.well}"/>
				<Text x="53" y="12" mount="{x:0.5}" size="24">Prev</Text>
				<Text x="169" y="12" mount="{x:0.5}" size="24">Next</Text>
			</Element>
		</Element>
	</Element>
</Element>`;

export function choiceView(Blits) {
	return Blits.Component('Choices', {
		template,
		state() {
			const s = buttonState({shown: 0, edge: 200, title: '', paged: 0, footer: 0, hint: ''}, slots);
			for (let i = 0; i < slots; i++) {
				s['show' + i] = 0;
				s['value' + i] = '';
				s['space' + i] = rowWidth - 56;
			}
			return s;
		}
	});
}

export function paintChoices(view, data) {
	view.shown = data ? 1 : 0;
	view.title = data?.title || '';
	const count = data?.rows.length || 0;
	view.footer = rowTop + count * stride;
	view.edge = view.footer + tail;
	view.paged = data?.length > slots ? 1 : 0;
	view.hint = data ? data.hint || (data.index + 1) + ' of ' + data.length : '';
	for (let i = 0; i < slots; i++) {
		const row = data?.rows[i];
		const value = row?.value || (row?.selected ? 'Selected' : '');
		view['show' + i] = row ? 1 : 0;
		view['value' + i] = value;
		view['space' + i] = rowWidth - (value ? 328 : 56);
		paint(view, i, data && data.index === data.first + i, row?.label || '', row?.selected);
	}
}
