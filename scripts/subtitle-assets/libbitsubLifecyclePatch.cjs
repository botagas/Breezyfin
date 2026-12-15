const {createHash} = require('crypto');

const SUPPORTED_VERSION = '1.10.1';
const ORIGINAL_HASH = '3566598595eb92ff8024c02f49e5a410c66193a87d2332a75dbcb1dd8d8cb3ac';
const PATCHED_HASH = 'b76ec1377578e2038dcc0cae36c412d12698c9e3ee99975ec0e658ebbadeddf0';
const PGS_START = 'export class PgsRenderer extends BaseVideoSubtitleRenderer {';
const PGS_END = 'export class VobSubRenderer extends BaseVideoSubtitleRenderer {';

const hash = (text) => createHash('sha256').update(text).digest('hex');

const getLibbitsubPgsSourceSection = (source) => {
	const start = source.indexOf(PGS_START);
	const end = source.indexOf(PGS_END, start);
	if (start < 0 || end <= start) throw new Error('Unrecognized libbitsub PGS source boundaries.');
	return {start, end, text: source.slice(start, end)};
};

const replaceOnce = (source, before, after) => {
	if (source.split(before).length !== 2) throw new Error('Unexpected libbitsub PGS lifecycle source shape.');
	return source.replace(before, after);
};

const patchLibbitsubPgsLifecycle = (source, {version} = {}) => {
	if (version !== SUPPORTED_VERSION) throw new Error(`Unsupported libbitsub lifecycle patch version: ${version}`);
	const section = getLibbitsubPgsSourceSection(source);
	const currentHash = hash(section.text);
	if (currentHash === PATCHED_HASH) return {source, patched: false};
	if (currentHash !== ORIGINAL_HASH) throw new Error('Unrecognized libbitsub PGS lifecycle source; review before packaging.');
	let patched = section.text;
	const checks = [
		['    async loadSubtitles() {\n        try {', '    async loadSubtitles() {\n        try {\n            if (this.disposed) return;'],
		['            let data = new Uint8Array(arrayBuffer);', '            if (this.disposed) return;\n            let data = new Uint8Array(arrayBuffer);'],
		['                    await getOrCreateWorker();', '                    await getOrCreateWorker();\n                    if (this.disposed) return;'],
		["                    if (loadResponse.type === 'pgsLoaded') {", "                    if (this.disposed) return;\n                    if (loadResponse.type === 'pgsLoaded') {"],
		['                catch (workerError) {', '                catch (workerError) {\n                    if (this.disposed) return;'],
		['            await this.loadOnMainThread(data);\n            this.onLoaded?.();', '            await this.loadOnMainThread(data);\n            if (!this.disposed) this.onLoaded?.();'],
		["        catch (error) {\n            const resolvedError", "        catch (error) {\n            if (this.disposed) return;\n            const resolvedError"],
		['        await this.yieldToMain();\n        this.pgsParser = new PgsParser', '        await this.yieldToMain();\n        if (this.disposed) return;\n        const parser = this.pgsParser = new PgsParser']
	];
	for (const [before, after] of checks) patched = replaceOnce(patched, before, after);
	const methodStart = patched.indexOf('    async loadOnMainThread(data) {');
	const methodEnd = patched.indexOf('    getWorkerRendererState()', methodStart);
	let method = patched.slice(methodStart, methodEnd);
	method = replaceOnce(method, 'await new Promise((resolve) => {', 'await new Promise((resolve, reject) => {');
	method = replaceOnce(method, '            scheduleTask(() => {', `            scheduleTask(() => {
                if (this.disposed || this.pgsParser !== parser) {
                    resolve();
                    return;
                }
                try {`);
	method = method.replace(/this\.pgsParser\.(load|getTimestamps|getMetadata)\(/gu, 'parser.$1(');
	method = replaceOnce(method, '                resolve();\n            });', `                resolve();
                } catch (error) {
                    reject(error);
                }
            });`);
	patched = patched.slice(0, methodStart) + method + patched.slice(methodEnd);
	if (hash(patched) !== PATCHED_HASH) throw new Error('libbitsub PGS lifecycle patch output failed validation.');
	return {source: source.slice(0, section.start) + patched + source.slice(section.end), patched: true};
};

const validateLibbitsubRendererChunk = (source) => {
	if (!/\.pgsParser\b/u.test(source) || /\.pgsParser\s*\.load\s*\(/u.test(source)) {
		throw new Error('Packaged libbitsub chunk lacks the safe PGS parser lifecycle.');
	}
};

module.exports = {getLibbitsubPgsSourceSection, patchLibbitsubPgsLifecycle, validateLibbitsubRendererChunk};
