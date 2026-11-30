import type { IDataObject } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { assertNonEmptyUpdateBody } from '../../shared/parse';
import { uptimeifyApiRequest, uptimeifyApiRequestAllItems } from '../../shared/transport';
import type { ResourceExecute } from '../../shared/types';

function serviceBody(fields: IDataObject): IDataObject {
	const body: IDataObject = { ...fields };
	if (body.description === '') body.description = null;
	if (body.ownerTeamId === 0) body.ownerTeamId = null;
	if (body.monitors !== undefined) {
		body.monitors = ((body.monitors as IDataObject).monitor as IDataObject[] | undefined) ?? [];
	}
	return body;
}

export const executeImService: ResourceExecute = async function (this, operation, itemIndex) {
	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;

		return await uptimeifyApiRequestAllItems.call(
			this,
			'/api/im/services',
			{},
			{
				mode: 'page',
				limit: returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number),
			},
		);
	}

	if (operation === 'create') {
		const body: IDataObject = {
			...serviceBody(this.getNodeParameter('additionalFields', itemIndex) as IDataObject),
			name: this.getNodeParameter('name', itemIndex) as string,
		};
		return (await uptimeifyApiRequest.call(this, 'POST', '/api/im/services', body)) as IDataObject;
	}

	const serviceId = this.getNodeParameter('serviceId', itemIndex) as number;
	const path = `/api/im/services/${serviceId}`;

	if (operation === 'get') {
		return (await uptimeifyApiRequest.call(this, 'GET', path)) as IDataObject;
	}

	if (operation === 'update') {
		const body = serviceBody(this.getNodeParameter('updateFields', itemIndex) as IDataObject);
		assertNonEmptyUpdateBody(this, body, 'Update Fields', itemIndex);
		return (await uptimeifyApiRequest.call(this, 'PATCH', path, body)) as IDataObject;
	}

	if (operation === 'delete') {
		await uptimeifyApiRequest.call(this, 'DELETE', path);
		return { success: true, serviceId };
	}

	throw new NodeOperationError(
		this.getNode(),
		`The operation "${operation}" is not supported for services`,
		{ itemIndex },
	);
};
