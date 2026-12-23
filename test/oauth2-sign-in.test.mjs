// The node signs in to Wiro AI two ways: a project's API key (Wiro AI API) or a sign-in with a Wiro
// account (Wiro AI OAuth2 API: n8n Cloud, or n8n at localhost). The Authentication field picks one, and a saved
// workflow without the field keeps the API key. A signed-in request names the node to Wiro AI as
// wiro-n8n/node/<version>. The tests run before the build, so the TypeScript sources are
// transpiled here with the compiler the build uses.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('..', import.meta.url));
const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

/** A TypeScript file of the package as a CommonJS module; its relative imports load the same way. */
function load(file, cache = new Map()) {
	if (cache.has(file)) return cache.get(file).exports;
	const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
		compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
	});
	const module = { exports: {} };
	cache.set(file, module);
	const requireFromFile = createRequire(file);
	const localRequire = (request) =>
		request.startsWith('.') ? load(join(dirname(file), `${request}.ts`), cache) : requireFromFile(request);
	new Function('module', 'exports', 'require', outputText)(module, module.exports, localRequire);
	return module.exports;
}

const { NODE_VERSION, credentialTypeOf, wiroRequest } = load(join(root, 'nodes/Wiro/GenericFunctions.ts'));
const { Wiro } = load(join(root, 'nodes/Wiro/Wiro.node.ts'));
const { WiroAiApi } = load(join(root, 'credentials/WiroAiApi.credentials.ts'));
const { WiroAiOAuth2Api } = load(join(root, 'credentials/WiroAiOAuth2Api.credentials.ts'));

const node = { id: 'wiro', name: 'Wiro AI', type: 'wiroAi', typeVersion: 1, position: [0, 0], parameters: {} };

/** A run's context: getNodeParameter(name, itemIndex, fallback). `authentication` unset is a saved workflow. */
function runContext(authentication, calls) {
	return {
		getNode: () => node,
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name, itemIndex, fallback) => {
			assert.equal(itemIndex, 0);
			return name === 'authentication' && authentication !== undefined ? authentication : fallback;
		},
		helpers: {
			httpRequestWithAuthentication: async (credentialType, options) => {
				calls.push({ credentialType, options });
				return { result: true, tool: [] };
			},
		},
	};
}

/** A model list's or a model's inputs' context: getNodeParameter(name, fallback), no item. */
function listContext(authentication, calls) {
	return {
		getNode: () => node,
		getNodeParameter: (name, fallback) =>
			name === 'authentication' && authentication !== undefined ? authentication : fallback,
		helpers: {
			httpRequestWithAuthentication: async (credentialType, options) => {
				calls.push({ credentialType, options });
				return { result: true, tool: [] };
			},
		},
	};
}

test('the version a signed-in request names is the package version', () => {
	assert.equal(NODE_VERSION, packageJson.version);
});

test('a run with OAuth2 calls Wiro with the sign-in and names the node', async () => {
	const calls = [];
	await wiroRequest.call(runContext('oAuth2', calls), '/Run/pruna/p-image', { prompt: 'a cat' });
	assert.equal(calls.length, 1);
	assert.equal(calls[0].credentialType, 'wiroAiOAuth2Api');
	assert.deepEqual(calls[0].options, {
		method: 'POST',
		url: 'https://api.wiro.ai/v1/Run/pruna/p-image',
		body: { prompt: 'a cat' },
		json: true,
		headers: { 'x-wiro-client': `wiro-n8n/node/${packageJson.version}` },
	});
});

test('a run with the API key, and a saved workflow without the field, call Wiro with the key as before', async () => {
	for (const authentication of ['apiKey', undefined]) {
		const calls = [];
		await wiroRequest.call(runContext(authentication, calls), '/Task/Detail', { tasktoken: 't' });
		assert.equal(calls[0].credentialType, 'wiroAiApi', String(authentication));
		assert.deepEqual(calls[0].options, {
			method: 'POST',
			url: 'https://api.wiro.ai/v1/Task/Detail',
			body: { tasktoken: 't' },
			json: true,
		});
	}
});

test('the model list and the model inputs read the field without an item', async () => {
	for (const [authentication, credentialType] of [
		['oAuth2', 'wiroAiOAuth2Api'],
		['apiKey', 'wiroAiApi'],
		[undefined, 'wiroAiApi'],
	]) {
		const calls = [];
		assert.equal(credentialTypeOf.call(listContext(authentication, calls)), credentialType);
		await wiroRequest.call(listContext(authentication, calls), '/Tool/List', { limit: '50' });
		assert.equal(calls[0].credentialType, credentialType);
	}
});

test('the node offers both credentials, one at a time, with the API key by default', () => {
	const { description } = new Wiro();
	const authentication = description.properties.find((property) => property.name === 'authentication');
	assert.equal(description.properties[0], authentication);
	assert.equal(authentication.default, 'apiKey');
	assert.deepEqual(
		authentication.options.map((option) => option.value),
		['apiKey', 'oAuth2'],
	);
	assert.deepEqual(
		description.credentials.map((credential) => [credential.name, credential.required, credential.displayOptions.show.authentication]),
		[
			['wiroAiApi', true, ['apiKey']],
			['wiroAiOAuth2Api', true, ['oAuth2']],
		],
	);
	// Self-hosted n8n gets a note that the sign-in works there only at localhost; n8n Cloud does not.
	const notice = description.properties.find((property) => property.name === 'oAuth2Notice');
	assert.equal(notice.type, 'notice');
	assert.deepEqual(notice.displayOptions, { show: { authentication: ['oAuth2'] }, hideOnCloud: true });
});

test("the OAuth2 credential signs in at Wiro AI's own door with PKCE and no secret", () => {
	const credential = new WiroAiOAuth2Api();
	assert.equal(credential.name, 'wiroAiOAuth2Api');
	assert.deepEqual(credential.extends, ['oAuth2Api']);
	const values = Object.fromEntries(credential.properties.filter((p) => p.type === 'hidden').map((p) => [p.name, p.default]));
	assert.deepEqual(values, {
		grantType: 'pkce',
		authUrl: 'https://api.wiro.ai/v1/Apps/OAuth/Authorize',
		accessTokenUrl: 'https://api.wiro.ai/v1/Apps/OAuth/Token',
		clientId: 'wiro-n8n',
		clientSecret: '',
		scope: 'apps',
		authQueryParameters: '',
		authentication: 'body',
	});
	// Every field but the self-hosted note is fixed: the person only signs in.
	assert.deepEqual(
		credential.properties.filter((p) => p.type !== 'hidden').map((p) => [p.name, p.type, p.displayOptions]),
		[['notice', 'notice', { hideOnCloud: true }]],
	);
});

test('n8n before 2.32.0 can order the fields', () => {
	// It reads every value in displayOptions as a rule and waits for the fields that the rule's keys name.
	// A text value such as showOnDeployment: 'hosted' names the fields 0 to 5, so no run of the node starts.
	for (const properties of [new Wiro().description.properties, new WiroAiApi().properties, new WiroAiOAuth2Api().properties]) {
		const names = new Set(properties.map((property) => property.name));
		for (const { name, displayOptions = {} } of properties) {
			for (const field of Object.values(displayOptions).flatMap((rule) => Object.keys(rule))) {
				assert.ok(names.has(field), `"${name}" waits for a field named "${field}"`);
			}
		}
	}
});

test('package.json registers both credentials', () => {
	assert.deepEqual(packageJson.n8n.credentials, [
		'dist/credentials/WiroAiApi.credentials.js',
		'dist/credentials/WiroAiOAuth2Api.credentials.js',
	]);
});
