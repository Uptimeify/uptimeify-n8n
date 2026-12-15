import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { getCustomersNumericId } from '../Uptimeify/listSearch/getCustomersNumericId';
import { getNotificationChannels } from '../Uptimeify/listSearch/getNotificationChannels';
import { getWebsitesNumericId } from '../Uptimeify/listSearch/getWebsitesNumericId';
import {
	customerNumericLocator,
	notificationChannelLocator,
	websiteNumericLocator,
} from '../Uptimeify/shared/descriptions';
import { IM_SEVERITY_OPTIONS } from '../Uptimeify/shared/im';
import { splitList } from '../Uptimeify/shared/lists';
import { IM_OUTBOUND_EVENT_OPTIONS } from '../Uptimeify/resources/imOutboundIntegration';
import { extractItems, uptimeifyApiRequest } from '../Uptimeify/shared/transport';
import { createWebhookSecret, isValidSignature } from './shared/signature';

const PLAIN_DECIMAL_INTEGER = /^[0-9]+$/;

/**
 * Unwraps a resource locator's value and rejects anything that is not a positive integer,
 * naming the scope field in the error. The locators' "By ID" mode already carries a regex
 * validation (see `descriptions.ts`), but that only stops entry in the editor - a value can
 * still arrive here via an expression, so it's re-checked before being used to build the
 * request body. A bare `Number(...)` would turn a pasted UUID into `NaN`, which
 * `JSON.stringify` then turns into `null`, silently widening the channel's scope.
 */
function resolveScopeId(context: IHookFunctions, parameterName: string, label: string): number {
	const raw = context.getNodeParameter(parameterName, undefined, { extractValue: true }) as
		| string
		| number;
	const entry = String(raw);
	const value = Number(entry);

	if (!PLAIN_DECIMAL_INTEGER.test(entry) || !Number.isInteger(value) || value <= 0) {
		throw new NodeOperationError(
			context.getNode(),
			`${label} "${entry}" is not a positive integer`,
		);
	}

	return value;
}

type ChannelRow = { id: number; config?: { url?: string } };

/** Older workflows have no `source` parameter; they are all monitoring triggers. */
function isIncidentManagement(context: IHookFunctions | IWebhookFunctions): boolean {
	return context.getNodeParameter('source', 'monitoring') === 'incidentManagement';
}

/**
 * Body of the Incident Management webhook outbound integration. The API redacts `webhookUrl` on
 * read, so unlike the monitoring channel it cannot be found again by URL; the integration ID in
 * the workflow's static data is the only handle.
 */
function incidentManagementBody(
	context: IHookFunctions,
	webhookUrl: string,
	secret: string,
): IDataObject {
	const filters: IDataObject = {};
	const chosen = context.getNodeParameter('imFilters', {}) as IDataObject;
	const filterValue = <T>(name: string, fallback: T): T =>
		(name in chosen ? chosen[name] : context.getNodeParameter(name, fallback)) as T;
	const eventKinds = filterValue<string[]>('imEvents', []);
	const severities = filterValue<string[]>('imSeverities', []);
	const teams = splitList(filterValue<string>('imTeamIds', '')).map((entry) => {
		if (!PLAIN_DECIMAL_INTEGER.test(entry) || Number(entry) <= 0) {
			throw new NodeOperationError(
				context.getNode(),
				`Team ID "${entry}" is not a positive integer`,
			);
		}
		return Number(entry);
	});

	if (eventKinds.length > 0) filters.eventKinds = eventKinds;
	if (severities.length > 0) filters.severities = severities;
	if (teams.length > 0) filters.teams = teams;

	return {
		name: `n8n — ${context.getWorkflow().name ?? 'workflow'}`,
		type: 'webhook',
		config: { webhookUrl, signingSecret: secret },
		filters,
	};
}

export class UptimeifyTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Uptimeify Trigger',
		name: 'uptimeifyTrigger',
		icon: { light: 'file:../../icons/uptimeify.svg', dark: 'file:../../icons/uptimeify.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle:
			'={{$parameter["source"] === "incidentManagement" ? "Incident Management" : $parameter["scope"]}}',
		description:
			'Starts a workflow when Uptimeify raises or resolves an alert, or when an Incident Management incident changes',
		defaults: { name: 'Uptimeify Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'uptimeifyApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
				rawBody: true,
			},
		],
		properties: [
			{
				displayName: 'Source',
				name: 'source',
				type: 'options',
				options: [
					{
						name: 'Monitoring Alerts',
						value: 'monitoring',
						description: 'A webhook notification channel for monitor alerts',
					},
					{
						name: 'Incident Management',
						value: 'incidentManagement',
						description:
							'A webhook outbound integration for incident events. Needs an organization-wide API token.',
					},
				],
				default: 'monitoring',
				required: true,
			},
			{
				displayName: 'Scope',
				name: 'scope',
				type: 'options',
				displayOptions: { show: { source: ['monitoring'] } },
				options: [
					{ name: 'Organization', value: 'organization' },
					{ name: 'Customer', value: 'customer' },
					{ name: 'Website', value: 'website' },
				],
				default: 'organization',
				required: true,
				description: 'Which monitors this webhook channel covers',
			},
			{
				...customerNumericLocator,
				description: 'The customer the channel is scoped to',
				displayOptions: { show: { source: ['monitoring'], scope: ['customer', 'website'] } },
			},
			{
				...websiteNumericLocator,
				description: 'The website for a website-level override',
				displayOptions: { show: { source: ['monitoring'], scope: ['website'] } },
			},
			{
				...notificationChannelLocator,
				description: 'Parent channel a website-level override belongs to',
				displayOptions: { show: { source: ['monitoring'], scope: ['website'] } },
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				options: [
					{ name: 'Alert', value: 'alert' },
					{
						name: 'CVE',
						value: 'cve',
						description: 'A CVE monitor reports advisories (the payload carries a findings list)',
					},
					{ name: 'Recovery', value: 'recovery' },
					{ name: 'Reminder', value: 'reminder' },
					{ name: 'Slow', value: 'slow' },
					{ name: 'Unstable', value: 'unstable' },
					{ name: 'Warning', value: 'warning' },
				],
				default: [],
				description: 'Which notification types start the workflow. Empty means all of them.',
				displayOptions: { show: { source: ['monitoring'] } },
			},
			{
				displayName: 'Incident Filters',
				name: 'imFilters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				description: 'Without a filter, every incident event of every team starts the workflow',
				displayOptions: { show: { source: ['incidentManagement'] } },
				options: [
					{
						displayName: 'Incident Events',
						name: 'imEvents',
						type: 'multiOptions',
						options: IM_OUTBOUND_EVENT_OPTIONS,
						default: [],
						description: 'Which incident events start the workflow',
					},
					{
						displayName: 'Severities',
						name: 'imSeverities',
						type: 'multiOptions',
						options: IM_SEVERITY_OPTIONS,
						default: [],
						description: 'Only incidents of these severities',
					},
					{
						displayName: 'Team IDs',
						name: 'imTeamIds',
						type: 'string',
						default: '',
						placeholder: 'e.g. 3,5',
						description: 'Comma-separated team IDs; only incidents of these teams',
					},
				],
			},
			{
				displayName: 'Incident Events',
				name: 'imEvents',
				type: 'hidden',
				default: [],
			},
			{
				displayName: 'Severities',
				name: 'imSeverities',
				type: 'hidden',
				default: [],
			},
			{
				displayName: 'Team IDs',
				name: 'imTeamIds',
				type: 'hidden',
				default: '',
			},
			{
				displayName: 'Verify Signature',
				name: 'verifySignature',
				type: 'boolean',
				default: true,
				required: true,
				description:
					'Whether to check the HMAC-SHA256 signature Uptimeify sends. Turn this off only behind a proxy that rewrites the request body.',
			},
		],
	};

	methods = {
		listSearch: {
			getCustomersNumericId,
			getNotificationChannels,
			getWebsitesNumericId,
		},
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const webhookData = this.getWorkflowStaticData('node');
				const webhookUrl = this.getNodeWebhookUrl('default');

				// `getNodeWebhookUrl` is typed as possibly undefined. Without this guard, an
				// undefined URL would compare equal to any channel whose config genuinely has no
				// `url` (email, SMS, Slack, ...), matching the first one and letting `create()` -
				// the only place a secret is generated - never run for it.
				if (webhookUrl === undefined) return false;

				if (isIncidentManagement(this)) {
					const integrationId = webhookData.integrationId;
					if (integrationId === undefined || typeof webhookData.secret !== 'string') return false;

					try {
						await uptimeifyApiRequest.call(
							this,
							'GET',
							`/api/im/outbound/${String(integrationId)}`,
						);
						return true;
					} catch (error) {
						if (error instanceof NodeApiError && error.httpCode === '404') return false;
						throw new NodeApiError(this.getNode(), error as JsonObject);
					}
				}

				const response = await uptimeifyApiRequest.call(this, 'GET', '/api/notification-channels');

				const match = (extractItems(response) as unknown as ChannelRow[]).find(
					(channel) => channel.config?.url === webhookUrl,
				);

				if (match === undefined) return false;

				// A remote channel with this URL exists, but the API never returns the signing
				// secret, so it can only come from this workflow's own static data. A duplicated or
				// re-imported workflow keeps the webhook URL (it's derived from the workflow/webhook
				// ID) but not the static data, which would otherwise report "exists" here, skip
				// `create()`, and leave the trigger rejecting every delivery for lack of a secret.
				// Treating a missing secret as "does not exist" makes `create()` run and replace the
				// orphaned channel with a new one that has a fresh secret.
				if (typeof webhookData.secret !== 'string') return false;

				webhookData.channelId = match.id;
				return true;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const webhookData = this.getWorkflowStaticData('node');
				const webhookUrl = this.getNodeWebhookUrl('default');

				if (webhookUrl === undefined) {
					throw new NodeOperationError(
						this.getNode(),
						"Could not determine this webhook's URL. Save the workflow (so it gets a webhook ID) and activate it again.",
					);
				}

				const secret = createWebhookSecret();

				if (isIncidentManagement(this)) {
					const created = (await uptimeifyApiRequest.call(
						this,
						'POST',
						'/api/im/outbound',
						incidentManagementBody(this, webhookUrl, secret),
					)) as { id?: number };

					if (created.id === undefined) {
						throw new NodeOperationError(
							this.getNode(),
							'Uptimeify did not return an ID for the new outbound integration',
						);
					}

					webhookData.integrationId = created.id;
					webhookData.secret = secret;
					return true;
				}

				const scope = this.getNodeParameter('scope') as string;

				const body: IDataObject = {
					type: 'webhook',
					name: `n8n — ${this.getWorkflow().name ?? 'workflow'}`,
					category: 'direct',
					config: { url: webhookUrl, method: 'POST', secret, timeout: 30 },
				};

				// customerId/websiteId/sourceChannelId are resource locators, not plain numbers - the
				// list-search modes hand back a numeric `value`, but the "By ID" mode is a plain string
				// field (matching how teamId/tagId work elsewhere) that carries no server-side guarantee
				// of what was typed into it, so each one is validated by `resolveScopeId` after
				// unwrapping rather than trusted and passed straight to `Number()`.
				if (scope === 'customer' || scope === 'website') {
					body.customerId = resolveScopeId(this, 'customerId', 'Customer');
				}

				if (scope === 'website') {
					body.websiteId = resolveScopeId(this, 'websiteId', 'Website');
					body.sourceChannelId = resolveScopeId(this, 'sourceChannelId', 'Source Channel');
				}

				const created = (await uptimeifyApiRequest.call(
					this,
					'POST',
					'/api/notification-channels',
					body,
				)) as { id?: number };

				if (created.id === undefined) {
					throw new NodeOperationError(
						this.getNode(),
						'Uptimeify did not return a channel ID for the new webhook channel',
					);
				}

				webhookData.channelId = created.id;
				webhookData.secret = secret;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const webhookData = this.getWorkflowStaticData('node');
				// Whatever was created is removed, independent of the current Source: switching it
				// between activations must not leak the channel or integration of the old one.
				const path =
					webhookData.integrationId !== undefined
						? `/api/im/outbound/${String(webhookData.integrationId)}`
						: webhookData.channelId !== undefined
							? `/api/notification-channels/${String(webhookData.channelId)}`
							: undefined;

				if (path === undefined) return true;

				try {
					await uptimeifyApiRequest.call(this, 'DELETE', path);
				} catch (error) {
					// A channel that is already gone - deleted from the Uptimeify UI, or left behind by a
					// previous deactivation that failed after the remote delete but before this ran -
					// counts as success. Anything else (403, network error, ...) probably means the
					// channel still exists, so it must keep surfacing instead of silently forgetting the
					// ID and leaking the channel.
					if (!(error instanceof NodeApiError) || error.httpCode !== '404') {
						// `error` is already a NodeApiError here in every real case (uptimeifyApiRequest
						// wraps everything it throws), and the constructor hands back that same instance
						// unchanged - this is not a second, redundant wrap.
						throw new NodeApiError(this.getNode(), error as JsonObject);
					}
				}

				delete webhookData.channelId;
				delete webhookData.integrationId;
				delete webhookData.secret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const headers = this.getHeaderData();
		const body = this.getBodyData();
		const verifySignature = this.getNodeParameter('verifySignature') as boolean;
		// Incident events are filtered by the integration itself (`filters.eventKinds`).
		const events = isIncidentManagement(this)
			? []
			: (this.getNodeParameter('events', []) as string[]);

		if (verifySignature) {
			const webhookData = this.getWorkflowStaticData('node');
			const secret = webhookData.secret;
			const rawBody = this.getRequestObject().rawBody;

			if (typeof secret !== 'string') {
				throw new NodeOperationError(
					this.getNode(),
					'No signing secret is stored for this trigger. Deactivate and reactivate the workflow so the channel is recreated, or turn Verify Signature off.',
				);
			}

			if (rawBody === undefined) {
				throw new NodeOperationError(
					this.getNode(),
					'The raw request body is not available, so the signature cannot be checked. Turn Verify Signature off if a proxy in front of n8n rewrites the body.',
				);
			}

			if (!isValidSignature(rawBody, headers['x-webhook-signature'], secret)) {
				// Answer the request ourselves so nothing downstream sees an unverified payload.
				this.getResponseObject().status(401).send('Invalid signature');
				return { noWebhookResponse: true };
			}
		}

		const type = (body as { type?: string }).type;

		const isCve = Array.isArray((body as { findings?: unknown }).findings);
		const wanted = isCve ? events.includes('cve') : type !== undefined && events.includes(type);

		if (events.length > 0 && !wanted) {
			// No `workflowData` means the request is acknowledged without starting a run.
			return {};
		}

		return {
			workflowData: [
				[
					{
						json: {
							...(body as IDataObject),
							_headers: {
								event: headers['x-webhook-event'],
								attempt: headers['x-webhook-attempt'],
								timestamp: headers['x-webhook-timestamp'],
							},
						},
					},
				],
			],
		};
	}
}
