import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { splitList } from '../../shared/lists';
import { assertNonEmptyUpdateBody } from '../../shared/parse';
import { uptimeifyApiRequest, uptimeifyApiRequestAllItems } from '../../shared/transport';
import type { ResourceExecute } from '../../shared/types';

const BASE_PATH = '/api/cve-monitors';

type ProductEntry = {
	productSlug: string;
	branch?: string;
	version?: string;
	versions?: string;
	minSeverity?: string;
};

function buildProducts(
	context: IExecuteFunctions,
	collection: IDataObject | undefined,
	itemIndex: number,
): IDataObject[] {
	const entries = (collection?.product ?? []) as unknown as ProductEntry[];

	if (entries.length === 0) {
		throw new NodeOperationError(context.getNode(), 'Add at least one product', { itemIndex });
	}

	return entries.map(({ productSlug, branch, version, versions, minSeverity }) => {
		const list = splitList(versions ?? '');
		const effective = list.length > 0 ? list : splitList(version ?? '');

		return {
			productSlug,
			...(branch ? { branch } : {}),
			...(effective.length > 0 ? { versions: effective } : {}),
			...(minSeverity ? { minSeverity } : {}),
		};
	});
}

function mapSeverityOff(body: IDataObject): void {
	if (body.immediateMinSeverity === 'skip') body.immediateMinSeverity = null;
}

export const executeCveMonitor: ResourceExecute = async function (this, operation, itemIndex) {
	if (operation === 'create') {
		const body: IDataObject = {
			...(this.getNodeParameter('additionalFields', itemIndex) as IDataObject),
			customerId: this.getNodeParameter('customerId', itemIndex, undefined, {
				extractValue: true,
			}) as string,
			name: this.getNodeParameter('name', itemIndex) as string,
			products: buildProducts(
				this,
				this.getNodeParameter('products', itemIndex) as IDataObject,
				itemIndex,
			),
		};

		mapSeverityOff(body);
		return (await uptimeifyApiRequest.call(this, 'POST', BASE_PATH, body)) as IDataObject;
	}

	if (operation === 'getAll') {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject & {
			statuses?: string[];
		};
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;

		return await uptimeifyApiRequestAllItems.call(
			this,
			BASE_PATH,
			{ ...filters, statuses: filters.statuses?.join(',') },
			{
				mode: 'page',
				limit: returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number),
			},
		);
	}

	const monitorId = this.getNodeParameter('cveMonitorId', itemIndex) as string;
	const path = `${BASE_PATH}/${monitorId}`;

	if (operation === 'get') {
		return (await uptimeifyApiRequest.call(this, 'GET', path)) as IDataObject;
	}

	if (operation === 'update') {
		const body = { ...(this.getNodeParameter('updateFields', itemIndex) as IDataObject) };
		if (body.customerId === '') delete body.customerId;
		assertNonEmptyUpdateBody(this, body, 'Update Fields', itemIndex);

		if (body.products !== undefined) {
			body.products = buildProducts(this, body.products as IDataObject, itemIndex);
		}

		mapSeverityOff(body);
		return (await uptimeifyApiRequest.call(this, 'PATCH', path, body)) as IDataObject;
	}

	if (operation === 'delete') {
		await uptimeifyApiRequest.call(this, 'DELETE', path);
		return { success: true, monitorId };
	}

	throw new NodeOperationError(
		this.getNode(),
		`The operation "${operation}" is not supported for CVE monitors`,
		{ itemIndex },
	);
};
