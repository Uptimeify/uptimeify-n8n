import type { IDataObject } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { getTeamId, idList } from '../../shared/im';
import { uptimeifyApiRequest, uptimeifyApiRequestAllItems } from '../../shared/transport';
import type { ResourceExecute } from '../../shared/types';
import { parseJsonParameter } from '../../shared/parse';

/** Operations that are a bodiless or simple-body POST to `/api/im/incidents/{id}/<path>`. */
const ACTION_PATHS: Record<string, string> = {
	acknowledge: 'ack',
	addResponder: 'add-responder',
	assignRole: 'assign',
	comment: 'comment',
	escalate: 'escalate-now',
	merge: 'merge',
	postStatusPageUpdate: 'statuspage-update',
	resolve: 'resolve',
	setBridge: 'bridge',
	setClassification: 'classification',
	setService: 'service',
	setSeverity: 'severity',
	snooze: 'snooze',
	updateStatus: 'status',
};

export const executeImIncident: ResourceExecute = async function (this, operation, itemIndex) {
	if (operation === 'ingestEvent') {
		const payload = parseJsonParameter(
			this,
			this.getNodeParameter('payload', itemIndex),
			'Payload',
			itemIndex,
		);

		return (await uptimeifyApiRequest.call(this, 'POST', '/api/im/events', payload)) as IDataObject;
	}

	if (operation === 'create') {
		const additional = {
			...(this.getNodeParameter('additionalFields', itemIndex) as IDataObject),
		};
		// Kept as an option for workflows saved with 0.3.0; the API rejects the field.
		delete additional.escalationPolicyId;

		if (typeof additional.customerId === 'object' && additional.customerId !== null) {
			additional.customerId = (additional.customerId as { value?: string }).value;
		}

		const body: IDataObject = {
			...additional,
			// Set after the spread so the required top-level fields always win, even though
			// Additional Fields has no colliding keys today - see customerDomain/execute.ts.
			teamId: getTeamId(this, itemIndex),
			title: this.getNodeParameter('title', itemIndex) as string,
			severity: this.getNodeParameter('severity', itemIndex) as string,
		};

		return (await uptimeifyApiRequest.call(this, 'POST', '/api/im/incidents', body)) as IDataObject;
	}

	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
		const filters = { ...(this.getNodeParameter('filters', itemIndex) as IDataObject) };

		// Several values go as a repeated key; the API does not split on commas.
		filters.teamId = idList(this, filters.teamId, 'Team ID', itemIndex);
		filters.serviceId = idList(this, filters.serviceId, 'Service ID', itemIndex);

		return await uptimeifyApiRequestAllItems.call(this, '/api/im/incidents', filters, {
			mode: 'cursor',
			limit: returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number),
		});
	}

	const incidentId = this.getNodeParameter('incidentId', itemIndex) as number;
	const base = `/api/im/incidents/${incidentId}`;

	if (operation === 'get') {
		return (await uptimeifyApiRequest.call(this, 'GET', base)) as IDataObject;
	}

	if (operation === 'getTimeline') {
		// The timeline is the `events` array of the incident detail; there is no separate endpoint.
		const detail = (await uptimeifyApiRequest.call(this, 'GET', base)) as { events?: unknown };
		return Array.isArray(detail.events) ? (detail.events as IDataObject[]) : [];
	}

	const path = ACTION_PATHS[operation];
	if (path === undefined) {
		throw new NodeOperationError(
			this.getNode(),
			`The operation "${operation}" is not supported for Incident Management incidents`,
			{ itemIndex },
		);
	}

	const param = (name: string) => this.getNodeParameter(name, itemIndex);
	let body: IDataObject = {};

	switch (operation) {
		case 'updateStatus':
			body = { status: param('status') };
			break;
		case 'resolve': {
			const note = param('note') as string;
			body = note === '' ? {} : { note };
			break;
		}
		case 'comment':
			body = { text: param('text') };
			break;
		case 'setSeverity':
			body = { severity: param('severity') };
			break;
		case 'assignRole':
			body = { userId: param('userId'), role: param('role') };
			break;
		case 'addResponder':
			body = { userId: param('userId'), role: param('role'), notify: param('notify') };
			break;
		case 'merge':
			body = { targetIncidentId: param('targetIncidentId') };
			break;
		case 'snooze': {
			const until = param('snoozedUntil') as string;
			body = { snoozedUntil: until === '' ? null : until };
			break;
		}
		case 'setBridge': {
			const url = param('bridgeUrl') as string;
			body = { url: url === '' ? null : url };
			break;
		}
		case 'setService': {
			const raw = (param('serviceId') as string).trim();
			// The API takes the numeric ID as a number, or the public UUID as a string.
			body = { serviceId: raw === '' ? null : /^[0-9]+$/.test(raw) ? Number(raw) : raw };
			break;
		}
		case 'setClassification': {
			const category = param('category') as string;
			const nearMiss = param('isNearMiss') as string;
			if (category !== 'keep') body.category = category === 'none' ? null : category;
			if (nearMiss !== 'keep') body.isNearMiss = nearMiss === 'true';
			if (Object.keys(body).length === 0) {
				throw new NodeOperationError(
					this.getNode(),
					'Set Category or Near Miss, or nothing would change.',
					{ itemIndex },
				);
			}
			break;
		}
		case 'postStatusPageUpdate': {
			const text = param('update') as string;
			const phase = param('updateStatus') as string;
			body = { update: text === '' ? null : text };
			if (phase !== '') body.status = phase;
			break;
		}
	}

	return (await uptimeifyApiRequest.call(this, 'POST', `${base}/${path}`, body)) as IDataObject;
};
