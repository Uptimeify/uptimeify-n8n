import { describe, expect, it } from 'vitest';
import type { IExecuteFunctions, IHttpRequestOptions } from 'n8n-workflow';
import { executeThirdPartyMonitor } from '../nodes/Uptimeify/resources/thirdPartyMonitor/execute';

async function run(operation: string, params: Record<string, unknown>) {
	const calls: IHttpRequestOptions[] = [];
	const context = {
		getNode: () => ({ name: 'Uptimeify' }),
		getNodeParameter: (name: string) => params[name],
		getCredentials: async () => ({ apiToken: 'wsm_test', baseUrl: 'https://uptimeify.test' }),
		helpers: {
			httpRequestWithAuthentication: async (_type: string, options: IHttpRequestOptions) => {
				calls.push(options);
				return {};
			},
		},
	} as unknown as IExecuteFunctions;

	await executeThirdPartyMonitor.call(context, operation, 0);
	return calls[0];
}

describe('third-party monitor', () => {
	it('creates with one entry per provider and without a paid upgrade', async () => {
		const call = await run('create', {
			customerId: 'c',
			name: 'External',
			additionalFields: {},
			providers: {
				provider: [
					{ providerSlug: 'github', componentIds: '', alertStatuses: ['major_outage'] },
					{ providerSlug: 'stripe', componentIds: '12, 15', alertStatuses: [] },
				],
			},
		});

		expect(call.method).toBe('POST');
		expect(call.url).toBe('https://uptimeify.test/api/third-party-monitors');
		expect(call.body).toEqual({
			customerId: 'c',
			name: 'External',
			providers: [
				{ providerSlug: 'github', componentIds: [], alertStatuses: ['major_outage'] },
				{ providerSlug: 'stripe', componentIds: [12, 15], alertStatuses: [] },
			],
		});
	});

	it('refuses to create without a provider', async () => {
		await expect(
			run('create', { customerId: 'c', name: 'n', additionalFields: {}, providers: {} }),
		).rejects.toThrow('Add at least one provider');
	});

	it('leaves the provider list alone on an unrelated update', async () => {
		const call = await run('update', { thirdPartyMonitorId: '7', updateFields: { name: 'x' } });

		expect(call.method).toBe('PATCH');
		expect(call.body).toEqual({ name: 'x' });
	});
});
