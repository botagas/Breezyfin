import {runLab} from './home-runtime.mjs';
import {browser} from './shell-browser.mjs';
import {surfaces} from './shell-view.mjs';

runLab({create: browser, renderer: 'lightning-shell', surface: surfaces});
