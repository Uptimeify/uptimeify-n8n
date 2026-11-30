import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { getTeamId, idList } from '../../shared/im';
import { splitList } from '../../shared/lists';
import { assertNonEmptyUpdateBody } from '../../shared/parse';
import { uptimeifyApiRequest, uptimeifyApiRequestAllItems } from '../../shared/transport';
import type { ResourceExecute } from '../../shared/types';

function ruleBody(context: IExecuteFunctions, fields: IDataObject, itemIndex: number): IDataObject {
	const body: IDataObject = { ...fields };

	if (body.severityOverride === '') body.severityOverride = null;

	if (body.match !== undefined) {
		const raw = body.match as IDataObject;
		const match: IDataObject = {
			sourceIds: idList(context, raw.sourceIds, 'Source ID', itemIndex),
			customerIds: idList(context, raw.customerIds, 'Customer ID', itemIndex),
			monitorIds: idList(context, raw.monitorIds, 'Monitor ID', itemIndex),
		};
		if (typeof raw.tags === 'string' && splitList(raw.tags).length > 0) {
			match.tags = splitList(raw.tags);
		}
		if (Array.isArray(raw.severity) && raw.severity.length > 0) match.severity = raw.severity;
		for (const key of Object.keys(match)) if (match[key] === undefined) delete match[key];
		body.match = match;
	}

	return body;
}

export const executeImRoutingRule: ResourceExecute = async function (this, operation, itemIndex) {
	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;

		return await uptimeifyApiRequestAllItems.call(
			this,
			'/api/im/routing',
			{},
			{
				mode: 'array',
				limit: returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number),
			},
		);
	}

	if (operation === 'create') {
		const body: IDataObject = {
			...ruleBody(
				this,
				this.getNodeParameter('additionalFields', itemIndex) as IDataObject,
				itemIndex,
			),
			teamId: getTeamId(this, itemIndex),
		};
		return (await uptimeifyApiRequest.call(this, 'POST', '/api/im/routing', body)) as IDataObject;
	}

	const ruleId = this.getNodeParameter('ruleId', itemIndex) as number;
	const path = `/api/im/routing/${ruleId}`;

	if (operation === 'get') {
		return (await uptimeifyApiRequest.call(this, 'GET', path)) as IDataObject;
	}

	if (operation === 'update') {
		const body = ruleBody(
			this,
			this.getNodeParameter('updateFields', itemIndex) as IDataObject,
			itemIndex,
		);
		assertNonEmptyUpdateBody(this, body, 'Update Fields', itemIndex);
		return (await uptimeifyApiRequest.call(this, 'PATCH', path, body)) as IDataObject;
	}

	if (operation === 'delete') {
		await uptimeifyApiRequest.call(this, 'DELETE', path);
		return { success: true, ruleId };
	}

	throw new NodeOperationError(
		this.getNode(),
		`The operation "${operation}" is not supported for routing rules`,
		{ itemIndex },
	);
};
