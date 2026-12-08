import type { INodeProperties } from 'n8n-workflow';
import { customerLocator, returnAllProperties } from '../../shared/descriptions';

const show = (operation: string) => ({ resource: ['thirdPartyMonitor'], operation: [operation] });

/** Costs the customer money, so it is never on by default. */
const allowPaidQuotaUpgrade: INodeProperties = {
	displayName: 'Allow Paid Quota Upgrade',
	name: 'allowPaidQuotaUpgrade',
	type: 'boolean',
	default: false,
	description:
		'Whether Uptimeify may move the organization to the next, more expensive quota tier when its monitor quota is full and automatic upgrades are switched on. This raises your monthly bill. When off, the request fails instead.',
};

const status: INodeProperties = {
	displayName: 'Status',
	name: 'status',
	type: 'options',
	options: [
		{ name: 'Active', value: 'active' },
		{ name: 'Disabled', value: 'disabled' },
	],
	default: 'active',
	description: 'A disabled monitor does not count against the quota',
};

const providers: INodeProperties = {
	displayName: 'Providers',
	name: 'providers',
	type: 'fixedCollection',
	typeOptions: { multipleValues: true },
	placeholder: 'Add Provider',
	default: {},
	description:
		'The providers to watch, each at most once. An active monitor takes one quota slot per 10 providers (1 to 10 = 1, 11 to 20 = 2).',
	options: [
		{
			displayName: 'Provider',
			name: 'provider',
			values: [
				{
					displayName: 'Alert Statuses',
					name: 'alertStatuses',
					type: 'multiOptions',
					options: [
						{ name: 'Degraded', value: 'degraded' },
						{ name: 'Maintenance', value: 'maintenance' },
						{ name: 'Major Outage', value: 'major_outage' },
						{ name: 'Partial Outage', value: 'partial_outage' },
					],
					default: ['major_outage', 'partial_outage'],
					description: 'Reported statuses that raise an alert',
				},
				{
					displayName: 'Component IDs',
					name: 'componentIds',
					type: 'string',
					default: '',
					placeholder: 'e.g. 12, 15',
					description:
						'Comma-separated component IDs of this provider (GET /api/public/dependencies/{slug}). Empty means the whole provider.',
				},
				{
					displayName: 'Provider Slug',
					name: 'providerSlug',
					type: 'string',
					default: '',
					required: true,
					placeholder: 'e.g. github',
					description: 'Slug of the provider in the status catalog (GET /api/public/dependencies)',
				},
			],
		},
	],
};

export const thirdPartyMonitorDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['thirdPartyMonitor'] } },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a third party monitor' },
			{ name: 'Delete', value: 'delete', action: 'Delete a third party monitor' },
			{ name: 'Get', value: 'get', action: 'Get a third party monitor' },
			{ name: 'Get Many', value: 'getAll', action: 'Get many third party monitors' },
			{ name: 'Update', value: 'update', action: 'Update a third party monitor' },
		],
		default: 'getAll',
	},

	{ ...customerLocator, displayOptions: { show: show('create') } },
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		default: '',
		required: true,
		displayOptions: { show: show('create') },
	},
	{ ...providers, required: true, displayOptions: { show: show('create') } },
	{
		displayName: 'Third-Party Monitor ID',
		name: 'thirdPartyMonitorId',
		type: 'string',
		default: '',
		required: true,
		description: 'Numeric ID or public ID of the monitor',
		displayOptions: {
			show: { resource: ['thirdPartyMonitor'], operation: ['delete', 'get', 'update'] },
		},
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show('create') },
		options: [
			{
				displayName: 'Allow Duplicate',
				name: 'allowDuplicate',
				type: 'boolean',
				default: false,
				description:
					'Whether to create the monitor even if the customer already watches one of these providers in another monitor',
			},
			allowPaidQuotaUpgrade,
			status,
		],
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show('update') },
		options: [
			allowPaidQuotaUpgrade,
			{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			{
				...providers,
				description:
					'Replaces the whole list. Removing a provider resolves its open incident without an all-clear notification.',
			},
			status,
		],
	},

	...returnAllProperties('thirdPartyMonitor', 'getAll'),
];
