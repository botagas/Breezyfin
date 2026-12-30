import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';

// Use the same Less compiler and DOM implementation as the Enact toolchain.
const localRequire = createRequire(import.meta.url);
const cli = createRequire(localRequire.resolve('@enact/cli/package.json'));
const {JSDOM} = cli('jsdom');
const less = cli('less');

export async function cardFixture(t, component, markup, tokens = {}) {
	const filename = fileURLToPath(new URL(`../../src/components/${component}.module.less`, import.meta.url));
	let {css} = await less.render(await readFile(filename, 'utf8'), {filename});
	// jsdom does not resolve custom properties in computed backgrounds and borders.
	for (const [name, value] of Object.entries(tokens)) css = css.replaceAll(`var(--bf-theme-${name})`, value);
	const {window: browser} = new JSDOM(markup);
	t.after(() => browser.close());
	const {document: doc} = browser;
	doc.head.appendChild(doc.createElement('style')).textContent = css.replace(/:global\(([^)]+)\)/g, '$1');
	const card = doc.querySelector('.card');
	return {browser, doc, card, image: card.firstElementChild};
}
