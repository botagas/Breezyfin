import {mount} from './app.mjs';
import {textureTracker} from './textures.mjs';
import {launch} from './view.mjs';

const textures = textureTracker();
launch(view => mount(view, textures, {
	renderer: 'lightning',
	setMargin: margin => view.$settings.set('viewportMargin', margin)
}), textures);
