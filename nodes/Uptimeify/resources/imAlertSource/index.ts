import type { INodeProperties } from 'n8n-workflow';
import { returnAllProperties, teamLocator } from '../../shared/descriptions';

const show = (operation: string) => ({ resource: ['imAlertSource'], operation: [operation] });
const showMany = (operations: string[]) => ({
	resource: ['imAlertSource'],
	operation: operations,
});

const SOURCE_FIELDS: INodeProperties[] = [
	{
		displayName: 'Auto Resolve',
		name: 'autoResolve',
		type: 'boolean',
		default: true,
		description: 'Whether a resolve event from the source resolves the incident',
	},
	{
		displayName: 'Grouping Window Minutes',
		name: 'groupingWindowMinutes',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
		description: 'Alerts within this window are grouped into one incident. 0 turns grouping off.',
	},
	{
		displayName: 'Payload Mapping (JSON)',
		name: 'payloadMapping',
		type: 'json',
		default: '{}',
		description:
			'How the vendor payload becomes an alert, as described in the API reference. Leave it out to keep the preset mapping.',
	},
];

export const imAlertSourceDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		description:
			'Requires an organization-wide API token and an organization with Incident Management enabled',
		displayOptions: { show: { resource: ['imAlertSource'] } },
		options: [
			{ name: 'Create', value: 'create', action: 'Create an alert source' },
			{ name: 'Delete', value: 'delete', action: 'Delete an alert source' },
			{ name: 'Get', value: 'get', action: 'Get an alert source' },
			{ name: 'Get Many', value: 'getAll', action: 'Get many alert sources' },
			{ name: 'Send Test Alert', value: 'sendTestAlert', action: 'Send a test alert' },
			{ name: 'Update', value: 'update', action: 'Update an alert source' },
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
		...teamLocator,
		description: 'Team that owns incidents from this source',
		displayOptions: { show: show('create') },
	},
	{
		displayName: 'Type',
		name: 'type',
		type: 'string',
		default: 'api',
		required: true,
		description:
			'A preset name (for example zabbix, prometheus or grafana), or api, email or form. The response of a new source carries its ingest token once.',
		displayOptions: { show: show('create') },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show('create') },
		options: SOURCE_FIELDS,
	},
	{
		displayName: 'Source ID',
		name: 'sourceId',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 0,
		required: true,
		displayOptions: { show: showMany(['delete', 'get', 'sendTestAlert', 'update']) },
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
				...SOURCE_FIELDS,
				{ displayName: 'Name', name: 'name', type: 'string', default: '' },
				{
					displayName: 'Snooze Until',
					name: 'snoozeUntil',
					type: 'dateTime',
					default: '',
					description: 'Suppress alerts from this source until this time. Empty ends the snooze.',
				},
				{
					displayName: 'Team ID',
					name: 'teamId',
					type: 'number',
					typeOptions: { minValue: 1 },
					default: 1,
					description: 'Team that owns incidents from this source',
				},
			] as INodeProperties[]
		).sort((a, b) => a.displayName.localeCompare(b.displayName)),
	},
	{
		displayName: 'Payload',
		name: 'payload',
		type: 'json',
		default: '',
		description:
			'Sent through the real ingest path like a vendor webhook. Empty uses the last received payload, else the preset sample.',
		displayOptions: { show: show('sendTestAlert') },
	},
	...returnAllProperties('imAlertSource', 'getAll'),
];
