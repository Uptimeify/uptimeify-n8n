import type { INodeProperties } from 'n8n-workflow';
import { returnAllProperties } from '../../shared/descriptions';
import { IM_SEVERITY_OPTIONS } from '../../shared/im';

const show = (operation: string) => ({
	resource: ['imOutboundIntegration'],
	operation: [operation],
});
const showMany = (operations: string[]) => ({
	resource: ['imOutboundIntegration'],
	operation: operations,
});

/** Types whose only required config value is `webhookUrl`. */
export const WEBHOOK_URL_TYPES = [
	'discord',
	'googlechat',
	'mattermost',
	'slack',
	'teams',
	'webhook',
];

export const IM_OUTBOUND_EVENT_OPTIONS = [
	{ name: 'Acknowledged', value: 'acknowledged' },
	{ name: 'Comment', value: 'comment' },
	{ name: 'Incident Created', value: 'incident_created' },
	{ name: 'Resolved', value: 'resolved' },
	{ name: 'Severity Changed', value: 'severity_changed' },
	{ name: 'Status Changed', value: 'status_changed' },
];

const SHARED_FIELDS: INodeProperties[] = [
	{
		displayName: 'Active',
		name: 'isActive',
		type: 'boolean',
		default: true,
		description: 'Whether the integration delivers. Off pauses it.',
	},
	{
		displayName: 'Bearer Token',
		name: 'bearerToken',
		type: 'string',
		typeOptions: { password: true },
		default: '',
		description: 'Webhook only: sent as Authorization: Bearer',
	},
	{
		displayName: 'Config (JSON)',
		name: 'configJson',
		type: 'json',
		default: '{}',
		description:
			'Further config values of the type, e.g. for Jira {"email", "apiToken", "baseUrl", "projectKey"}. See the outbound integrations page of the API reference for the keys each type requires.',
	},
	{
		displayName: 'Events',
		name: 'eventKinds',
		type: 'multiOptions',
		options: IM_OUTBOUND_EVENT_OPTIONS,
		default: [],
		description:
			'Which incident events are delivered. Empty means all of them (Jira: Incident Created).',
	},
	{
		displayName: 'Filter Severities',
		name: 'severities',
		type: 'multiOptions',
		options: IM_SEVERITY_OPTIONS,
		default: [],
		description: 'Only incidents of these severities. Empty means all.',
	},
	{
		displayName: 'Filter Team IDs',
		name: 'filterTeams',
		type: 'string',
		default: '',
		placeholder: 'e.g. 3,5',
		description: 'Comma-separated IDs; only incidents of these teams are delivered',
	},
	{
		displayName: 'Signing Secret',
		name: 'signingSecret',
		type: 'string',
		typeOptions: { password: true },
		default: '',
		description:
			'Webhook only, at least 16 characters. Every delivery then carries X-Webhook-Signature, the hex HMAC-SHA256 of the raw body.',
	},
	{
		displayName: 'Team ID',
		name: 'teamId',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
		description: 'Owning team. 0 means organization-wide.',
	},
	{
		displayName: 'Webhook URL',
		name: 'webhookUrl',
		type: 'string',
		default: '',
		description: 'Slack, Teams, Discord, Mattermost, Google Chat and webhook',
	},
];

export const imOutboundIntegrationDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		description:
			'Requires an organization-wide API token and an organization with Incident Management enabled',
		displayOptions: { show: { resource: ['imOutboundIntegration'] } },
		options: [
			{ name: 'Create', value: 'create', action: 'Create an outbound integration' },
			{ name: 'Delete', value: 'delete', action: 'Delete an outbound integration' },
			{ name: 'Get', value: 'get', action: 'Get an outbound integration' },
			{
				name: 'Get Delivery History',
				value: 'getHistory',
				action: 'Get the delivery history of an outbound integration',
			},
			{ name: 'Get Many', value: 'getAll', action: 'Get many outbound integrations' },
			{ name: 'Retry Delivery', value: 'retryDelivery', action: 'Retry a delivery' },
			{ name: 'Update', value: 'update', action: 'Update an outbound integration' },
		],
		default: 'getAll',
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		default: '',
		required: true,
		description: 'At most 200 characters',
		displayOptions: { show: show('create') },
	},
	{
		displayName: 'Type',
		name: 'type',
		type: 'options',
		options: [
			{ name: 'Autotask', value: 'autotask' },
			{ name: 'ConnectWise', value: 'connectwise' },
			{ name: 'Discord', value: 'discord' },
			{ name: 'Google Chat', value: 'googlechat' },
			{ name: 'HaloPSA', value: 'halopsa' },
			{ name: 'Jira', value: 'jira' },
			{ name: 'Linear', value: 'linear' },
			{ name: 'Mattermost', value: 'mattermost' },
			{ name: 'Microsoft Teams', value: 'teams' },
			{ name: 'Opsgenie', value: 'opsgenie' },
			{ name: 'PagerDuty', value: 'pagerduty_v2' },
			{ name: 'Slack (App)', value: 'slack_app' },
			{ name: 'Slack (Incoming Webhook)', value: 'slack' },
			{ name: 'TOPdesk', value: 'topdesk' },
			{ name: 'Webhook', value: 'webhook' },
			{ name: 'Zammad', value: 'zammad' },
			{ name: 'Zendesk', value: 'zendesk' },
		],
		default: 'webhook',
		required: true,
		displayOptions: { show: show('create') },
	},
	{
		displayName: 'Webhook URL',
		name: 'webhookUrl',
		type: 'string',
		default: '',
		required: true,
		displayOptions: {
			show: { ...show('create'), type: WEBHOOK_URL_TYPES },
		},
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show('create') },
		options: SHARED_FIELDS.filter((field) => field.name !== 'webhookUrl'),
	},
	{
		displayName: 'Integration ID',
		name: 'integrationId',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 0,
		required: true,
		displayOptions: { show: showMany(['delete', 'get', 'getHistory', 'retryDelivery', 'update']) },
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show('update') },
		options: (
			[
				...SHARED_FIELDS,
				{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			] as INodeProperties[]
		).sort((a, b) => a.displayName.localeCompare(b.displayName)),
	},
	{
		displayName: 'Delivery ID',
		name: 'deliveryId',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 0,
		required: true,
		description:
			'A delivery from the history of this integration. Resends the current incident state.',
		displayOptions: { show: show('retryDelivery') },
	},
	...returnAllProperties('imOutboundIntegration', 'getAll'),
	...returnAllProperties('imOutboundIntegration', 'getHistory'),
];
