import type { IExecuteFunctions } from 'n8n-workflow';
import { parsePositiveIntegers, splitList } from './lists';

/** Incident Management severities, `sev1` is the most severe. */
export const IM_SEVERITY_OPTIONS = [
	{ name: 'SEV1', value: 'sev1' },
	{ name: 'SEV2', value: 'sev2' },
	{ name: 'SEV3', value: 'sev3' },
	{ name: 'SEV4', value: 'sev4' },
];

export const IM_ASSIGNMENT_ROLE_OPTIONS = [
	{ name: 'Assignee', value: 'assignee' },
	{ name: 'Commander', value: 'commander' },
	{ name: 'Communications', value: 'comms' },
	{ name: 'Tech Lead', value: 'tech_lead' },
];

export const IM_TEAM_ROLE_OPTIONS = [
	{ name: 'Admin', value: 'admin' },
	{ name: 'Member', value: 'member' },
	{ name: 'Stakeholder', value: 'stakeholder' },
];

/** The numeric team ID of the shared Team locator. */
export function getTeamId(context: IExecuteFunctions, itemIndex: number, name = 'teamId'): number {
	const raw = context.getNodeParameter(name, itemIndex, undefined, { extractValue: true }) as
		| string
		| number;
	return parsePositiveIntegers(context, [String(raw)], 'Team ID', itemIndex)[0];
}

/** A comma-separated ID field as a number array, or `undefined` when it is empty. */
export function idList(
	context: IExecuteFunctions,
	raw: unknown,
	label: string,
	itemIndex: number,
): number[] | undefined {
	if (typeof raw !== 'string') return undefined;
	const entries = splitList(raw);
	return entries.length === 0
		? undefined
		: parsePositiveIntegers(context, entries, label, itemIndex);
}
