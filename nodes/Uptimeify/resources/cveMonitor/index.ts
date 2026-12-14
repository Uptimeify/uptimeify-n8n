import type { INodeProperties } from 'n8n-workflow';
import {
	allowPaidQuotaUpgrade,
	customerLocator,
	returnAllProperties,
} from '../../shared/descriptions';

const show = (operation: string) => ({ resource: ['cveMonitor'], operation: [operation] });

const SEVERITY_OPTIONS = [
	{ name: 'Critical', value: 'critical' },
	{ name: 'High', value: 'high' },
	{ name: 'Low', value: 'low' },
	{ name: 'Medium', value: 'medium' },
];

const status: INodeProperties = {
	displayName: 'Status',
	name: 'status',
	type: 'options',
	options: [
		{ name: 'Active', value: 'active' },
		{ name: 'Disabled', value: 'disabled' },
	],
	default: 'active',
	description: 'A disabled monitor does not count against the quota and is not evaluated',
};

const managementType: INodeProperties = {
	displayName: 'Management Type',
	name: 'managementType',
	type: 'options',
	options: [
		{ name: 'Managed', value: 'managed' },
		{ name: 'Self Service', value: 'self_service' },
	],
	default: 'self_service',
};

const settingFields: INodeProperties[] = [
	{
		displayName: 'Digest Hour',
		name: 'digestHour',
		type: 'number',
		typeOptions: { minValue: 0, maxValue: 23 },
		default: 8,
		description: 'Hour of the summary mail in the digest time zone',
	},
	{
		displayName: 'Digest Interval',
		name: 'digestInterval',
		type: 'options',
		options: [
			{ name: 'Daily', value: 'daily' },
			{ name: 'Every 12 Hours', value: 'every_12_hours' },
			{ name: 'Every 3 Hours', value: 'every_3_hours' },
			{ name: 'Hourly', value: 'hourly' },
			{ name: 'Immediate', value: 'immediate' },
			{ name: 'Weekly', value: 'weekly' },
		],
		default: 'daily',
		description:
			'How often the summary is sent. Immediate sends every advisory on its own. Hourly, Every 3 Hours and Every 12 Hours only work on an Uptimeify version that supports them; older versions answer 400.',
	},
	{
		displayName: 'Digest Time Zone',
		name: 'digestTimezone',
		type: 'string',
		default: 'Europe/Berlin',
		description: 'IANA time zone for the digest hour',
	},
	{
		displayName: 'Digest Weekday',
		name: 'digestWeekday',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 7 },
		default: 1,
		description: 'Weekday of the weekly summary, 1 = Monday to 7 = Sunday',
	},
	{
		displayName: 'Immediate Minimum Severity',
		name: 'immediateMinSeverity',
		type: 'options',
		options: [
			{ name: 'Critical', value: 'critical' },
			{ name: 'High', value: 'high' },
			{ name: 'Low', value: 'low' },
			{ name: 'Medium', value: 'medium' },
			{ name: 'Send Nothing Right Away', value: 'skip' },
		],
		default: 'critical',
		description: 'Advisories at or above this severity are sent right away, once. Send Nothing Right Away turns it off.',
	},
	{
		displayName: 'Immediate On KEV',
		name: 'immediateOnKev',
		type: 'boolean',
		default: true,
		description:
			'Whether advisories on the CISA list of actively exploited vulnerabilities are sent right away',
	},
	{
		displayName: 'Notify Incident Management',
		name: 'notifyIm',
		type: 'boolean',
		default: false,
		description:
			'Whether every advisory that is sent right away also raises an event in Incident Management',
	},
];

const products: INodeProperties = {
	displayName: 'Products',
	name: 'products',
	type: 'fixedCollection',
	typeOptions: { multipleValues: true },
	placeholder: 'Add Product',
	default: {},
	description:
		'The products to watch. The same product may appear once per branch. An active monitor takes one quota slot per started 10 products (1 to 10 = 1, 11 to 20 = 2).',
	options: [
		{
			displayName: 'Product',
			name: 'product',
			values: [
				{
					displayName: 'Branch',
					name: 'branch',
					type: 'string',
					default: '',
					placeholder: 'e.g. 8.4',
					description:
						'A branch the product offers (see CVE Product > Get Many). Empty means every branch.',
				},
				{
					displayName: 'Minimum Severity',
					name: 'minSeverity',
					type: 'options',
					options: SEVERITY_OPTIONS,
					default: 'high',
					description: 'Lowest severity that is reported for this product',
				},
				{
					displayName: 'Product Slug',
					name: 'productSlug',
					type: 'string',
					default: '',
					required: true,
					placeholder: 'e.g. php',
					description: 'Slug of the product (CVE Product > Get Many)',
				},
				{
					displayName: 'Version (Deprecated)',
					name: 'version',
					type: 'string',
					default: '',
					description:
						'Deprecated, use Versions. Still sent as a single entry of Versions when Versions is empty.',
				},
				{
					displayName: 'Versions',
					name: 'versions',
					type: 'string',
					default: '',
					placeholder: 'e.g. 8.4.3, 8.4.4',
					description:
						'Comma-separated exact versions, at most 20, each at most 50 characters. Applications only, not allowed for distributions. An advisory that affects any of them is reported.',
				},
			],
		},
	],
};

export const cveMonitorDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['cveMonitor'] } },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a CVE monitor' },
			{ name: 'Delete', value: 'delete', action: 'Delete a CVE monitor' },
			{ name: 'Get', value: 'get', action: 'Get a CVE monitor' },
			{ name: 'Get Many', value: 'getAll', action: 'Get many CVE monitors' },
			{ name: 'Update', value: 'update', action: 'Update a CVE monitor' },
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
	{ ...products, required: true, displayOptions: { show: show('create') } },
	{
		displayName: 'CVE Monitor ID',
		name: 'cveMonitorId',
		type: 'string',
		default: '',
		required: true,
		description: 'Numeric ID or public ID of the monitor',
		displayOptions: { show: { resource: ['cveMonitor'], operation: ['delete', 'get', 'update'] } },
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
					'Whether to create the monitor even if the customer already has a CVE monitor with one of these products and branches',
			},
			allowPaidQuotaUpgrade,
			...settingFields,
			managementType,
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
			{
				displayName: 'Customer ID',
				name: 'customerId',
				type: 'string',
				default: '',
				description: 'Numeric ID or public ID of the customer to move the monitor to',
			},
			managementType,
			{ displayName: 'Name', name: 'name', type: 'string', default: '' },
			{
				...products,
				description:
					'Replaces the whole list. Entries that stay keep their findings; removed entries lose theirs without a notification.',
			},
			...settingFields,
			status,
		],
	},

	...returnAllProperties('cveMonitor', 'getAll'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: show('getAll') },
		options: [
			{
				displayName: 'Product Slug',
				name: 'productSlug',
				type: 'string',
				default: '',
				description: 'Only monitors that contain this product',
			},
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				description: 'Monitor name or the name of one of its products',
			},
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'Active', value: 'active' },
					{ name: 'Disabled', value: 'disabled' },
				],
				default: [],
				description: 'Empty means both',
			},
		],
	},
];
