import type { ICredentialType, Icon, INodeProperties } from 'n8n-workflow';

// Sign in with Wiro: the person signs in on wiro.ai and picks the Wiro project the node runs models
// in, and that project's wallet pays. The sign-in is Wiro AI's own, on its REST API
// (https://api.wiro.ai/v1/Apps/OAuth), and its token works only for the calls this node makes. The
// client is public: PKCE, no secret. Wiro AI takes two kinds of callback: an n8n Cloud workspace's,
// and a local n8n's at http://localhost or http://127.0.0.1 (any port). Self-hosted n8n at any
// other address signs in with the Wiro AI API credential and a project's API key instead.
export class WiroAiOAuth2Api implements ICredentialType {
	name = 'wiroAiOAuth2Api';

	extends = ['oAuth2Api'];

	displayName = 'Wiro AI OAuth2 API';

	icon: Icon = { light: 'file:wiro.svg', dark: 'file:wiro.dark.svg' };

	documentationUrl = 'https://wiro.ai/docs/n8n-wiro-integration';

	properties: INodeProperties[] = [
		{
			displayName: 'Grant Type',
			name: 'grantType',
			type: 'hidden',
			default: 'pkce',
		},
		{
			displayName: 'Authorization URL',
			name: 'authUrl',
			type: 'hidden',
			default: 'https://api.wiro.ai/v1/Apps/OAuth/Authorize',
		},
		{
			displayName: 'Access Token URL',
			name: 'accessTokenUrl',
			type: 'hidden',
			default: 'https://api.wiro.ai/v1/Apps/OAuth/Token',
		},
		{
			displayName: 'Client ID',
			name: 'clientId',
			type: 'hidden',
			default: 'wiro-n8n',
		},
		{
			displayName: 'Client Secret',
			name: 'clientSecret',
			type: 'hidden',
			typeOptions: { password: true },
			default: '',
		},
		{
			displayName: 'Scope',
			name: 'scope',
			type: 'hidden',
			default: 'apps',
		},
		{
			displayName: 'Auth URI Query Parameters',
			name: 'authQueryParameters',
			type: 'hidden',
			default: '',
		},
		{
			displayName: 'Authentication',
			name: 'authentication',
			type: 'hidden',
			default: 'body',
		},
		{
			displayName:
				"On self-hosted n8n, sign-in with Wiro works only when the OAuth Redirect URL starts with http://localhost or http://127.0.0.1. Otherwise, use the Wiro AI API credential with your project's API key.",
			name: 'notice',
			type: 'notice',
			default: '',
			displayOptions: {
				showOnDeployment: 'hosted',
			},
		},
	];
}
