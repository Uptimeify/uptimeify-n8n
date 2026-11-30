import type { IDataObject } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { getTeamId } from '../../shared/im';
import { splitList } from '../../shared/lists';
import { assertNonEmptyUpdateBody } from '../../shared/parse';
import { uptimeifyApiRequest } from '../../shared/transport';
import type { ResourceExecute } from '../../shared/types';

/** An empty severity selection means "all severities", which the API spells `null`. */
function tierBody(fields: IDataObject): IDataObject {
	const body = { ...fields };
	if (Array.isArray(body.autoEscalationSeverities) && body.autoEscalationSeverities.length === 0) {
		body.autoEscalationSeverities = null;
	}
	return body;
}

export const executeImEscalationTier: ResourceExecute = async function (
	this,
	operation,
	itemIndex,
) {
	const teamId = getTeamId(this, itemIndex);

	if (operation === 'create') {
		const memberUserIds = splitList(this.getNodeParameter('memberUserIds', itemIndex) as string);
		if (memberUserIds.length === 0) {
			throw new NodeOperationError(this.getNode(), 'Member User IDs needs at least one user ID', {
				itemIndex,
			});
		}

		const body: IDataObject = {
			...tierBody(this.getNodeParameter('additionalFields', itemIndex) as IDataObject),
			memberUserIds,
		};
		return (await uptimeifyApiRequest.call(
			this,
			'POST',
			`/api/im/teams/${teamId}/tiers`,
			body,
		)) as IDataObject;
	}

	const tierId = this.getNodeParameter('tierId', itemIndex) as number;
	const path = `/api/im/teams/${teamId}/tiers/${tierId}`;

	if (operation === 'get') {
		return (await uptimeifyApiRequest.call(this, 'GET', path)) as IDataObject;
	}

	if (operation === 'update') {
		const body = tierBody(this.getNodeParameter('updateFields', itemIndex) as IDataObject);
		assertNonEmptyUpdateBody(this, body, 'Update Fields', itemIndex);
		return (await uptimeifyApiRequest.call(this, 'PATCH', path, body)) as IDataObject;
	}

	if (operation === 'delete') {
		await uptimeifyApiRequest.call(this, 'DELETE', path);
		return { success: true, teamId, tierId };
	}

	throw new NodeOperationError(
		this.getNode(),
		`The operation "${operation}" is not supported for escalation tiers`,
		{ itemIndex },
	);
};
