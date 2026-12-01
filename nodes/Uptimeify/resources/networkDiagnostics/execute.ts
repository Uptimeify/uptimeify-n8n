import type { IDataObject, IExecuteFunctions, IHttpRequestOptions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { DIAGNOSTICS_BASE_URL, TOOL_DEFINITIONS } from '../../shared/diagnostics';
import type { ResourceExecute } from '../../shared/types';

// The host is fixed (see `DIAGNOSTICS_BASE_URL`), independent of the credential's Base URL. The
// endpoints also answer anonymously, but with the credential's API token they count against the
// organization (60 calls per minute per diagnostic) instead of the caller's IP. So the token goes
// along whenever one is configured; only a credential without a token sends no header. An invalid
// token is answered with 401, never with an anonymous fallback.
/** The token field is required, so this is false only for a token cleared to blank. */
async function hasApiToken(this: IExecuteFunctions): Promise<boolean> {
	const { apiToken } = await this.getCredentials('uptimeifyApi');
	return typeof apiToken === 'string' && apiToken.trim() !== '';
}

export const executeNetworkDiagnostics: ResourceExecute = async function (
	this,
	operation,
	itemIndex,
) {
	const tool = TOOL_DEFINITIONS.find((entry) => entry.value === operation);

	if (tool === undefined) {
		throw new NodeOperationError(this.getNode(), `Unknown diagnostic "${operation}"`, {
			itemIndex,
		});
	}

	const qs: IDataObject = {};

	for (const argument of tool.args) {
		const value = this.getNodeParameter(`${tool.value}_${argument.key}`, itemIndex) as
			| string
			| number;

		if (value === '' || value === 0) {
			if (argument.required) {
				throw new NodeOperationError(
					this.getNode(),
					`"${argument.label}" is required for ${tool.name}`,
					{ itemIndex },
				);
			}

			continue;
		}

		qs[argument.param ?? argument.key] = String(value);
	}

	const options: IHttpRequestOptions = {
		method: 'GET',
		url: `${DIAGNOSTICS_BASE_URL}/${tool.endpoint}`,
		qs,
		headers: { Accept: 'application/json' },
		json: true,
	};

	const response = (
		!(await hasApiToken.call(this))
			? await this.helpers.httpRequest(options)
			: await this.helpers.httpRequestWithAuthentication.call(this, 'uptimeifyApi', options)
	) as unknown;

	if (Array.isArray(response)) return { items: response as IDataObject[] };

	return typeof response === 'object' && response !== null
		? (response as IDataObject)
		: { result: response as string };
};
