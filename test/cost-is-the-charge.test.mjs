// costUsd is what the wallet paid. Task/Detail carries the list price in totalcost and the charge in
// chargedcost, which is null until Wiro has written it, a moment after the run ends. The tests run the
// node itself against a stand-in for the API; the TypeScript sources are transpiled here with the
// compiler the build uses, and sleep is replaced so that no test waits.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('..', import.meta.url));
let slept = [];

function load(file, cache = new Map()) {
	if (cache.has(file)) return cache.get(file).exports;
	const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
		compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
	});
	const module = { exports: {} };
	cache.set(file, module);
	const requireFromFile = createRequire(file);
	const localRequire = (request) => {
		if (request.startsWith('.')) return load(join(dirname(file), `${request}.ts`), cache);
		if (request !== 'n8n-workflow') return requireFromFile(request);
		return { ...requireFromFile(request), sleep: async (ms) => void slept.push(ms) };
	};
	new Function('module', 'exports', 'require', outputText)(module, module.exports, localRequire);
	return module.exports;
}

const { Wiro } = load(join(root, 'nodes/Wiro/Wiro.node.ts'));

/** A task that completed at a list price of $0.15. */
function task(fields = {}) {
	return {
		id: '5986221',
		status: 'task_postprocess_end',
		pexit: '0',
		modelslugowner: 'wiro',
		modelslugproject: 'minimax-h3-turbo',
		totalcost: '0.150000000000',
		chargedcost: null,
		elapsedseconds: '6.0000',
		outputs: [{ url: 'https://cdn1.wiro.ai/files/0.mp4' }],
		...fields,
	};
}

const RUN = { resource: 'model', operation: 'run', model: 'wiro/minimax-h3-turbo' };
const GET = { resource: 'task', operation: 'get', taskId: '5986221' };
const WAIT = { resource: 'task', operation: 'wait', taskId: '5986221' };

/**
 * Runs the node once on a model with this discount. Task/Detail plays back `reads` in order, and the last
 * one repeats; an Error is thrown.
 */
async function execute(parameters, reads, discount = 60) {
	slept = [];
	const requests = [];
	let read = 0;
	const context = {
		getNode: () => ({ id: 'wiro', name: 'Wiro AI', type: 'wiro', typeVersion: 1, position: [0, 0], parameters: {} }),
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name, itemIndex, fallback) => parameters[name] ?? fallback,
		continueOnFail: () => false,
		helpers: {
			httpRequestWithAuthentication: async (credentialType, options) => {
				if (options.url.endsWith('/Tool/Detail')) {
					if (discount instanceof Error) throw discount;
					return { result: true, tool: [{ parameters: [], discount }] };
				}
				if (options.url.includes('/Run/')) return { result: true, taskid: '5986221', socketaccesstoken: 'token' };
				requests.push(options);
				const answer = reads[Math.min(read++, reads.length - 1)];
				if (answer instanceof Error) throw answer;
				return { result: true, tasklist: [answer] };
			},
		},
	};
	const [[item]] = await new Wiro().execute.call(context);
	return { json: item.json, requests, slept };
}

for (const [name, parameters, reference] of [
	['Model > Run', RUN, { tasktoken: 'token' }],
	['Task > Wait', WAIT, { taskid: '5986221' }],
	['Task > Get', GET, { taskid: '5986221' }],
]) {
	test(`${name}: costUsd is what the wallet paid, not the list price`, async () => {
		const { json, requests } = await execute(parameters, [task({ chargedcost: '0.060000000000' })]);
		assert.equal(json.costUsd, 0.06);
		assert.equal(requests.length, 1);
	});

	test(`${name}: a charge that is not written yet is read again`, async () => {
		const { json, requests, slept } = await execute(parameters, [task(), task(), task({ chargedcost: '0.06' })]);
		assert.equal(json.costUsd, 0.06);
		assert.equal(json.url, 'https://cdn1.wiro.ai/files/0.mp4');
		assert.deepEqual(slept, [1000, 1000]);
		assert.deepEqual(
			requests.map(({ body, timeout }) => [body, timeout]),
			[
				[reference, undefined],
				[reference, 3000],
				[reference, 3000],
			],
		);
	});

	test(`${name}: without a discount nothing waits for the charge, which is the list price`, async () => {
		const { json, requests, slept } = await execute(parameters, [task()], null);
		assert.equal(json.costUsd, 0.15);
		assert.equal(requests.length, 1);
		assert.deepEqual(slept, []);
	});
}

test('a model that cannot be read may have a discount', async () => {
	const { json } = await execute(GET, [task(), task({ chargedcost: '0.06' })], new Error('timeout of 3000ms exceeded'));
	assert.equal(json.costUsd, 0.06);
});

test('a free run costs 0', async () => {
	const { json, requests } = await execute(RUN, [task({ chargedcost: '0' })]);
	assert.equal(json.costUsd, 0);
	assert.equal(requests.length, 1);
});

test('without a charge after five more reads, costUsd is the list price', async () => {
	const { json, requests } = await execute(RUN, [task()]);
	assert.equal(json.costUsd, 0.15);
	assert.equal(requests.length, 6);
});

test('a read that fails does not lose the result', async () => {
	const lost = new Error('timeout of 3000ms exceeded');
	const recovered = await execute(RUN, [task(), lost, task({ chargedcost: '0.06' })]);
	assert.equal(recovered.json.costUsd, 0.06);
	const never = await execute(RUN, [task(), lost]);
	assert.equal(never.json.status, 'completed');
	assert.equal(never.json.url, 'https://cdn1.wiro.ai/files/0.mp4');
	assert.equal(never.json.costUsd, 0.15);
});

test('a failed or cancelled task costs 0 and is read once', async () => {
	for (const fields of [{ pexit: '1' }, { pexit: '1', chargedcost: '0' }, { status: 'task_cancel', pexit: '' }]) {
		const { json, requests } = await execute(GET, [task(fields)]);
		assert.equal(json.costUsd, 0);
		assert.equal(requests.length, 1);
	}
});

test('a task that has not ended has no costUsd', async () => {
	for (const status of ['task_queue', 'task_start']) {
		const { json, requests } = await execute(GET, [task({ status, pexit: '', totalcost: '0', chargedcost: undefined })]);
		assert.equal('costUsd' in json, false);
		assert.equal(requests.length, 1);
	}
});
