import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { IDataObject, IHookFunctions, INode, IWebhookFunctions } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { UptimeifyTrigger } from '../nodes/UptimeifyTrigger/UptimeifyTrigger.node';

const SECRET = 'top-secret';

function sign(raw: Buffer | string, secret: string): string {
	return crypto.createHmac('sha256', secret).update(raw).digest('hex');
}

function createFakeNode(): INode {
	return {
		id: '1',
		name: 'Uptimeify Trigger',
		typeVersion: 1,
		type: 'n8n-nodes-uptimeify.uptimeifyTrigger',
		position: [0, 0],
		parameters: {},
	};
}

interface WebhookContextOptions {
	/** The exact bytes the request arrived with. */
	rawBody: Buffer;
	/** What n8n's own body parser produced from those bytes. */
	body: IDataObject;
	headers: Record<string, string>;
	verifySignature: boolean;
	events: string[];
	secret?: string;
	/** Absent, as in a workflow saved before 0.4.0. */
	source?: string;
}

function createWebhookContext(options: WebhookContextOptions): {
	context: IWebhookFunctions;
	statusCalls: number[];
	sendCalls: unknown[];
} {
	const node = createFakeNode();
	const staticData: IDataObject = options.secret === undefined ? {} : { secret: options.secret };
	const statusCalls: number[] = [];
	const sendCalls: unknown[] = [];

	const responseObject = {
		status(code: number) {
			statusCalls.push(code);
			return responseObject;
		},
		send(payload: unknown) {
			sendCalls.push(payload);
			return responseObject;
		},
	};

	const fakeContext = {
		getNode: () => node,
		getBodyData: () => options.body,
		getHeaderData: () => options.headers,
		getNodeParameter: (name: string, fallback?: unknown) => {
			if (name === 'verifySignature') return options.verifySignature;
			if (name === 'events') return options.events;
			if (name === 'source') return options.source ?? fallback;
			throw new Error(`unexpected parameter requested: ${name}`);
		},
		getWorkflowStaticData: () => staticData,
		getRequestObject: () => ({ rawBody: options.rawBody }),
		getResponseObject: () => responseObject,
	};

	return { context: fakeContext as unknown as IWebhookFunctions, statusCalls, sendCalls };
}

/**
 * A header bag that throws if the signature header is ever read. Used to prove that
 * `verifySignature: false` skips the header entirely rather than merely ignoring a bad result.
 */
function headersWithGuardedSignature(headers: Record<string, string>): Record<string, string> {
	return new Proxy(headers, {
		get(target, prop, receiver) {
			if (prop === 'x-webhook-signature') {
				throw new Error('the signature header must not be consulted when verification is off');
			}
			return Reflect.get(target, prop, receiver) as unknown;
		},
	});
}

describe('UptimeifyTrigger.webhook - signature verification', () => {
	it('accepts a signature computed over the raw bytes, whitespace and all', async () => {
		// The raw bytes carry formatting a re-serialization of the parsed body would drop.
		const rawBody = Buffer.from('{"type": "alert",   "incident_id": 8094}');
		const body = JSON.parse(rawBody.toString('utf8')) as IDataObject;
		const signature = sign(rawBody, SECRET);

		const { context } = createWebhookContext({
			rawBody,
			body,
			headers: {
				'x-webhook-signature': signature,
				'x-webhook-event': 'alert',
				'x-webhook-attempt': '1',
				'x-webhook-timestamp': '1700000000',
			},
			verifySignature: true,
			events: [],
			secret: SECRET,
		});

		const result = await new UptimeifyTrigger().webhook.call(context);

		expect(result.workflowData).toBeDefined();
		expect(result.workflowData?.[0]?.[0]?.json).toMatchObject({
			type: 'alert',
			incident_id: 8094,
		});
	});

	it('rejects a valid signature made over a differently-formatted rendering of the same JSON', async () => {
		const rawBody = Buffer.from('{"type":"alert","incident_id":8094}');
		const body = JSON.parse(rawBody.toString('utf8')) as IDataObject;
		// Signed over a pretty-printed rendering, not the bytes that actually arrived.
		const signature = sign(JSON.stringify(body, null, 2), SECRET);

		const { context, statusCalls, sendCalls } = createWebhookContext({
			rawBody,
			body,
			headers: { 'x-webhook-signature': signature },
			verifySignature: true,
			events: [],
			secret: SECRET,
		});

		const result = await new UptimeifyTrigger().webhook.call(context);

		expect(result.workflowData).toBeUndefined();
		expect(statusCalls).toEqual([401]);
		expect(sendCalls).toEqual(['Invalid signature']);
	});

	it('rejects a request with no signature header', async () => {
		const rawBody = Buffer.from('{"type":"alert","incident_id":8094}');
		const body = JSON.parse(rawBody.toString('utf8')) as IDataObject;

		const { context, statusCalls, sendCalls } = createWebhookContext({
			rawBody,
			body,
			headers: {},
			verifySignature: true,
			events: [],
			secret: SECRET,
		});

		const result = await new UptimeifyTrigger().webhook.call(context);

		expect(result.workflowData).toBeUndefined();
		expect(statusCalls).toEqual([401]);
		expect(sendCalls).toEqual(['Invalid signature']);
	});

	it('passes the request through without consulting the header when verification is off', async () => {
		const rawBody = Buffer.from('{"type":"alert","incident_id":8094}');
		const body = JSON.parse(rawBody.toString('utf8')) as IDataObject;

		const { context } = createWebhookContext({
			rawBody,
			body,
			headers: headersWithGuardedSignature({
				'x-webhook-event': 'alert',
				'x-webhook-attempt': '1',
				'x-webhook-timestamp': '1700000000',
			}),
			verifySignature: false,
			events: [],
			// No secret stored either - verification being off must not need it.
		});

		const result = await new UptimeifyTrigger().webhook.call(context);

		expect(result.workflowData).toBeDefined();
		expect(result.workflowData?.[0]?.[0]?.json).toMatchObject({ type: 'alert' });
	});
});

describe('UptimeifyTrigger.webhook - event filter', () => {
	it('acknowledges without workflow data when the event type was not selected', async () => {
		const rawBody = Buffer.from('{"type":"alert","incident_id":8094}');
		const body = JSON.parse(rawBody.toString('utf8')) as IDataObject;

		const { context, statusCalls } = createWebhookContext({
			rawBody,
			body,
			headers: {},
			verifySignature: false,
			events: ['recovery'],
		});

		const result = await new UptimeifyTrigger().webhook.call(context);

		expect(result.workflowData).toBeUndefined();
		expect(statusCalls).toEqual([]);
	});

	it('passes every event type through when the filter is empty', async () => {
		const rawBody = Buffer.from('{"type":"warning","incident_id":8094}');
		const body = JSON.parse(rawBody.toString('utf8')) as IDataObject;

		const { context } = createWebhookContext({
			rawBody,
			body,
			headers: {},
			verifySignature: false,
			events: [],
		});

		const result = await new UptimeifyTrigger().webhook.call(context);

		expect(result.workflowData).toBeDefined();
		expect(result.workflowData?.[0]?.[0]?.json).toMatchObject({ type: 'warning' });
	});
});

describe('UptimeifyTrigger.webhook - emitted item', () => {
	it('carries the parsed body plus _headers, and never the signing secret', async () => {
		const rawBody = Buffer.from('{"type":"alert","incident_id":8094}');
		const body = JSON.parse(rawBody.toString('utf8')) as IDataObject;
		const signature = sign(rawBody, SECRET);

		const { context } = createWebhookContext({
			rawBody,
			body,
			headers: {
				'x-webhook-signature': signature,
				'x-webhook-event': 'alert',
				'x-webhook-attempt': '2',
				'x-webhook-timestamp': '1700000000',
			},
			verifySignature: true,
			events: [],
			secret: SECRET,
		});

		const result = await new UptimeifyTrigger().webhook.call(context);
		const json = result.workflowData?.[0]?.[0]?.json;

		expect(json).toMatchObject({
			type: 'alert',
			incident_id: 8094,
			_headers: { event: 'alert', attempt: '2', timestamp: '1700000000' },
		});
		expect(JSON.stringify(result)).not.toContain(SECRET);
	});
});

describe('UptimeifyTrigger delete - stale channel handling', () => {
	function createHookContext(
		handler: () => never,
		staticData: IDataObject,
	): { context: IHookFunctions } {
		const node = createFakeNode();

		const fakeContext = {
			getNode: () => node,
			getCredentials: async () => ({ apiToken: 'wsm_test', baseUrl: 'https://uptimeify.test' }),
			getWorkflowStaticData: () => staticData,
			helpers: {
				httpRequestWithAuthentication: async () => handler(),
			},
		};

		return { context: fakeContext as unknown as IHookFunctions };
	}

	it('treats a 404 as success and clears the stale channel ID and secret', async () => {
		const staticData: IDataObject = { channelId: 42, secret: 'shh' };
		const { context } = createHookContext(() => {
			throw { message: 'Request failed with status code 404', response: { status: 404 } };
		}, staticData);

		const result = await new UptimeifyTrigger().webhookMethods.default.delete.call(context);

		expect(result).toBe(true);
		expect(staticData.channelId).toBeUndefined();
		expect(staticData.secret).toBeUndefined();
	});

	it('propagates a 403 and leaves the static data untouched', async () => {
		const staticData: IDataObject = { channelId: 42, secret: 'shh' };
		const { context } = createHookContext(() => {
			throw { message: 'Request failed with status code 403', response: { status: 403 } };
		}, staticData);

		// Asserted on the actual 403 surviving, not merely "something threw" - a fix that
		// swallowed the original error and threw a generic one in its place would otherwise
		// pass this test.
		let caught: unknown;
		try {
			await new UptimeifyTrigger().webhookMethods.default.delete.call(context);
		} catch (error) {
			caught = error;
		}

		expect(caught).toBeInstanceOf(NodeApiError);
		expect((caught as NodeApiError).httpCode).toBe('403');

		expect(staticData.channelId).toBe(42);
		expect(staticData.secret).toBe('shh');
	});
});

describe('UptimeifyTrigger.checkExists', () => {
	function createCheckExistsContext(options: {
		webhookUrl: string | undefined;
		channels: unknown[];
		staticData: IDataObject;
	}): { context: IHookFunctions } {
		const node = createFakeNode();

		const fakeContext = {
			getNode: () => node,
			getNodeWebhookUrl: () => options.webhookUrl,
			// A workflow saved before 0.4.0 has no Source parameter; n8n hands back the fallback.
			getNodeParameter: (_name: string, fallback?: unknown) => fallback,
			getWorkflowStaticData: () => options.staticData,
			getCredentials: async () => ({ apiToken: 'wsm_test', baseUrl: 'https://uptimeify.test' }),
			helpers: {
				httpRequestWithAuthentication: async () => options.channels,
			},
		};

		return { context: fakeContext as unknown as IHookFunctions };
	}

	it('returns false without a webhook URL, rather than matching a channel with no config.url', async () => {
		const staticData: IDataObject = {};
		const { context } = createCheckExistsContext({
			webhookUrl: undefined,
			// An email/SMS/Slack channel has no `config.url` at all - `undefined === undefined`
			// would otherwise match it.
			channels: [{ id: 7, config: {} }],
			staticData,
		});

		const result = await new UptimeifyTrigger().webhookMethods.default.checkExists.call(context);

		expect(result).toBe(false);
		expect(staticData.channelId).toBeUndefined();
	});

	it('returns true and restores channelId when a URL match already has a stored secret', async () => {
		const staticData: IDataObject = { secret: 'shh' };
		const { context } = createCheckExistsContext({
			webhookUrl: 'https://n8n.example/webhook/abc',
			channels: [{ id: 7, config: { url: 'https://n8n.example/webhook/abc' } }],
			staticData,
		});

		const result = await new UptimeifyTrigger().webhookMethods.default.checkExists.call(context);

		expect(result).toBe(true);
		expect(staticData.channelId).toBe(7);
	});

	it('treats a URL match with no stored secret as not existing, so create() can run again', async () => {
		// A duplicated or re-imported workflow keeps the webhook URL but not the static data.
		const staticData: IDataObject = {};
		const { context } = createCheckExistsContext({
			webhookUrl: 'https://n8n.example/webhook/abc',
			channels: [{ id: 7, config: { url: 'https://n8n.example/webhook/abc' } }],
			staticData,
		});

		const result = await new UptimeifyTrigger().webhookMethods.default.checkExists.call(context);

		expect(result).toBe(false);
		expect(staticData.channelId).toBeUndefined();
	});
});

describe('UptimeifyTrigger.create', () => {
	it('throws a clear error instead of registering a channel with an undefined URL', async () => {
		const node = createFakeNode();
		const staticData: IDataObject = {};

		const fakeContext = {
			getNode: () => node,
			getNodeWebhookUrl: () => undefined,
			getWorkflowStaticData: () => staticData,
		};

		await expect(
			new UptimeifyTrigger().webhookMethods.default.create.call(
				fakeContext as unknown as IHookFunctions,
			),
		).rejects.toThrow();

		expect(staticData.channelId).toBeUndefined();
		expect(staticData.secret).toBeUndefined();
	});
});

describe('UptimeifyTrigger - Incident Management source', () => {
	const WEBHOOK_URL = 'https://n8n.example/webhook/im';

	function createImHookContext(options: {
		staticData: IDataObject;
		params?: Record<string, unknown>;
		respond?: (request: { method?: string; url?: string; body?: unknown }) => unknown;
	}): { context: IHookFunctions; calls: Array<{ method?: string; url?: string; body?: unknown }> } {
		const calls: Array<{ method?: string; url?: string; body?: unknown }> = [];
		const params: Record<string, unknown> = { source: 'incidentManagement', ...options.params };

		const fakeContext = {
			getNode: () => createFakeNode(),
			getNodeWebhookUrl: () => WEBHOOK_URL,
			getWorkflow: () => ({ name: 'IM flow' }),
			getNodeParameter: (name: string, fallback?: unknown) =>
				name in params ? params[name] : fallback,
			getWorkflowStaticData: () => options.staticData,
			getCredentials: async () => ({ apiToken: 'wsm_test', baseUrl: 'https://uptimeify.test' }),
			helpers: {
				httpRequestWithAuthentication: async (
					_type: string,
					request: { method?: string; url?: string; body?: unknown },
				) => {
					calls.push(request);
					return options.respond === undefined ? {} : options.respond(request);
				},
			},
		};

		return { context: fakeContext as unknown as IHookFunctions, calls };
	}

	it('creates a signed webhook outbound integration with the selected filters', async () => {
		const staticData: IDataObject = {};
		const { context, calls } = createImHookContext({
			staticData,
			params: {
				imFilters: {
					imEvents: ['incident_created', 'resolved'],
					imSeverities: ['sev1'],
					imTeamIds: '3, 5',
				},
			},
			respond: () => ({ id: 91 }),
		});

		await new UptimeifyTrigger().webhookMethods.default.create.call(context);

		expect(calls[0].method).toBe('POST');
		expect(calls[0].url).toBe('https://uptimeify.test/api/im/outbound');
		const body = calls[0].body as IDataObject;
		expect(body).toMatchObject({
			type: 'webhook',
			name: 'n8n — IM flow',
			filters: {
				eventKinds: ['incident_created', 'resolved'],
				severities: ['sev1'],
				teams: [3, 5],
			},
		});
		const config = body.config as IDataObject;
		expect(config.webhookUrl).toBe(WEBHOOK_URL);
		expect(config.signingSecret).toBe(staticData.secret);
		expect(staticData.integrationId).toBe(91);
	});

	it('keeps the filters of a workflow saved before they moved into Incident Filters', async () => {
		const { context, calls } = createImHookContext({
			staticData: {},
			params: { imEvents: ['resolved'], imSeverities: ['sev2'], imTeamIds: '7' },
			respond: () => ({ id: 92 }),
		});

		await new UptimeifyTrigger().webhookMethods.default.create.call(context);

		expect((calls[0].body as IDataObject).filters).toEqual({
			eventKinds: ['resolved'],
			severities: ['sev2'],
			teams: [7],
		});
	});

	it('prefers a filter set in Incident Filters over the saved one', async () => {
		const { context, calls } = createImHookContext({
			staticData: {},
			params: { imFilters: { imEvents: [] }, imEvents: ['resolved'], imSeverities: ['sev2'] },
			respond: () => ({ id: 93 }),
		});

		await new UptimeifyTrigger().webhookMethods.default.create.call(context);

		expect((calls[0].body as IDataObject).filters).toEqual({ severities: ['sev2'] });
	});

	it('checks the stored integration by ID, since the API redacts the webhook URL', async () => {
		const { context, calls } = createImHookContext({
			staticData: { integrationId: 91, secret: 'shh' },
			respond: () => ({ id: 91, config: { webhookUrl: null, hasWebhookUrl: true } }),
		});

		expect(await new UptimeifyTrigger().webhookMethods.default.checkExists.call(context)).toBe(
			true,
		);
		expect(calls[0].url).toBe('https://uptimeify.test/api/im/outbound/91');
	});

	it('reports a deleted integration as missing so create() runs again', async () => {
		const { context } = createImHookContext({
			staticData: { integrationId: 91, secret: 'shh' },
			respond: () => {
				throw { message: 'Request failed with status code 404', response: { status: 404 } };
			},
		});

		expect(await new UptimeifyTrigger().webhookMethods.default.checkExists.call(context)).toBe(
			false,
		);
	});

	it('deletes the integration and clears the static data', async () => {
		const staticData: IDataObject = { integrationId: 91, secret: 'shh' };
		const { context, calls } = createImHookContext({ staticData });

		await new UptimeifyTrigger().webhookMethods.default.delete.call(context);

		expect(calls[0].method).toBe('DELETE');
		expect(calls[0].url).toBe('https://uptimeify.test/api/im/outbound/91');
		expect(staticData).toEqual({});
	});

	it('passes every incident event through without the monitoring event filter', async () => {
		const rawBody = Buffer.from('{"event":"acknowledged","incident":{"id":5}}');
		const { context } = createWebhookContext({
			rawBody,
			body: JSON.parse(rawBody.toString('utf8')) as IDataObject,
			headers: { 'x-webhook-signature': sign(rawBody, SECRET) },
			verifySignature: true,
			events: ['alert'],
			secret: SECRET,
			source: 'incidentManagement',
		});

		const result = await new UptimeifyTrigger().webhook.call(context);

		expect(result.workflowData?.[0]?.[0]?.json).toMatchObject({ event: 'acknowledged' });
	});
});

describe('UptimeifyTrigger.webhook - CVE event', () => {
	const cveBody = {
		type: 'warning',
		incident_id: 'cve-1-CVE-2026-1',
		findings: [{ id: 'CVE-2026-1', severity: 'high' }],
		findingsTotal: 1,
	} as unknown as IDataObject;

	async function run(events: string[], body: IDataObject) {
		const { context } = createWebhookContext({
			rawBody: Buffer.from(JSON.stringify(body)),
			body,
			headers: {},
			verifySignature: false,
			events,
		});
		return await new UptimeifyTrigger().webhook.call(context);
	}

	it('starts on the CVE event and passes the findings through', async () => {
		const result = await run(['cve'], cveBody);

		expect(result.workflowData?.[0]?.[0]?.json).toMatchObject({ findingsTotal: 1 });
	});

	it('does not start on CVE when only recovery is selected', async () => {
		expect((await run(['recovery'], cveBody)).workflowData).toBeUndefined();
	});

	it('does not start a Warning-only workflow on a CVE payload', async () => {
		expect((await run(['warning'], cveBody)).workflowData).toBeUndefined();
	});

	it('starts on every payload when no event is selected', async () => {
		expect((await run([], cveBody)).workflowData).toBeDefined();
	});

	it('still starts a Warning workflow on a plain warning', async () => {
		expect((await run(['warning'], { type: 'warning' })).workflowData).toBeDefined();
	});

	it('does not treat a plain warning as CVE', async () => {
		expect((await run(['cve'], { type: 'warning' })).workflowData).toBeUndefined();
	});
});
