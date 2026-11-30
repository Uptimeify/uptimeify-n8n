import type { INodeProperties } from 'n8n-workflow';
import { returnAllProperties, teamLocator } from '../../shared/descriptions';
import { IM_SEVERITY_OPTIONS } from '../../shared/im';

const show = (operation: string) => ({ resource: ['imRoutingRule'], operation: [operation] });
const showMany = (operations: string[]) => ({
	resource: ['imRoutingRule'],
	operation: operations,
});

const SEVERITY_OVERRIDE: INodeProperties = {
	displayName: 'Severity Override',
	name: 'severityOverride',
	type: 'options',
	options: [{ name: 'Keep Mapped Severity', value: '' }, ...IM_SEVERITY_OPTIONS],
	default: '',
};

const PRIORITY: INodeProperties = {
	displayName: 'Priority',
	name: 'priority',
	type: 'number',
	typeOptions: { minValue: 0 },
	default: 100,
	description: 'Lower runs first',
};

/** The `match` object. Every condition left out matches everything. */
const MATCH: INodeProperties = {
	displayName: 'Match',
	name: 'match',
	type: 'collection',
	placeholder: 'Add Condition',
	default: {},
	description: 'Conditions an alert has to meet. No condition means the rule catches everything.',
	options: [
		{
			displayName: 'Customer IDs',
			name: 'customerIds',
			type: 'string',
			default: '',
			placeholder: 'e.g. 12,14',
			description: 'Comma-separated numeric customer IDs',
		},
		{
			displayName: 'Monitor IDs',
			name: 'monitorIds',
			type: 'string',
			default: '',
			placeholder: 'e.g. 101,102',
			description: 'Comma-separated numeric IDs of monitors of any type',
		},
		{
			displayName: 'Severity',
			name: 'severity',
			type: 'multiOptions',
			options: IM_SEVERITY_OPTIONS,
			default: [],
		},
		{
			displayName: 'Source IDs',
			name: 'sourceIds',
			type: 'string',
			default: '',
			placeholder: 'e.g. 2,5',
			description: 'Comma-separated alert source IDs',
		},
		{
			displayName: 'Tags',
			name: 'tags',
			type: 'string',
			default: '',
			placeholder: 'e.g. database,eu-west',
			description: 'Comma-separated tags',
		},
	],
};

export const imRoutingRuleDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		description:
			'Requires an organization-wide API token and an organization with Incident Management enabled',
		displayOptions: { show: { resource: ['imRoutingRule'] } },
		options: [
			{ name: 'Create', value: 'create', action: 'Create a routing rule' },
			{ name: 'Delete', value: 'delete', action: 'Delete a routing rule' },
			{ name: 'Get', value: 'get', action: 'Get a routing rule' },
			{ name: 'Get Many', value: 'getAll', action: 'Get many routing rules' },
			{ name: 'Update', value: 'update', action: 'Update a routing rule' },
		],
		default: 'getAll',
	},
	{
		...teamLocator,
		description: 'The team that receives matching incidents',
		displayOptions: { show: show('create') },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show('create') },
		options: [MATCH, PRIORITY, SEVERITY_OVERRIDE],
	},
	{
		displayName: 'Rule ID',
		name: 'ruleId',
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
		options: [
			{
				...MATCH,
				description:
					'Replaces the stored conditions. No condition means the rule catches everything.',
			},
			PRIORITY,
			SEVERITY_OVERRIDE,
			{
				displayName: 'Team ID',
				name: 'teamId',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 1,
				description: 'The team that receives matching incidents',
			},
		],
	},
	...returnAllProperties('imRoutingRule', 'getAll'),
];
