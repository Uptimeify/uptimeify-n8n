import { describe, expect, it } from 'vitest';
import type { IExecuteFunctions, IHttpRequestOptions } from 'n8n-workflow';
import { Uptimeify } from '../nodes/Uptimeify/Uptimeify.node';
import { executeCustomer } from '../nodes/Uptimeify/resources/customer/execute';
import { executeMonitor } from '../nodes/Uptimeify/resources/monitor/execute';
import { executeWebsite } from '../nodes/Uptimeify/resources/website/execute';
import { describeUptimeifyError } from '../nodes/Uptimeify/shared/errors';
import type { ResourceExecute } from '../nodes/Uptimeify/shared/types';

async function bodyOf(
	execute: ResourceExecute,
	operation: string,
	params: Record<string, unknown>,
) {
	const calls: IHttpRequestOptions[] = [];
	const context = {
		getNode: () => ({ name: 'Uptimeify' }),
		getNodeParameter: (name: string, _index: number, fallback?: unknown) =>
			name in params ? params[name] : fallback,
		getCredentials: async () => ({ apiToken: 'wsm_test', baseUrl: 'https://uptimeify.test' }),
		helpers: {
			httpRequestWithAuthentication: async (_type: string, options: IHttpRequestOptions) => {
				calls.push(options);
				return {};
			},
		},
	} as unknown as IExecuteFunctions;

	await execute.call(context, operation, 0);
	return calls[0].body;
}

const website = { customerId: 'c', name: 'n', url: 'https://example.com' };
const icmp = { monitorType: 'icmp', customerId: 'c', name: 'n', hostname: 'h', icmpOptions: {} };

describe('paid quota upgrade consent', () => {
	it('is never on by default', () => {
		const found: unknown[] = [];
		const walk = (value: unknown): void => {
			if (Array.isArray(value)) value.forEach(walk);
			else if (typeof value === 'object' && value !== null) {
				const record = value as Record<string, unknown>;
				if (record.name === 'allowPaidQuotaUpgrade') found.push(record.default);
				Object.values(record).forEach(walk);
			}
		};
		walk(new Uptimeify().description.properties);

		expect(found.length).toBeGreaterThanOrEqual(9);
		expect(found.every((value) => value === false)).toBe(true);
	});

	it.each([
		['website create', executeWebsite, 'create', { ...website, additionalFields: {} }],
		['monitor create', executeMonitor, 'create', { ...icmp, additionalFields: {} }],
		['website activate', executeWebsite, 'changeStatus', { websiteId: 'w', status: 'active' }],
		[
			'website deactivate',
			executeWebsite,
			'changeStatus',
			{ websiteId: 'w', status: 'inactive', allowPaidQuotaUpgrade: true },
		],
		['customer bulk', executeCustomer, 'bulk', { bulkAction: 'activate', bulkCustomerIds: '1' }],
	] as Array<[string, ResourceExecute, string, Record<string, unknown>]>)(
		'%s does not send it unasked',
		async (_name, execute, operation, params) => {
			expect(JSON.stringify(await bodyOf(execute, operation, params))).not.toContain(
				'allowPaidQuotaUpgrade',
			);
		},
	);

	it('is sent when switched on', async () => {
		const consent = { allowPaidQuotaUpgrade: true };

		expect(
			await bodyOf(executeWebsite, 'create', { ...website, additionalFields: consent }),
		).toMatchObject(consent);
		expect(
			await bodyOf(executeMonitor, 'create', { ...icmp, additionalFields: consent }),
		).toMatchObject(consent);
		expect(
			await bodyOf(executeWebsite, 'changeStatus', {
				websiteId: 'w',
				status: 'active',
				...consent,
			}),
		).toEqual({ status: 'active', ...consent });
		expect(
			await bodyOf(executeCustomer, 'bulk', {
				bulkAction: 'activate',
				bulkCustomerIds: '1',
				...consent,
			}),
		).toEqual({ action: 'activate', ids: [1], payload: consent });
	});

	it('names the option and the price in the error', () => {
		const text = describeUptimeifyError({
			response: {
				body: {
					statusMessage: 'next tier (100 monitors, 49.00 EUR per month)',
					data: { code: 'paidQuotaUpgradeNotAuthorized' },
				},
			},
		});

		expect(text).toContain('Allow Paid Quota Upgrade');
		expect(text).toContain('49.00 EUR');
	});
});
