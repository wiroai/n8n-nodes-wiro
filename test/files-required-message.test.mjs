// Wiro answers a run whose file input was left empty with "Request files [<input>] required"; before
// the Wiro AI release of 2026-12-05 it answered the bare key request-files-required. The node turns
// both into "This model needs a file". The tests run before the build (npm run lint runs them), so
// GenericFunctions.ts is transpiled here with the TypeScript compiler the build uses.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('..', import.meta.url));
const file = join(root, 'nodes/Wiro/GenericFunctions.ts');

function loadGenericFunctions() {
	const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
		compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
	});
	const module = { exports: {} };
	new Function('module', 'exports', 'require', outputText)(module, module.exports, createRequire(file));
	return module.exports;
}

const { wiroRequest } = loadGenericFunctions();

/** The node's context for one request whose answer is `answer`. */
function contextAnswering(answer) {
	return {
		getNode: () => ({ id: 'wiro', name: 'Wiro AI', type: 'wiroAi', typeVersion: 1, position: [0, 0], parameters: {} }),
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name, itemIndex, fallback) => fallback,
		helpers: { httpRequestWithAuthentication: async () => answer },
	};
}

async function refusal(message) {
	const context = contextAnswering({ result: false, errors: [{ code: 120, message }] });
	try {
		await wiroRequest.call(context, '/Run/wiro/image-nsfw-detection', {});
	} catch (error) {
		return error;
	}
	assert.fail('the refusal did not throw');
}

test('a file input left empty reads "This model needs a file" and names the input', async () => {
	const error = await refusal('Request files [inputImage] required');
	assert.equal(error.message, 'This model needs a file');
	assert.equal(error.description, "Fill the model's file input inputImage with a public URL, then run the node again.");
});

test('the bare key Wiro answered before reads the same', async () => {
	const error = await refusal('request-files-required');
	assert.equal(error.message, 'This model needs a file');
	assert.equal(error.description, "Fill the model's file input with a public URL, then run the node again.");
});

test('other refusals keep Wiro\'s own text', async () => {
	const error = await refusal('Request parameter [prompt] required');
	assert.equal(error.message, 'Request parameter [prompt] required');
	assert.equal(error.description, 'Wiro answered: Request parameter [prompt] required');
});
