import type { INodeProperties } from 'n8n-workflow';
import { returnAllProperties } from '../../shared/descriptions';

const show = (operation: string) => ({ resource: ['imService'], operation: [operation] });
const showMany = (operations: string[]) => ({ resource: ['imService'], operation: operations });

const CRITICALITY_OPTIONS = [
	{ name: 'Critical', value: 'critical' },
	{ name: 'High', value: 'high' },
	{ name: 'Low', value: 'low' },
	{ name: 'Medium', value: 'medium' },
];

const SERVICE_FIELDS: INodeProperties[] = [
	{
		displayName: 'Criticality',
		name: 'criticality',
		type: 'options',
		options: CRITICALITY_OPTIONS,
		default: 'medium',
	},
	{
		displayName: 'Description',
		name: 'description',
		type: 'string',
		default: '',
		description: 'At most 2,000 characters. Empty clears it.',
	},
	{
		displayName: 'Monitors',
		name: 'monitors',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Monitor',
		default: {},
		description: 'Replaces the whole set. Every monitor has to belong to your organization.',
		options: [
			{
				displayName: 'Monitor',
				name: 'monitor',
				values: [
					{
						displayName: 'Monitor Type',
						name: 'monitorType',
						type: 'options',
						options: [
							{ name: 'DNS', value: 'dns' },
							{ name: 'FTP', value: 'ftp' },
							{ name: 'ICMP', value: 'icmp' },
							{ name: 'IMAP/POP', value: 'imap_pop' },
							{ name: 'SMTP', value: 'smtp' },
							{ name: 'SSH', value: 'ssh' },
							{ name: 'TCP', value: 'tcp' },
							{ name: 'Website', value: 'website' },
						],
						default: 'website',
						description: 'Website also covers heartbeat and browser monitors',
					},
					{
						displayName: 'Monitor ID',
						name: 'monitorId',
						type: 'number',
						typeOptions: { minValue: 1 },
						default: 0,
						description: 'Numeric ID of the monitor within its type',
					},
				],
			},
		],
	},
	{
		displayName: 'Owner Team ID',
		name: 'ownerTeamId',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
		description: 'Responsible team. 0 clears it.',
	},
];

export const imServiceDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		description:
			'Requires an organization-wide API token and an organization with Incident Management enabled',
		displayOptions: { show: { resource: ['imService'] } },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a service' },
			{ name: 'Delete', value: 'delete', action: 'Delete a service' },
			{ name: 'Get', value: 'get', action: 'Get a service' },
			{ name: 'Get Many', value: 'getAll', action: 'Get many services' },
			{ name: 'Update', value: 'update', action: 'Update a service' },
		],
		default: 'getAll',
	},
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		default: '',
		required: true,
		description: 'Unique per organization regardless of case, at most 200 characters',
		displayOptions: { show: show('create') },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show('create') },
		options: SERVICE_FIELDS,
	},
	{
		displayName: 'Service ID',
		name: 'serviceId',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 0,
		required: true,
		displayOptions: { show: showMany(['delete', 'get', 'update']) },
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
				...SERVICE_FIELDS,
				{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			] as INodeProperties[]
		).sort((a, b) => a.displayName.localeCompare(b.displayName)),
	},
	...returnAllProperties('imService', 'getAll'),
];
