import type { IDataObject } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { getTeamId } from '../../shared/im';
import { splitList } from '../../shared/lists';
import { assertNonEmptyUpdateBody } from '../../shared/parse';
import {
	extractItems,
	uptimeifyApiRequest,
	uptimeifyApiRequestAllItems,
} from '../../shared/transport';
import type { ResourceExecute } from '../../shared/types';

export const executeImSchedule: ResourceExecute = async function (this, operation, itemIndex) {
	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;

		return await uptimeifyApiRequestAllItems.call(
			this,
			'/api/im/schedules',
			{},
			{
				mode: 'array',
				limit: returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number),
			},
		);
	}

	if (operation === 'create') {
		const body: IDataObject = {
			teamId: getTeamId(this, itemIndex),
			tierId: this.getNodeParameter('tierId', itemIndex) as number,
			name: this.getNodeParameter('name', itemIndex) as string,
			timezone: this.getNodeParameter('timezone', itemIndex) as string,
		};
		return (await uptimeifyApiRequest.call(this, 'POST', '/api/im/schedules', body)) as IDataObject;
	}

	const scheduleId = this.getNodeParameter('scheduleId', itemIndex) as number;
	const base = `/api/im/schedules/${scheduleId}`;

	if (operation === 'get') {
		return (await uptimeifyApiRequest.call(this, 'GET', base)) as IDataObject;
	}

	if (operation === 'update') {
		const body = this.getNodeParameter('updateFields', itemIndex) as IDataObject;
		assertNonEmptyUpdateBody(this, body, 'Update Fields', itemIndex);
		return (await uptimeifyApiRequest.call(this, 'PATCH', base, body)) as IDataObject;
	}

	if (operation === 'delete') {
		await uptimeifyApiRequest.call(this, 'DELETE', base);
		return { success: true, scheduleId };
	}

	if (operation === 'getOverrides') {
		return extractItems(await uptimeifyApiRequest.call(this, 'GET', `${base}/overrides`));
	}

	if (operation === 'deleteOverride') {
		const overrideId = this.getNodeParameter('overrideId', itemIndex) as number;
		await uptimeifyApiRequest.call(this, 'DELETE', `${base}/overrides/${overrideId}`);
		return { success: true, scheduleId, overrideId };
	}

	if (operation === 'createOverride') {
		const body: IDataObject = {
			userId: this.getNodeParameter('userId', itemIndex) as string,
			startsAt: this.getNodeParameter('startsAt', itemIndex) as string,
			endsAt: this.getNodeParameter('endsAt', itemIndex) as string,
			type: this.getNodeParameter('type', itemIndex) as string,
		};

		const { applyScope, coveredByUserIds } = this.getNodeParameter(
			'additionalFields',
			itemIndex,
		) as IDataObject;
		if (applyScope !== undefined) body.applyScope = applyScope;
		if (typeof coveredByUserIds === 'string') {
			const ids = splitList(coveredByUserIds);
			if (ids.length > 0) body.coveredByUserIds = ids;
		}

		return (await uptimeifyApiRequest.call(this, 'POST', `${base}/overrides`, body)) as IDataObject;
	}

	throw new NodeOperationError(
		this.getNode(),
		`The operation "${operation}" is not supported for schedules`,
		{ itemIndex },
	);
};
