import {mount} from './app.mjs';
import {domView} from './dom-view.mjs';
import {posterLayer} from './poster-layer.mjs';
import {textureTracker} from './textures.mjs';

const textures = textureTracker();
const view = domView(textures, {createLayer: posterLayer, layerCards: true});
mount(view, textures, {renderer: 'webgl2'});
