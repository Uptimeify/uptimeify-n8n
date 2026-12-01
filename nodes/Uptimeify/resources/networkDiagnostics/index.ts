import type { INodeProperties } from 'n8n-workflow';
import { TOOL_DEFINITIONS } from '../../shared/diagnostics';

function buildArgumentProperties(): INodeProperties[] {
	const properties: INodeProperties[] = [];

	for (const tool of TOOL_DEFINITIONS) {
		for (const argument of tool.args) {
			properties.push({
				displayName: argument.label,
				name: `${tool.value}_${argument.key}`,
				type: argument.kind,
				default: argument.kind === 'number' ? 0 : '',
				required: argument.required,
				placeholder: argument.placeholder,
				displayOptions: { show: { resource: ['networkDiagnostics'], operation: [tool.value] } },
			});
		}
	}

	return properties;
}

export const networkDiagnosticsDescription: INodeProperties[] = [
	{
		displayName:
			"Network Diagnostics requests go to Uptimeify's diagnostics API on uptimeify.io with the API token from the credential, so they count against your organization's limit (60 calls per minute per diagnostic) instead of your IP. The credential's Base URL is not used here.",
		name: 'networkDiagnosticsNotice',
		type: 'notice',
		default: '',
		displayOptions: { show: { resource: ['networkDiagnostics'] } },
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['networkDiagnostics'] } },
		options: TOOL_DEFINITIONS.map((tool) => ({
			name: tool.name,
			value: tool.value,
			description: tool.description,
			action: tool.action ?? tool.description,
		})),
		default: 'website_status',
	},
	...buildArgumentProperties(),
];
