import { describe, expect, it } from 'vitest';
import type { IExecuteFunctions, IHttpRequestOptions, INodeProperties } from 'n8n-workflow';
import { Uptimeify } from '../nodes/Uptimeify/Uptimeify.node';
import { executeImAlertSource } from '../nodes/Uptimeify/resources/imAlertSource/execute';
import { executeImEscalationTier } from '../nodes/Uptimeify/resources/imEscalationTier/execute';
import { executeImIncident } from '../nodes/Uptimeify/resources/imIncident/execute';
import { executeImOnCall } from '../nodes/Uptimeify/resources/imOnCall/execute';
import { executeImOutboundIntegration } from '../nodes/Uptimeify/resources/imOutboundIntegration/execute';
import { executeImRoutingRule } from '../nodes/Uptimeify/resources/imRoutingRule/execute';
import { executeImSchedule } from '../nodes/Uptimeify/resources/imSchedule/execute';
import { executeImService } from '../nodes/Uptimeify/resources/imService/execute';
import { executeImTeam } from '../nodes/Uptimeify/resources/imTeam/execute';

/**
 * Pins the request shapes of the Incident Management resources of 0.4.0 against the API
 * contracts (monitoring-app/server/lib/api-contract/im-*.ts). `respond` answers each HTTP call.
 */
function createExecuteContext(
	params: Record<string, unknown>,
	respond: (call: IHttpRequestOptions, index: number) => unknown = () => ({}),
): { context: IExecuteFunctions; calls: IHttpRequestOptions[] } {
	const calls: IHttpRequestOptions[] = [];

	const fakeContext = {
		getNode: () => ({
			id: '1',
			name: 'Uptimeify',
			typeVersion: 1,
			type: 'n8n-nodes-uptimeify.uptimeify',
			position: [0, 0],
			parameters: {},
		}),
		getNodeParameter: (
			name: string,
			_i: number,
			fallback?: unknown,
			options?: { extractValue?: boolean },
		) => {
			const value = name in params ? params[name] : fallback;
			if (options?.extractValue === true && typeof value === 'object' && value !== null) {
				return (value as { value: unknown }).value;
			}
			return value;
		},
		getCredentials: async () => ({ apiToken: 'wsm_test', baseUrl: 'https://uptimeify.test' }),
		helpers: {
			httpRequestWithAuthentication: async (_type: string, options: IHttpRequestOptions) => {
				calls.push(options);
				return respond(options, calls.length - 1);
			},
		},
	};

	return { context: fakeContext as unknown as IExecuteFunctions, calls };
}

const API = 'https://uptimeify.test/api/im';
// Built at runtime: a literal here reads as a hardcoded secret to the n8n lint rules.
const SIGNING_VALUE = 'x'.repeat(16);
const team = { mode: 'list', value: 3 };

describe('IM incident actions', () => {
	const cases: Array<[string, Record<string, unknown>, string, unknown]> = [
		['acknowledge', {}, 'ack', {}],
		['escalate', {}, 'escalate-now', {}],
		['comment', { text: 'Looking into it' }, 'comment', { text: 'Looking into it' }],
		['setSeverity', { severity: 'sev1' }, 'severity', { severity: 'sev1' }],
		[
			'assignRole',
			{ userId: 'u_1', role: 'commander' },
			'assign',
			{ userId: 'u_1', role: 'commander' },
		],
		[
			'addResponder',
			{ userId: 'u_2', role: 'tech_lead', notify: true },
			'add-responder',
			{ userId: 'u_2', role: 'tech_lead', notify: true },
		],
		['merge', { targetIncidentId: 9 }, 'merge', { targetIncidentId: 9 }],
		['snooze', { snoozedUntil: '' }, 'snooze', { snoozedUntil: null }],
		[
			'setBridge',
			{ bridgeUrl: 'https://meet.example/x' },
			'bridge',
			{ url: 'https://meet.example/x' },
		],
		['setService', { serviceId: ' 4 ' }, 'service', { serviceId: 4 }],
		['setService', { serviceId: '' }, 'service', { serviceId: null }],
		[
			'setClassification',
			{ category: 'none', isNearMiss: 'true' },
			'classification',
			{ category: null, isNearMiss: true },
		],
		[
			'postStatusPageUpdate',
			{ update: 'Fixed', updateStatus: 'resolved' },
			'statuspage-update',
			{ update: 'Fixed', status: 'resolved' },
		],
		['resolve', { note: '' }, 'resolve', {}],
	];

	for (const [operation, params, path, body] of cases) {
		it(`${operation} posts ${JSON.stringify(body)} to /${path}`, async () => {
			const { context, calls } = createExecuteContext({ incidentId: 7, ...params });

			await executeImIncident.call(context, operation, 0);

			expect(calls[0].method).toBe('POST');
			expect(calls[0].url).toBe(`${API}/incidents/7/${path}`);
			expect(calls[0].body).toEqual(body);
		});
	}

	it('refuses a classification that changes nothing', async () => {
		const { context, calls } = createExecuteContext({
			incidentId: 7,
			category: 'keep',
			isNearMiss: 'keep',
		});

		await expect(executeImIncident.call(context, 'setClassification', 0)).rejects.toThrow(
			'nothing would change',
		);
		expect(calls).toHaveLength(0);
	});

	it('returns the events of the detail as the timeline', async () => {
		const { context } = createExecuteContext({ incidentId: 7 }, () => ({
			id: 7,
			events: [
				{ id: 1, kind: 'alert_received' },
				{ id: 2, kind: 'acknowledged' },
			],
		}));

		expect(await executeImIncident.call(context, 'getTimeline', 0)).toEqual([
			{ id: 1, kind: 'alert_received' },
			{ id: 2, kind: 'acknowledged' },
		]);
	});

	it('sends list filters as repeated keys, team and service IDs as numbers', async () => {
		const { context, calls } = createExecuteContext(
			{
				returnAll: false,
				limit: 5,
				filters: { status: ['triggered'], teamId: '3, 5', serviceId: '' },
			},
			() => ({ items: [], nextCursor: null }),
		);

		await executeImIncident.call(context, 'getAll', 0);

		expect(calls[0].arrayFormat).toBe('repeat');
		expect(calls[0].qs).toEqual({ status: ['triggered'], teamId: [3, 5], limit: 5 });
	});
});

describe('IM on-call for a team', () => {
	it('reads on-call-now of the picked team', async () => {
		const { context, calls } = createExecuteContext({ teamId: team }, () => [
			{ tierId: 1, users: [] },
		]);

		expect(await executeImOnCall.call(context, 'getForTeam', 0)).toEqual([
			{ tierId: 1, users: [] },
		]);
		expect(calls[0].url).toBe(`${API}/teams/3/on-call-now`);
	});
});

describe('IM teams', () => {
	it('creates a team, empty settings become null', async () => {
		const { context, calls } = createExecuteContext({
			name: 'Ops',
			additionalFields: { timezone: '', escalationRepeats: 2 },
		});

		await executeImTeam.call(context, 'create', 0);

		expect(calls[0].body).toEqual({ name: 'Ops', timezone: null, escalationRepeats: 2 });
	});

	it('adds and updates members by membership ID', async () => {
		const add = createExecuteContext({ teamId: team, userId: 'u_1', imRole: 'admin' });
		await executeImTeam.call(add.context, 'addMember', 0);
		expect(add.calls[0].url).toBe(`${API}/teams/3/members`);
		expect(add.calls[0].body).toEqual({ userId: 'u_1', imRole: 'admin' });

		const update = createExecuteContext({ teamId: team, memberId: 12, imRole: 'stakeholder' });
		await executeImTeam.call(update.context, 'updateMember', 0);
		expect(update.calls[0].method).toBe('PATCH');
		expect(update.calls[0].url).toBe(`${API}/teams/3/members/12`);
	});

	it('rejects a non-numeric team ID typed by hand', async () => {
		const { context } = createExecuteContext({ teamId: { mode: 'id', value: 'abc' } });

		await expect(executeImTeam.call(context, 'get', 0)).rejects.toThrow('not a positive integer');
	});
});

describe('IM escalation tiers', () => {
	it('creates a tier with its first rotation, no severity filter means null', async () => {
		const { context, calls } = createExecuteContext({
			teamId: team,
			memberUserIds: 'u_1, u_2',
			additionalFields: { autoEscalationSeverities: [], autoEscalationAfterMinutes: 10 },
		});

		await executeImEscalationTier.call(context, 'create', 0);

		expect(calls[0].url).toBe(`${API}/teams/3/tiers`);
		expect(calls[0].body).toEqual({
			memberUserIds: ['u_1', 'u_2'],
			autoEscalationSeverities: null,
			autoEscalationAfterMinutes: 10,
		});
	});
});

describe('IM schedules', () => {
	it('creates a schedule on a tier', async () => {
		const { context, calls } = createExecuteContext({
			teamId: team,
			tierId: 4,
			name: 'Primary',
			timezone: 'Europe/Berlin',
		});

		await executeImSchedule.call(context, 'create', 0);

		expect(calls[0].body).toEqual({
			teamId: 3,
			tierId: 4,
			name: 'Primary',
			timezone: 'Europe/Berlin',
		});
	});

	it('lists overrides from the bare array', async () => {
		const { context, calls } = createExecuteContext({ scheduleId: 8 }, () => [{ id: 1 }]);

		expect(await executeImSchedule.call(context, 'getOverrides', 0)).toEqual([{ id: 1 }]);
		expect(calls[0].url).toBe(`${API}/schedules/8/overrides`);
	});
});

describe('IM services', () => {
	it('sends monitors as a flat array and 0 owner team as null', async () => {
		const { context, calls } = createExecuteContext({
			serviceId: 2,
			updateFields: {
				ownerTeamId: 0,
				monitors: { monitor: [{ monitorType: 'website', monitorId: 11 }] },
			},
		});

		await executeImService.call(context, 'update', 0);

		expect(calls[0].body).toEqual({
			ownerTeamId: null,
			monitors: [{ monitorType: 'website', monitorId: 11 }],
		});
	});
});

describe('IM routing rules', () => {
	it('builds the match object from comma lists', async () => {
		const { context, calls } = createExecuteContext({
			teamId: team,
			additionalFields: {
				priority: 10,
				severityOverride: '',
				match: { sourceIds: '2', tags: 'db, eu', severity: ['sev1'], customerIds: '' },
			},
		});

		await executeImRoutingRule.call(context, 'create', 0);

		expect(calls[0].body).toEqual({
			teamId: 3,
			priority: 10,
			severityOverride: null,
			match: { sourceIds: [2], tags: ['db', 'eu'], severity: ['sev1'] },
		});
	});
});

describe('IM alert sources', () => {
	it('creates a source with a parsed mapping', async () => {
		const { context, calls } = createExecuteContext({
			name: 'Zabbix',
			teamId: team,
			type: 'zabbix',
			additionalFields: { payloadMapping: '{"title":"$.subject"}', groupingWindowMinutes: 0 },
		});

		await executeImAlertSource.call(context, 'create', 0);

		expect(calls[0].body).toEqual({
			name: 'Zabbix',
			teamId: 3,
			type: 'zabbix',
			payloadMapping: { title: '$.subject' },
			groupingWindowMinutes: null,
		});
	});

	it('sends a test alert without a payload when the field is empty', async () => {
		const { context, calls } = createExecuteContext({ sourceId: 5, payload: '' });

		await executeImAlertSource.call(context, 'sendTestAlert', 0);

		expect(calls[0].url).toBe(`${API}/sources/5/test-alert`);
		expect(calls[0].body).toEqual({});
	});
});

describe('IM outbound integrations', () => {
	it('nests config and filters, the dedicated fields win over the JSON', async () => {
		const { context, calls } = createExecuteContext({
			name: 'Hook',
			type: 'webhook',
			webhookUrl: 'https://hooks.example/a',
			additionalFields: {
				configJson: '{"webhookUrl":"https://ignored.example","actionLinks":true}',
				signingSecret: SIGNING_VALUE,
				eventKinds: ['resolved'],
				filterTeams: '3',
				teamId: 0,
			},
		});

		await executeImOutboundIntegration.call(context, 'create', 0);

		expect(calls[0].body).toEqual({
			name: 'Hook',
			type: 'webhook',
			teamId: null,
			config: {
				webhookUrl: 'https://hooks.example/a',
				actionLinks: true,
				signingSecret: SIGNING_VALUE,
			},
			filters: { eventKinds: ['resolved'], teams: [3] },
		});
	});

	it('walks the delivery history with ?before=', async () => {
		const pages = [
			{ items: [{ id: 9 }, { id: 8 }], nextCursor: '8', hasMore: true },
			{ items: [{ id: 7 }], nextCursor: null, hasMore: false },
		];
		const { context, calls } = createExecuteContext(
			{ integrationId: 4, returnAll: true },
			(_call, index) => pages[index],
		);

		expect(await executeImOutboundIntegration.call(context, 'getHistory', 0)).toHaveLength(3);
		expect(calls[0].qs).toEqual({ envelope: 'items', limit: 200 });
		expect(calls[1].qs).toEqual({ envelope: 'items', limit: 200, before: '8' });
	});
});

describe('node description', () => {
	const description = new Uptimeify().description;
	const subtitle = description.subtitle as string;
	const operations = description.properties.filter((p) => p.name === 'operation');
	const resource = description.properties.find((p) => p.name === 'resource') as INodeProperties;

	it('names every operation and resource in the subtitle', () => {
		for (const property of operations) {
			for (const option of property.options as Array<{ value: string }>) {
				expect(subtitle).toContain(`"${option.value}":`);
			}
		}
		for (const option of resource.options as Array<{ value: string }>) {
			expect(subtitle).toContain(`"${option.value}":`);
		}
	});
});
