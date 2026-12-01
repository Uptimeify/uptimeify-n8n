import type { IDataObject } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { DIAGNOSTICS_BASE_URL, TOOL_DEFINITIONS } from '../../shared/diagnostics';
import type { ResourceExecute } from '../../shared/types';

// Deliberately unauthenticated: the diagnostics endpoints are public and credential-free, and
// `DIAGNOSTICS_BASE_URL` is a fixed host (see the comment on it in `shared/diagnostics.ts`) - not
// derived from the node's credential, so this uses the plain `httpRequest` helper rather than the
// authenticated transport helper the other resources use, and ignores the credential's Base URL.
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

	const response = (await this.helpers.httpRequest({
		method: 'GET',
		url: `${DIAGNOSTICS_BASE_URL}/${tool.endpoint}`,
		qs,
		headers: { Accept: 'application/json' },
		json: true,
	})) as unknown;

	if (Array.isArray(response)) return { items: response as IDataObject[] };

	return typeof response === 'object' && response !== null
		? (response as IDataObject)
		: { result: response as string };
};
