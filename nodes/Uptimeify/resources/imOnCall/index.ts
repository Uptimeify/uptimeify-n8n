import type { INodeProperties } from 'n8n-workflow';
import { returnAllProperties, teamLocator } from '../../shared/descriptions';

export const imOnCallDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		description:
			'Requires an organization-wide API token and an organization with Incident Management enabled',
		displayOptions: { show: { resource: ['imOnCall'] } },
		options: [
			{ name: 'Get for Team', value: 'getForTeam', action: 'Get who is on call for a team' },
			{ name: 'Get Many', value: 'getAll', action: 'Get many on call assignments' },
		],
		default: 'getAll',
	},
	{
		...teamLocator,
		description: 'One entry per escalation tier, with the people on call and how long they stay',
		displayOptions: { show: { resource: ['imOnCall'], operation: ['getForTeam'] } },
	},
	...returnAllProperties('imOnCall', 'getAll'),
];
