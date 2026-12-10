import type { INodeProperties } from 'n8n-workflow';
import { returnAllProperties } from '../../shared/descriptions';

const monitorId: INodeProperties = {
	displayName: 'CVE Monitor ID',
	name: 'cveMonitorId',
	type: 'string',
	default: '',
	required: true,
	description: 'Numeric ID or public ID of the CVE monitor',
	displayOptions: { show: { resource: ['cveFinding'] } },
};

export const cveFindingDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['cveFinding'] } },
		options: [
			{ name: 'Get Many', value: 'getAll', action: 'Get many CVE findings' },
			{ name: 'Update', value: 'update', action: 'Update a CVE finding' },
		],
		default: 'getAll',
	},
	monitorId,
	{
		displayName: 'Finding ID',
		name: 'findingId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: { show: { resource: ['cveFinding'], operation: ['update'] } },
	},
	{
		displayName: 'State',
		name: 'state',
		type: 'options',
		options: [
			{ name: 'Not Affected', value: 'not_affected' },
			{ name: 'Open', value: 'open' },
			{ name: 'Patched', value: 'patched' },
		],
		default: 'patched',
		required: true,
		description: 'A withdrawn finding is set by the source only and cannot be changed',
		displayOptions: { show: { resource: ['cveFinding'], operation: ['update'] } },
	},
	...returnAllProperties('cveFinding', 'getAll'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: { resource: ['cveFinding'], operation: ['getAll'] } },
		options: [
			{
				displayName: 'Severities',
				name: 'severities',
				type: 'multiOptions',
				options: [
					{ name: 'Critical', value: 'critical' },
					{ name: 'High', value: 'high' },
					{ name: 'Low', value: 'low' },
					{ name: 'Medium', value: 'medium' },
					{ name: 'Unknown', value: 'unknown' },
				],
				default: [],
				description: 'Empty means all severities',
			},
			{
				displayName: 'States',
				name: 'states',
				type: 'multiOptions',
				options: [
					{ name: 'Not Affected', value: 'not_affected' },
					{ name: 'Open', value: 'open' },
					{ name: 'Patched', value: 'patched' },
					{ name: 'Withdrawn', value: 'withdrawn' },
				],
				default: ['open'],
				description: 'Empty means the API default (open only)',
			},
		],
	},
];
