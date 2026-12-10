import type { IDataObject } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { uptimeifyApiRequest, uptimeifyApiRequestAllItems } from '../../shared/transport';
import type { ResourceExecute } from '../../shared/types';

export const executeCveFinding: ResourceExecute = async function (this, operation, itemIndex) {
	const monitorId = this.getNodeParameter('cveMonitorId', itemIndex) as string;
	const path = `/api/cve-monitors/${monitorId}/findings`;

	if (operation === 'getAll') {
		const filters = this.getNodeParameter('filters', itemIndex) as {
			states?: string[];
			severities?: string[];
		};
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const qs: IDataObject = {
			states: filters.states?.join(','),
			severities: filters.severities?.join(','),
		};

		return await uptimeifyApiRequestAllItems.call(this, path, qs, {
			mode: 'page',
			limit: returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number),
		});
	}

	if (operation === 'update') {
		const findingId = this.getNodeParameter('findingId', itemIndex) as string;
		const state = this.getNodeParameter('state', itemIndex) as string;

		return (await uptimeifyApiRequest.call(this, 'PATCH', `${path}/${findingId}`, {
			state,
		})) as IDataObject;
	}

	throw new NodeOperationError(
		this.getNode(),
		`The operation "${operation}" is not supported for CVE findings`,
		{ itemIndex },
	);
};
