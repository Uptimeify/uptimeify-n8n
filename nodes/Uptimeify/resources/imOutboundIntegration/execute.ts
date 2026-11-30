import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { idList } from '../../shared/im';
import { assertNonEmptyUpdateBody, parseJsonParameter } from '../../shared/parse';
import { uptimeifyApiRequest, uptimeifyApiRequestAllItems } from '../../shared/transport';
import type { ResourceExecute } from '../../shared/types';

/** Page size ceiling of the delivery history. */
const MAX_HISTORY_LIMIT = 200;

const CONFIG_KEYS = ['webhookUrl', 'signingSecret', 'bearerToken'];
const FILTER_KEYS = ['eventKinds', 'severities', 'filterTeams'];

/**
 * Turns the flat node fields into the API's `{ config, filters, ... }` shape. Config values
 * from the JSON field come first, so a dedicated field set in the node wins.
 */
function integrationBody(
	context: IExecuteFunctions,
	fields: IDataObject,
	itemIndex: number,
): IDataObject {
	const body: IDataObject = {};
	const config: IDataObject =
		fields.configJson === undefined
			? {}
			: { ...parseJsonParameter(context, fields.configJson, 'Config', itemIndex) };
	const filters: IDataObject = {};
	let hasConfig = fields.configJson !== undefined;
	let hasFilters = false;

	for (const [key, value] of Object.entries(fields)) {
		if (key === 'configJson') continue;

		if (CONFIG_KEYS.includes(key)) {
			if (value !== '') config[key] = value;
			hasConfig = true;
		} else if (FILTER_KEYS.includes(key)) {
			hasFilters = true;
			if (key === 'filterTeams') {
				const teams = idList(context, value, 'Team ID', itemIndex);
				if (teams !== undefined) filters.teams = teams;
			} else if (Array.isArray(value) && value.length > 0) {
				filters[key] = value;
			}
		} else if (key === 'teamId') {
			body.teamId = value === 0 ? null : value;
		} else {
			body[key] = value;
		}
	}

	if (hasConfig) body.config = config;
	if (hasFilters) body.filters = filters;
	return body;
}

export const executeImOutboundIntegration: ResourceExecute = async function (
	this,
	operation,
	itemIndex,
) {
	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;

		return await uptimeifyApiRequestAllItems.call(
			this,
			'/api/im/outbound',
			{},
			{
				mode: 'array',
				limit: returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number),
			},
		);
	}

	if (operation === 'create') {
		const type = this.getNodeParameter('type', itemIndex) as string;
		const fields = { ...(this.getNodeParameter('additionalFields', itemIndex) as IDataObject) };
		const webhookUrl = this.getNodeParameter('webhookUrl', itemIndex, '') as string;
		if (webhookUrl !== '') fields.webhookUrl = webhookUrl;

		const body: IDataObject = {
			...integrationBody(this, fields, itemIndex),
			name: this.getNodeParameter('name', itemIndex) as string,
			type,
		};
		if (body.config === undefined) body.config = {};

		return (await uptimeifyApiRequest.call(this, 'POST', '/api/im/outbound', body)) as IDataObject;
	}

	const integrationId = this.getNodeParameter('integrationId', itemIndex) as number;
	const path = `/api/im/outbound/${integrationId}`;

	if (operation === 'get') {
		return (await uptimeifyApiRequest.call(this, 'GET', path)) as IDataObject;
	}

	if (operation === 'update') {
		const body = integrationBody(
			this,
			this.getNodeParameter('updateFields', itemIndex) as IDataObject,
			itemIndex,
		);
		assertNonEmptyUpdateBody(this, body, 'Update Fields', itemIndex);
		return (await uptimeifyApiRequest.call(this, 'PATCH', path, body)) as IDataObject;
	}

	if (operation === 'delete') {
		await uptimeifyApiRequest.call(this, 'DELETE', path);
		return { success: true, integrationId };
	}

	if (operation === 'retryDelivery') {
		const body: IDataObject = { deliveryId: this.getNodeParameter('deliveryId', itemIndex) };
		return (await uptimeifyApiRequest.call(this, 'POST', `${path}/retry`, body)) as IDataObject;
	}

	if (operation === 'getHistory') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);
		const collected: IDataObject[] = [];
		let before: string | undefined;

		// Newest first; `nextCursor` goes back as `?before=`, not `?cursor=`.
		do {
			const pageSize =
				limit === undefined
					? MAX_HISTORY_LIMIT
					: Math.min(MAX_HISTORY_LIMIT, limit - collected.length);
			const response = (await uptimeifyApiRequest.call(this, 'GET', `${path}/history`, undefined, {
				envelope: 'items',
				limit: pageSize,
				before,
			})) as { items?: IDataObject[]; nextCursor?: unknown; hasMore?: unknown };
			const items = Array.isArray(response.items) ? response.items : [];
			collected.push(...items);
			before =
				response.hasMore === true && typeof response.nextCursor === 'string'
					? response.nextCursor
					: undefined;
			if (items.length === 0) break;
		} while (before !== undefined && (limit === undefined || collected.length < limit));

		return limit === undefined ? collected : collected.slice(0, limit);
	}

	throw new NodeOperationError(
		this.getNode(),
		`The operation "${operation}" is not supported for outbound integrations`,
		{ itemIndex },
	);
};
