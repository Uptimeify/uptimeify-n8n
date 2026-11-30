import type { IDataObject } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { getTeamId } from '../../shared/im';
import { assertNonEmptyUpdateBody } from '../../shared/parse';
import { uptimeifyApiRequest, uptimeifyApiRequestAllItems } from '../../shared/transport';
import type { ResourceExecute } from '../../shared/types';

/** Empty strings in the team settings mean "not set", which the API spells `null`. */
function nullEmpty(fields: IDataObject): IDataObject {
	const body: IDataObject = {};
	for (const [key, value] of Object.entries(fields)) body[key] = value === '' ? null : value;
	return body;
}

export const executeImTeam: ResourceExecute = async function (this, operation, itemIndex) {
	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;

		return await uptimeifyApiRequestAllItems.call(
			this,
			'/api/im/teams',
			{},
			{
				mode: 'array',
				limit: returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number),
			},
		);
	}

	if (operation === 'create') {
		const body: IDataObject = {
			...nullEmpty(this.getNodeParameter('additionalFields', itemIndex) as IDataObject),
			name: this.getNodeParameter('name', itemIndex) as string,
		};
		return (await uptimeifyApiRequest.call(this, 'POST', '/api/im/teams', body)) as IDataObject;
	}

	const teamId = getTeamId(this, itemIndex);
	const base = `/api/im/teams/${teamId}`;

	if (operation === 'get') {
		return (await uptimeifyApiRequest.call(this, 'GET', base)) as IDataObject;
	}

	if (operation === 'getEscalations') {
		return (await uptimeifyApiRequest.call(this, 'GET', `${base}/escalations`)) as IDataObject;
	}

	if (operation === 'update') {
		const body = nullEmpty(this.getNodeParameter('updateFields', itemIndex) as IDataObject);
		assertNonEmptyUpdateBody(this, body, 'Update Fields', itemIndex);
		return (await uptimeifyApiRequest.call(this, 'PATCH', base, body)) as IDataObject;
	}

	if (operation === 'delete') {
		await uptimeifyApiRequest.call(this, 'DELETE', base);
		return { success: true, teamId };
	}

	if (operation === 'addMember') {
		const body: IDataObject = {
			userId: this.getNodeParameter('userId', itemIndex) as string,
			imRole: this.getNodeParameter('imRole', itemIndex) as string,
		};
		return (await uptimeifyApiRequest.call(this, 'POST', `${base}/members`, body)) as IDataObject;
	}

	const memberId = this.getNodeParameter('memberId', itemIndex) as number;

	if (operation === 'updateMember') {
		const body: IDataObject = { imRole: this.getNodeParameter('imRole', itemIndex) as string };
		return (await uptimeifyApiRequest.call(
			this,
			'PATCH',
			`${base}/members/${memberId}`,
			body,
		)) as IDataObject;
	}

	if (operation === 'removeMember') {
		await uptimeifyApiRequest.call(this, 'DELETE', `${base}/members/${memberId}`);
		return { success: true, teamId, memberId };
	}

	throw new NodeOperationError(
		this.getNode(),
		`The operation "${operation}" is not supported for teams`,
		{ itemIndex },
	);
};
