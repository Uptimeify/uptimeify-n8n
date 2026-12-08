import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { parsePositiveIntegers, splitList } from '../../shared/lists';
import { assertNonEmptyUpdateBody } from '../../shared/parse';
import { uptimeifyApiRequest, uptimeifyApiRequestAllItems } from '../../shared/transport';
import type { ResourceExecute } from '../../shared/types';

const BASE_PATH = '/api/third-party-monitors';

type ProviderEntry = { providerSlug: string; componentIds?: string; alertStatuses?: string[] };

/** One API entry per row; a provider without component IDs is watched as a whole. */
function buildProviders(
	context: IExecuteFunctions,
	collection: IDataObject | undefined,
	itemIndex: number,
): IDataObject[] {
	const entries = (collection?.provider ?? []) as unknown as ProviderEntry[];

	if (entries.length === 0) {
		throw new NodeOperationError(context.getNode(), 'Add at least one provider', { itemIndex });
	}

	return entries.map(({ providerSlug, componentIds, alertStatuses }) => ({
		providerSlug,
		componentIds: parsePositiveIntegers(
			context,
			splitList(componentIds ?? ''),
			'Component ID',
			itemIndex,
		),
		...(alertStatuses === undefined ? {} : { alertStatuses }),
	}));
}

export const executeThirdPartyMonitor: ResourceExecute = async function (
	this,
	operation,
	itemIndex,
) {
	if (operation === 'create') {
		const body: IDataObject = {
			...(this.getNodeParameter('additionalFields', itemIndex) as IDataObject),
			customerId: this.getNodeParameter('customerId', itemIndex, undefined, {
				extractValue: true,
			}) as string,
			name: this.getNodeParameter('name', itemIndex) as string,
			providers: buildProviders(
				this,
				this.getNodeParameter('providers', itemIndex) as IDataObject,
				itemIndex,
			),
		};

		return (await uptimeifyApiRequest.call(this, 'POST', BASE_PATH, body)) as IDataObject;
	}

	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;

		return await uptimeifyApiRequestAllItems.call(
			this,
			BASE_PATH,
			{},
			{
				mode: 'page',
				limit: returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number),
			},
		);
	}

	const monitorId = this.getNodeParameter('thirdPartyMonitorId', itemIndex) as string;
	const path = `${BASE_PATH}/${monitorId}`;

	if (operation === 'get') {
		return (await uptimeifyApiRequest.call(this, 'GET', path)) as IDataObject;
	}

	if (operation === 'update') {
		const body = { ...(this.getNodeParameter('updateFields', itemIndex) as IDataObject) };
		assertNonEmptyUpdateBody(this, body, 'Update Fields', itemIndex);

		// The API replaces the whole list, so an option that was not added must not be sent.
		if (body.providers !== undefined) {
			body.providers = buildProviders(this, body.providers as IDataObject, itemIndex);
		}

		return (await uptimeifyApiRequest.call(this, 'PATCH', path, body)) as IDataObject;
	}

	if (operation === 'delete') {
		await uptimeifyApiRequest.call(this, 'DELETE', path);
		return { success: true, monitorId };
	}

	throw new NodeOperationError(
		this.getNode(),
		`The operation "${operation}" is not supported for third-party monitors`,
		{ itemIndex },
	);
};
