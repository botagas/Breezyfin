import Blits from '@lightningjs/blits';
import {slots, start, x} from './scene.mjs';

start((items, mode, scale) => new Promise(resolve => {
	const app = Blits.Application({
		template: '<Element :y="$offset">' + slots.map(i => `
			<Element x="${x(i)}" y="${Math.floor(i / 3) * 591}">
				<Element x="-5" y="-5" w="578" h="330" :color="$edge${i}"/>
				<Element w="568" h="320" :src="$art${i}"/>
				<Text y="335" size="32" maxwidth="568" maxlines="1" :content="$title${i}"/>
				<Text y="382" size="26" color="#bdc7cf" :content="$meta${i}"/>
			</Element>`).join('') + '</Element>',
		state() {
			const state = {offset: 0};
			for (const i of slots) {
				state['edge' + i] = '#202730';
				state['art' + i] = items[i].src;
				state['title' + i] = items[i].title;
				state['meta' + i] = items[i].meta;
			}
			return state;
		},
		hooks: {
			ready() {
				resolve((base, top, focus, changed) => {
					this.offset = top;
					for (const i of slots) {
						this['edge' + i] = base + i === focus ? '#60dfff' : '#202730';
						if (!changed) continue;
						const item = items[base + i];
						this['art' + i] = item.src;
						this['title' + i] = item.title;
						this['meta' + i] = item.meta;
					}
				});
			}
		}
	});
	Blits.Launch(app, document.body, {
		w: 1920, h: 829, pixelRatio: scale, renderMode: mode, webWorkersLimit: 0
	});
}));
