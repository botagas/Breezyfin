import {mount} from './app.mjs';
import {domView} from './dom-view.mjs';
import {textureTracker} from './textures.mjs';

const textures = textureTracker();
mount(domView(textures), textures, {renderer: 'dom'});
