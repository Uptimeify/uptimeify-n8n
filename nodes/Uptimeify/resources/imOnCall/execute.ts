import type { IDataObject } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { getTeamId } from '../../shared/im';
import {
	extractItems,
	uptimeifyApiRequest,
	uptimeifyApiRequestAllItems,
} from '../../shared/transport';
import type { ResourceExecute } from '../../shared/types';

export const executeImOnCall: ResourceExecute = async function (this, operation, itemIndex) {
	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;

		return await uptimeifyApiRequestAllItems.call(
			this,
			'/api/im/on-call',
			{},
			{
				mode: 'array',
				limit: returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number),
			},
		);
	}

	if (operation === 'getForTeam') {
		const teamId = getTeamId(this, itemIndex);
		const response = await uptimeifyApiRequest.call(
			this,
			'GET',
			`/api/im/teams/${teamId}/on-call-now`,
		);
		return extractItems(response) as IDataObject[];
	}

	throw new NodeOperationError(
		this.getNode(),
		`The operation "${operation}" is not supported for on-call data`,
		{ itemIndex },
	);
};
