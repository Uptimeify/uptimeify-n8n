import type { IDataObject } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { getTeamId } from '../../shared/im';
import { assertNonEmptyUpdateBody, parseJsonParameter } from '../../shared/parse';
import { uptimeifyApiRequest, uptimeifyApiRequestAllItems } from '../../shared/transport';
import type { ResourceExecute } from '../../shared/types';

export const executeImAlertSource: ResourceExecute = async function (this, operation, itemIndex) {
	const sourceBody = (fields: IDataObject): IDataObject => {
		const body: IDataObject = { ...fields };
		if (body.groupingWindowMinutes === 0) body.groupingWindowMinutes = null;
		if (body.snoozeUntil === '') body.snoozeUntil = null;
		if (body.payloadMapping !== undefined) {
			body.payloadMapping = parseJsonParameter(
				this,
				body.payloadMapping,
				'Payload Mapping',
				itemIndex,
			);
		}
		return body;
	};

	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;

		return await uptimeifyApiRequestAllItems.call(
			this,
			'/api/im/sources',
			{},
			{
				mode: 'array',
				limit: returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number),
			},
		);
	}

	if (operation === 'create') {
		const body: IDataObject = {
			...sourceBody(this.getNodeParameter('additionalFields', itemIndex) as IDataObject),
			name: this.getNodeParameter('name', itemIndex) as string,
			teamId: getTeamId(this, itemIndex),
			type: this.getNodeParameter('type', itemIndex) as string,
		};
		return (await uptimeifyApiRequest.call(this, 'POST', '/api/im/sources', body)) as IDataObject;
	}

	const sourceId = this.getNodeParameter('sourceId', itemIndex) as number;
	const path = `/api/im/sources/${sourceId}`;

	if (operation === 'get') {
		return (await uptimeifyApiRequest.call(this, 'GET', path)) as IDataObject;
	}

	if (operation === 'update') {
		const body = sourceBody(this.getNodeParameter('updateFields', itemIndex) as IDataObject);
		assertNonEmptyUpdateBody(this, body, 'Update Fields', itemIndex);
		return (await uptimeifyApiRequest.call(this, 'PATCH', path, body)) as IDataObject;
	}

	if (operation === 'delete') {
		await uptimeifyApiRequest.call(this, 'DELETE', path);
		return { success: true, sourceId };
	}

	if (operation === 'sendTestAlert') {
		const raw = this.getNodeParameter('payload', itemIndex);
		const body: IDataObject =
			raw === '' || raw === undefined
				? {}
				: { payload: parseJsonParameter(this, raw, 'Payload', itemIndex) };
		return (await uptimeifyApiRequest.call(
			this,
			'POST',
			`${path}/test-alert`,
			body,
		)) as IDataObject;
	}

	throw new NodeOperationError(
		this.getNode(),
		`The operation "${operation}" is not supported for alert sources`,
		{ itemIndex },
	);
};
