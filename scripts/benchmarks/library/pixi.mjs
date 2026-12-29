import {Application, Container, Sprite, Text, Texture} from 'pixi.js';
import {slots, start, x} from './scene.mjs';

start(async (items, mode, scale) => {
	const app = new Application();
	await app.init({width: 1920, height: 829, resolution: scale, preference: 'webgl', autoStart: false});
	document.body.append(app.canvas);
	const textures = [];
	for (let i = 0; i < items.length; i += 3) {
		await Promise.all(items.slice(i, i + 3).map(async (item, j) => {
			const img = new window.Image();
			img.src = item.src;
			await img.decode();
			textures[i + j] = Texture.from(img);
		}));
	}
	const cards = slots.map(i => {
		const group = app.stage.addChild(new Container());
		group.position.set(x(i), Math.floor(i / 3) * 591);
		const edge = group.addChild(new Sprite(Texture.WHITE));
		edge.position.set(-5, -5);
		edge.setSize(578, 330);
		const art = group.addChild(new Sprite(textures[i]));
		art.setSize(568, 320);
		const title = group.addChild(new Text({style: {fontSize: 32, fill: 'white'}}));
		title.y = 335;
		const meta = group.addChild(new Text({style: {fontSize: 26, fill: '#bdc7cf'}}));
		meta.y = 382;
		return {group, edge, art, title, meta};
	});
	return (base, top, focus, changed) => {
		app.stage.y = top;
		cards.forEach(({group, edge, art, title, meta}, i) => {
			group.visible = group.y + top < 829 && group.y + top > -450;
			edge.tint = base + i === focus ? 0x60dfff : 0x202730;
			if (!changed) return;
			art.texture = textures[base + i];
			title.text = items[base + i].title;
			title.scale.set(1);
			if (title.width > 568) title.scale.set(568 / title.width);
			meta.text = items[base + i].meta;
		});
		app.render();
	};
});
