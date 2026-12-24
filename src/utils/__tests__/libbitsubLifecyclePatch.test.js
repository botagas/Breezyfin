const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {
	getLibbitsubPgsSourceSection,
	patchLibbitsubPgsLifecycle,
	validateLibbitsubRendererChunk
} = require('../../../scripts/subtitle-assets/libbitsubLifecyclePatch.cjs');

const upstreamSource = fs.readFileSync(path.join(path.dirname(require.resolve('libbitsub')), 'ts', 'renderers.js'), 'utf8');
const patchedSource = patchLibbitsubPgsLifecycle(upstreamSource, {version: '1.10.1'}).source;

const createRenderer = ({original = false, idle = true} = {}) => {
	const callbacks = [];
	const load = jest.fn(() => 2);
	const parserConstructor = jest.fn(function Parser() {
		this.load = load;
		this.getTimestamps = () => [0, 1000];
		this.getMetadata = () => ({cueCount: 2});
		this.dispose = jest.fn();
	});
	let source = getLibbitsubPgsSourceSection(patchedSource).text;
	if (original) {
		const methodStart = source.indexOf('    async loadOnMainThread(data) {');
		const methodEnd = source.indexOf('    getWorkerRendererState()', methodStart);
		// The fixture preserves libbitsub 1.10.1's original method after build-time patching (MIT, see THIRD_PARTY_NOTICES.txt).
		const originalMethod = fs.readFileSync(path.join(process.cwd(), 'src/testUtils/fixtures/libbitsubPgsLoadOnMainThread.txt'), 'utf8');
		source = source.slice(0, methodStart) + originalMethod + source.slice(methodEnd);
	}
	class BaseRenderer {
		constructor(options) { this.disposed = false; this.subContent = options.subContent; }
		startInit() {}
		dispose() { this.disposed = true; }
		emitEvent() {}
		setParserMetadata(metadata) { this.parserMetadata = metadata; }
	}
	const schedule = (callback) => { callbacks.push(callback); return callbacks.length; };
	const Renderer = vm.runInNewContext(source.replace('export class PgsRenderer', 'class PgsRenderer') + '\nPgsRenderer;', {
		BaseVideoSubtitleRenderer: BaseRenderer,
		PgsParser: parserConstructor,
		createWorkerState: () => ({useWorker: false, frameCache: new Map(), renderIssues: new Map(), pendingRenders: new Map()}),
		applyCacheLimit: () => {},
		normalizeSubtitleError: (error) => error,
		requestIdleCallback: idle ? schedule : undefined,
		setTimeout: schedule
	});
	const onLoaded = jest.fn();
	const onError = jest.fn();
	const renderer = new Renderer({subContent: new ArrayBuffer(8), onLoaded, onError});
	renderer.yieldToMain = () => Promise.resolve();
	return {renderer, callbacks, load, parserConstructor, onLoaded, onError};
};

const yieldRendererTasks = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('libbitsub PGS lifecycle patch', () => {
	it('reproduces the original idle callback crash after disposal', async () => {
		const view = createRenderer({original: true});
		view.renderer.loadOnMainThread(new Uint8Array(8));
		await yieldRendererTasks();
		view.renderer.dispose();
		expect(() => view.callbacks.shift()()).toThrow(/null.*load/);
	});
	it.each([true, false])('settles canceled loading without parsing or publishing success (idle: %s)', async (idle) => {
		const view = createRenderer({idle});
		const loading = view.renderer.loadSubtitles();
		await yieldRendererTasks();
		view.renderer.dispose();
		expect(() => view.callbacks.shift()()).not.toThrow();
		await loading;
		expect(view.load).not.toHaveBeenCalled();
		expect(view.onLoaded).not.toHaveBeenCalled();
		expect(view.onError).not.toHaveBeenCalled();
		expect(view.renderer.isLoaded).not.toBe(true);
	});
	it('does not create a parser when disposal happens during the initial yield', async () => {
		const view = createRenderer();
		const loading = view.renderer.loadSubtitles();
		view.renderer.dispose();
		await loading;
		expect(view.parserConstructor).not.toHaveBeenCalled();
		expect(view.callbacks).toHaveLength(0);
		expect(view.onLoaded).not.toHaveBeenCalled();
	});
	it('keeps normal PGS parsing and loaded notification intact', async () => {
		const view = createRenderer();
		const loading = view.renderer.loadSubtitles();
		await yieldRendererTasks();
		view.callbacks.shift()();
		await loading;
		expect(view.load).toHaveBeenCalledTimes(1);
		expect(view.onLoaded).toHaveBeenCalledTimes(1);
		expect(view.renderer.isLoaded).toBe(true);
	});
	it('routes scheduled parser exceptions through the loader promise', async () => {
		const view = createRenderer();
		view.load.mockImplementation(() => { throw new Error('invalid PGS'); });
		const loading = view.renderer.loadSubtitles();
		await yieldRendererTasks();
		expect(() => view.callbacks.shift()()).not.toThrow();
		await loading;
		expect(view.onError).toHaveBeenCalledWith(expect.objectContaining({message: 'invalid PGS'}));
		expect(view.onLoaded).not.toHaveBeenCalled();
	});
	it('validates an already patched source and rejects version or source drift', () => {
		expect(patchLibbitsubPgsLifecycle(patchedSource, {version: '1.10.1'})).toEqual({source: patchedSource, patched: false});
		expect(() => patchLibbitsubPgsLifecycle(patchedSource, {version: '1.10.2'})).toThrow(/Unsupported/);
		expect(() => patchLibbitsubPgsLifecycle(patchedSource.replace('class PgsRenderer', 'class ChangedPgsRenderer'), {version: '1.10.1'})).toThrow(/boundaries/);
		expect(() => patchLibbitsubPgsLifecycle(patchedSource.replace('if (this.disposed) return;', 'if (false) return;'), {version: '1.10.1'})).toThrow(/Unrecognized/);
	});
	it('rejects a packaged chunk that retains the unsafe parser dereference', () => {
		expect(() => validateLibbitsubRendererChunk('this.pgsParser.load(data)')).toThrow(/safe PGS/);
		expect(() => validateLibbitsubRendererChunk('this.pgsParser = parser; parser.load(data)')).not.toThrow();
	});
});
