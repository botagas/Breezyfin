import {actions, castSlots} from './detail-model.mjs';
import {actorSlot} from './shell-view.mjs';
import {railMotion} from './home-scene.mjs';
import {focusColor} from './home-view.mjs';
import {trackName} from './detail-options.mjs';

const clear = '#00000000';
const selected = '#ecf6ffff';
const outline = '#ffffff29';
const highlight = '#c9e6ff73';

export function detailLayer(view, {source, want, bind, mounted, glass, action}) {
	const feature = view.$select('feature');
	const info = view.$select('info'), cast = view.$select('cast');
	let detail, model, sectionTarget = 0;
	const slide = railMotion(offset => {
		info.offset = -offset;
		cast.offset = 1080 - offset;
		info.shown = offset === 1080 ? 0 : 1;
		cast.shown = offset === 0 ? 0 : 1;
		if (offset === sectionTarget) glass.reset();
	}, window, 540);
	function drawDetails() {
		const {focus, section, first, person, control} = model.state();
		if (sectionTarget !== section * 1080) {
			sectionTarget = section * 1080;
			glass.reset();
			slide.move(sectionTarget, true);
		}
		actions.forEach((_, i) => {
			const marked = i >= 3 && i < 6 && detail.marks[i - 3];
			info['button'+i] = focus === i ? focusColor.fill : marked ? highlight : clear;
			info['ink'+i] = focus === i ? focusColor.ink : focusColor.idle;
		});
		bind(feature, 'art', 'hero', detail.hero);
		info.logo = source(detail.logo);
		info.selection = focus < 2 ? actions[focus][0] + '   /   ' + trackName(detail, focus) :
			focus === 2 ? (['Series', 'Season'].includes(detail.type) ? 'Browse episodes' : 'Player controls') :
				focus < 6 ? actions[focus][0] + (detail.marks[focus - 3] ? '   /   Yes' : '   /   No') + '   /   Local preview' : '';
		cast.toggle = control === 'cast-toggle' ? highlight : clear;
		cast.related = control === 'related' ? highlight : clear;
		const people = detail.cast.slice(first, first + castSlots);
		for (let i = 0; i < castSlots; i++) {
			const p = people[i];
			cast['show'+i] = p ? 1 : 0;
			cast['name'+i] = p?.name || '';
			cast['role'+i] = p?.role || '';
			cast['edge'+i] = first + i === person ? selected : outline;
			bind(cast, 'art'+i, actorSlot(i), p);
		}
		want([detail.hero, detail.logo, ...people]);
	}
	function hide() {
		sectionTarget = 0;
		slide.move(0, false);
		info.shown = feature.shown = cast.shown = 0;
		info.plain = 1;
		info.title = info.meta = info.genres = info.credit = info.overview = info.logo = '';
		cast.title = cast.overview = info.selection = '';
		bind(feature, 'art', 'hero');
		for (let i = 0; i < castSlots; i++) {
			cast['name'+i] = cast['role'+i] = '';
			bind(cast, 'art'+i, actorSlot(i));
		}
		model = detail = undefined;
	}
	function enter(step) {
		detail = step.detail;
		model = step.model;
		sectionTarget = model.state().section * 1080;
		slide.move(sectionTarget, false);
		info.shown = sectionTarget ? 0 : 1;
		cast.shown = sectionTarget ? 1 : 0;
		feature.shown = 1;
		info.title = cast.title = detail.title;
		info.genres = detail.genres;
		info.meta = detail.meta;
		info.credit = detail.credit;
		info.overview = cast.overview = detail.overview;
		cast.count = 'Cast   ' + detail.cast.length;
		drawDetails();
		glass.reset();
	}
	function activate() {
		if (model.state().control === 'cast-toggle' && detail.cast.length) {
			model.key(40);
			return drawDetails();
		}
		action();
	}
	function key(code) {
		if (code === 13) activate();
		else {
			model.key(code);
			drawDetails();
		}
	}
	function point(x, y, click) {
		if (slide.value !== sectionTarget) return;
		const {section, control, person} = model.state();
		if (!section && x >= 1650 && y > 925) {
			if (click) model.cast(-1);
		} else if (model.point(x, y) && click && section === model.state().section) return activate();
		const next = model.state();
		if (next.control !== control || next.person !== person) drawDetails();
	}
	function state() {
		const first = detail.cast[model.state().first];
		return {logoSize: info.plain ? null : [info.logoWidth, info.logoHeight],
			...model.state(), offset: slide.value, settled: slide.value === sectionTarget,
			...mounted('hero', source(detail.hero), feature.$select('hero').node),
			castDrawn: mounted(actorSlot(0), source(first), cast.$select('actor0').node).drawn};
	}
	return {
		enter, hide, key, point, state, draw: drawDetails,
		showControls(visible) {
			info.shown = visible ? 1 : 0;
			if (visible) drawDetails();
		},
		get lower() { return Boolean(sectionTarget || slide.value); },
		suspend() { slide.move(sectionTarget, false); }
	};
}
