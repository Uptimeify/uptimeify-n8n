import type { INodeProperties } from 'n8n-workflow';
import { teamLocator } from '../../shared/descriptions';

const show = (operation: string) => ({ resource: ['imEscalationTier'], operation: [operation] });
const showMany = (operations: string[]) => ({
	resource: ['imEscalationTier'],
	operation: operations,
});

const STOP_MODE_OPTIONS = [
	{ name: 'Acknowledged', value: 'acknowledged' },
	{ name: 'Resolved', value: 'resolved' },
];

/** The tier settings POST and PATCH share. Time windows are left out (nested weekly windows). */
const TIER_SETTINGS: INodeProperties[] = [
	{
		displayName: 'Auto Escalation After Minutes',
		name: 'autoEscalationAfterMinutes',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
		description: 'Minutes without acknowledgement before the next tier is paged',
	},
	{
		displayName: 'Auto Escalation Enabled',
		name: 'autoEscalationEnabled',
		type: 'boolean',
		default: true,
		description: 'Whether an unacknowledged incident moves on to the next tier',
	},
	{
		displayName: 'Auto Escalation Severities',
		name: 'autoEscalationSeverities',
		type: 'multiOptions',
		options: [
			{ name: 'Critical', value: 'critical' },
			{ name: 'Minor', value: 'minor' },
			{ name: 'Warning', value: 'warning' },
		],
		default: [],
		description: 'Severities that escalate automatically. Empty means all of them.',
	},
	{
		displayName: 'Auto Escalation Stop Mode',
		name: 'autoEscalationStopMode',
		type: 'options',
		options: STOP_MODE_OPTIONS,
		default: 'acknowledged',
	},
	{
		displayName: 'Repeats',
		name: 'repeats',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
		description: 'How often this tier is paged again',
	},
	{
		displayName: 'Repeats After Minutes',
		name: 'repeatsAfterMinutes',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
	},
	{
		displayName: 'Repeats Stop Mode',
		name: 'repeatsStopMode',
		type: 'options',
		options: STOP_MODE_OPTIONS,
		default: 'acknowledged',
	},
];

export const imEscalationTierDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		description:
			'Requires an organization-wide API token and an organization with Incident Management enabled. Get Escalation Tiers on the Team resource lists every tier of a team.',
		displayOptions: { show: { resource: ['imEscalationTier'] } },
		options: [
			{ name: 'Create', value: 'create', action: 'Create an escalation tier' },
			{ name: 'Delete', value: 'delete', action: 'Delete an escalation tier' },
			{ name: 'Get', value: 'get', action: 'Get an escalation tier' },
			{ name: 'Update', value: 'update', action: 'Update an escalation tier' },
		],
		default: 'get',
	},
	{ ...teamLocator, displayOptions: { show: { resource: ['imEscalationTier'] } } },
	{
		displayName: 'Tier ID',
		name: 'tierId',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 0,
		required: true,
		displayOptions: { show: showMany(['delete', 'get', 'update']) },
	},
	{
		displayName: 'Member User IDs',
		name: 'memberUserIds',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. u_abc123,u_def456',
		description: "Comma-separated user IDs of team members on the new tier's first rotation",
		displayOptions: { show: show('create') },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show('create') },
		options: [
			...TIER_SETTINGS,
			{
				displayName: 'Tier Order',
				name: 'tierOrder',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 1,
				description:
					'Insert at this position; tiers at or after it move down by one. Empty appends at the end.',
			},
		],
	},
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show('update') },
		options: TIER_SETTINGS,
	},
];
