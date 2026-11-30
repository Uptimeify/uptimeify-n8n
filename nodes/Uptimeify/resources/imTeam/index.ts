import type { INodeProperties } from 'n8n-workflow';
import { returnAllProperties, teamLocator } from '../../shared/descriptions';
import { IM_TEAM_ROLE_OPTIONS } from '../../shared/im';

const show = (operation: string) => ({ resource: ['imTeam'], operation: [operation] });
const showMany = (operations: string[]) => ({ resource: ['imTeam'], operation: operations });

const STOP_MODE_OPTIONS = [
	{ name: 'Acknowledged', value: 'acknowledged' },
	{ name: 'Resolved', value: 'resolved' },
];

/** The team settings POST and PATCH share. */
const TEAM_SETTINGS: INodeProperties[] = [
	{
		displayName: 'Analytics Enabled',
		name: 'analyticsEnabled',
		type: 'boolean',
		default: false,
		description: 'Whether incidents of this team count in the analytics',
	},
	{
		displayName: 'Conference Link',
		name: 'bridgeUrl',
		type: 'string',
		default: '',
		placeholder: 'e.g. https://meet.example.com/team',
		description:
			'HTTPS link shown on every incident of the team unless the incident has its own, at most 2,000 characters',
	},
	{
		displayName: 'Engagement Report Day',
		name: 'engagementReportDayOfWeek',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 7 },
		default: 1,
		description: 'ISO weekday, 1 is Monday',
	},
	{
		displayName: 'Engagement Report Enabled',
		name: 'engagementReportEnabled',
		type: 'boolean',
		default: false,
		description: 'Whether the team gets a weekly engagement report',
	},
	{
		displayName: 'Engagement Report Time',
		name: 'engagementReportTime',
		type: 'string',
		default: '',
		placeholder: 'e.g. 09:00',
		description: 'Time of day as HH:mm',
	},
	{
		displayName: 'Escalation Repeats',
		name: 'escalationRepeats',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
		description: 'How often the whole escalation chain repeats',
	},
	{
		displayName: 'Escalation Repeats After Minutes',
		name: 'escalationRepeatsAfterMinutes',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
	},
	{
		displayName: 'Escalation Repeats Stop Mode',
		name: 'escalationRepeatsStopMode',
		type: 'options',
		options: STOP_MODE_OPTIONS,
		default: 'acknowledged',
		description: 'Which incident state stops the repeats',
	},
	{
		displayName: 'Label Color',
		name: 'labelColor',
		type: 'color',
		default: '',
	},
	{
		displayName: 'Timezone',
		name: 'timezone',
		type: 'string',
		default: '',
		placeholder: 'e.g. Europe/Berlin',
		description: 'IANA time zone. Empty means the organization default.',
	},
];

export const imTeamDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		description:
			'Requires an organization-wide API token and an organization with Incident Management enabled',
		displayOptions: { show: { resource: ['imTeam'] } },
		options: [
			{ name: 'Add Member', value: 'addMember', action: 'Add a member to a team' },
			{ name: 'Create', value: 'create', action: 'Create a team' },
			{ name: 'Delete', value: 'delete', action: 'Delete a team' },
			{ name: 'Get', value: 'get', action: 'Get a team' },
			{
				name: 'Get Escalation Tiers',
				value: 'getEscalations',
				action: 'Get the escalation tiers of a team',
			},
			{ name: 'Get Many', value: 'getAll', action: 'Get many teams' },
			{ name: 'Remove Member', value: 'removeMember', action: 'Remove a member from a team' },
			{ name: 'Update', value: 'update', action: 'Update a team' },
			{ name: 'Update Member', value: 'updateMember', action: 'Update a team member role' },
		],
		default: 'getAll',
	},

	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		default: '',
		required: true,
		description: 'At most 120 characters',
		displayOptions: { show: show('create') },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show('create') },
		options: TEAM_SETTINGS,
	},

	{
		...teamLocator,
		displayOptions: {
			show: showMany([
				'addMember',
				'delete',
				'get',
				'getEscalations',
				'removeMember',
				'update',
				'updateMember',
			]),
		},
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
				{ displayName: 'Name', name: 'name', type: 'string', default: '' },
				...TEAM_SETTINGS,
			] as INodeProperties[]
		).sort((a, b) => a.displayName.localeCompare(b.displayName)),
	},

	{
		displayName: 'User ID',
		name: 'userId',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. u_abc123',
		description: 'A user of the organization with the role admin, editor or responder',
		displayOptions: { show: show('addMember') },
	},
	{
		displayName: 'Member ID',
		name: 'memberId',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 0,
		required: true,
		description: 'The ID of the team membership (members[].ID of Get), not the user ID',
		displayOptions: { show: showMany(['removeMember', 'updateMember']) },
	},
	{
		displayName: 'Team Role',
		name: 'imRole',
		type: 'options',
		options: IM_TEAM_ROLE_OPTIONS,
		default: 'member',
		required: true,
		displayOptions: { show: showMany(['addMember', 'updateMember']) },
	},

	...returnAllProperties('imTeam', 'getAll'),
];
