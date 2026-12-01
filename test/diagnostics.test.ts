import { describe, expect, it } from 'vitest';
import type {
	IExecuteFunctions,
	IHttpRequestOptions,
	INode,
	INodeExecutionData,
	INodeProperties,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { DIAGNOSTICS_BASE_URL, TOOL_DEFINITIONS } from '../nodes/Uptimeify/shared/diagnostics';
import { Uptimeify } from '../nodes/Uptimeify/Uptimeify.node';

describe('Uptimeify.execute - network diagnostics over REST', () => {
	function run(
		params: Record<string, unknown>,
		body: unknown = { ok: true },
		apiToken = 'wsm_test',
	) {
		const calls: IHttpRequestOptions[] = [];
		const authenticated: string[] = [];
		const node: INode = {
			id: '1',
			name: 'Uptimeify',
			typeVersion: 1,
			type: 'n8n-nodes-uptimeify.uptimeify',
			position: [0, 0],
			parameters: {},
		};
		const context = {
			getInputData: (): INodeExecutionData[] => [{ json: {} }],
			getNode: () => node,
			getNodeParameter: (name: string) => ({ resource: 'networkDiagnostics', ...params })[name],
			continueOnFail: () => false,
			getCredentials: async () => ({ apiToken, baseUrl: 'https://custom.example' }),
			helpers: {
				httpRequest: async (options: IHttpRequestOptions) => {
					calls.push(options);
					return body;
				},
				httpRequestWithAuthentication: async (credential: string, options: IHttpRequestOptions) => {
					authenticated.push(credential);
					calls.push(options);
					return body;
				},
			},
		} as unknown as IExecuteFunctions;

		return { calls, authenticated, result: new Uptimeify().execute.call(context) };
	}

	it('sends a GET to the public diagnostics endpoint with the arguments as query parameters', async () => {
		const { calls, result } = run(
			{ operation: 'check_ssl', check_ssl_host: 'example.com', check_ssl_port: 8443 },
			{ host: 'example.com', daysUntilExpiry: 42 },
		);

		expect((await result)[0][0].json).toEqual({ host: 'example.com', daysUntilExpiry: 42 });
		expect(calls).toEqual([
			expect.objectContaining({
				method: 'GET',
				url: 'https://uptimeify.io/api/tools/ssl-certificate-checker',
				qs: { host: 'example.com', port: '8443' },
			}),
		]);
		expect(calls[0].body).toBeUndefined();
	});

	it('maps Query to the q parameter and leaves out an empty optional port', async () => {
		const asn = run({ operation: 'asn_lookup', asn_lookup_query: '203.0.113.10' });
		await asn.result;
		expect(asn.calls[0].url).toBe('https://uptimeify.io/api/tools/asn-lookup');
		expect(asn.calls[0].qs).toEqual({ q: '203.0.113.10' });

		const ping = run({ operation: 'ping_test', ping_test_host: 'example.com', ping_test_port: 0 });
		await ping.result;
		expect(ping.calls[0].qs).toEqual({ host: 'example.com' });
	});

	it('sends the credential token (Bearer, via the credential) when one is configured', async () => {
		const { calls, authenticated, result } = run({
			operation: 'whois',
			whois_domain: 'example.com',
		});
		await result;

		expect(authenticated).toEqual(['uptimeifyApi']);
		// Fixed host, the credential's Base URL is not used for diagnostics.
		expect(calls[0].url).toBe('https://uptimeify.io/api/tools/whois-lookup');
		expect(calls[0].headers?.Authorization).toBeUndefined();
	});

	it('sends no Authorization header when the credential has no token', async () => {
		const { calls, authenticated, result } = run(
			{ operation: 'whois', whois_domain: 'example.com' },
			{ ok: true },
			'  ',
		);
		await result;

		expect(authenticated).toEqual([]);
		expect(calls).toHaveLength(1);
		expect(calls[0].headers?.Authorization).toBeUndefined();
	});

	it('gives every diagnostic a REST endpoint and never targets /mcp', () => {
		for (const tool of TOOL_DEFINITIONS) {
			expect(tool.endpoint).toMatch(/^[a-z-]+$/);
		}
		expect(DIAGNOSTICS_BASE_URL).toBe('https://uptimeify.io/api/tools');
	});
});

describe('Uptimeify.execute - network diagnostics rate limiting', () => {
	function createFakeNode(): INode {
		return {
			id: '1',
			name: 'Uptimeify',
			typeVersion: 1,
			type: 'n8n-nodes-uptimeify.uptimeify',
			position: [0, 0],
			parameters: {},
		};
	}

	function createExecuteContext(
		httpRequest: () => Promise<never>,
		continueOnFail: boolean,
		apiToken = '',
	): IExecuteFunctions {
		const node = createFakeNode();
		const params: Record<string, unknown> = {
			resource: 'networkDiagnostics',
			operation: 'website_status',
			website_status_url: 'https://example.com',
		};

		const fakeContext = {
			getInputData: (): INodeExecutionData[] => [{ json: {} }],
			getNode: () => node,
			getNodeParameter: (name: string) => params[name],
			continueOnFail: () => continueOnFail,
			getCredentials: async () => ({ apiToken }),
			helpers: { httpRequest, httpRequestWithAuthentication: httpRequest },
		};

		return fakeContext as unknown as IExecuteFunctions;
	}

	// The error shape produced by `this.helpers.httpRequest` on a non-2xx response - verified
	// against `@n8n/backend-network`'s `invokeAxios` (which rethrows the raw Axios error) and
	// against n8n-workflow's own `NodeApiError` constructor, which reads `response.status` off an
	// `AxiosError` - carries the status at `response.status` and the JSON body at `response.data`,
	// not at `statusCode` / `response.body`.
	function rateLimitError(retryAfter?: number): { response: { status: number; data: unknown } } {
		return {
			response: {
				status: 429,
				data: retryAfter === undefined ? {} : { retryAfter },
			},
		};
	}

	it('names the seconds to wait when the endpoint returns a retryAfter', async () => {
		const context = createExecuteContext(() => Promise.reject(rateLimitError(42)), true);

		const result = await new Uptimeify().execute.call(context);

		expect(result[0][0].json.error).toBe('The rate limit was reached. Retry in 42 seconds.');
	});

	it('names the seconds from the Retry-After header in token mode', async () => {
		const context = createExecuteContext(
			() =>
				Promise.reject({
					response: {
						status: 429,
						headers: { 'retry-after': '17' },
						data: { data: { code: 'rateLimited' } },
					},
				}),
			true,
			'wsm_test',
		);

		const result = await new Uptimeify().execute.call(context);

		expect(result[0][0].json.error).toBe('The rate limit was reached. Retry in 17 seconds.');
	});

	it('reports an invalid or revoked token on 401', async () => {
		const unauthorized = () =>
			Promise.reject({ response: { status: 401, data: { data: { code: 'unauthorized' } } } });

		const soft = await new Uptimeify().execute.call(
			createExecuteContext(unauthorized, true, 'wsm_revoked'),
		);
		expect(soft[0][0].json.error).toBe(
			'API token invalid or revoked. Check the API Token on the Uptimeify API credential.',
		);

		let caught: unknown;
		try {
			await new Uptimeify().execute.call(createExecuteContext(unauthorized, false, 'wsm_revoked'));
		} catch (error) {
			caught = error;
		}
		expect(caught).toBeInstanceOf(NodeApiError);
		expect((caught as NodeApiError).message).toBe(
			'API token invalid or revoked. Check the API Token on the Uptimeify API credential.',
		);
	});

	it('states the published limits when the endpoint returns no retryAfter', async () => {
		const context = createExecuteContext(() => Promise.reject(rateLimitError()), true);

		const result = await new Uptimeify().execute.call(context);

		expect(result[0][0].json.error).toBe(
			'The rate limit was reached. With an API token the limit is 60 calls per minute per diagnostic for the organization; without one it is 8 to 30 per minute per diagnostic, counted per IP.',
		);
	});

	it('throws a NodeApiError carrying the retry hint when continueOnFail is off', async () => {
		const context = createExecuteContext(() => Promise.reject(rateLimitError(7)), false);

		let caught: unknown;
		try {
			await new Uptimeify().execute.call(context);
		} catch (error) {
			caught = error;
		}

		expect(caught).toBeInstanceOf(NodeApiError);
		expect((caught as NodeApiError).description).toBe(
			'The rate limit was reached. Retry in 7 seconds.',
		);
	});

	it('does not throw a TypeError when the rejection is not an object at all', async () => {
		const context = createExecuteContext(() => Promise.reject('socket hang up'), true);

		// A non-object rejection must fall through the 429 check cleanly (not a TypeError from
		// reading `.response` off a string) and still resolve through the continueOnFail path.
		const result = await new Uptimeify().execute.call(context);

		expect(result[0]).toHaveLength(1);
	});

	it('does not throw a TypeError when `response` is present but not an object', async () => {
		const context = createExecuteContext(() => Promise.reject({ response: 'not an object' }), true);

		const result = await new Uptimeify().execute.call(context);

		expect(result[0]).toHaveLength(1);
	});
});

describe('Uptimeify.description - network diagnostics subtitle and action', () => {
	/**
	 * The node's `subtitle` has to be a plain string literal for the n8n-nodes-base
	 * "missing subtitle" lint rule to recognize it (a runtime-built expression trips the rule), so
	 * the value-to-name lookup it embeds is written by hand instead of derived from
	 * TOOL_DEFINITIONS. This guards that the two never drift apart.
	 */
	it('embeds a value-to-name lookup in the subtitle that matches every tool in TOOL_DEFINITIONS', () => {
		const { subtitle } = new Uptimeify().description;
		const match = (subtitle as string).match(
			/^=\{\{\((\{.*?\})\)\[\$parameter\["operation"\]\] \+ ": " \+ \(/,
		);

		expect(match).not.toBeNull();

		const embeddedAll = JSON.parse((match as RegExpMatchArray)[1]) as Record<string, string>;
		const toolValues = new Set(TOOL_DEFINITIONS.map((tool) => tool.value));
		const embedded = Object.fromEntries(
			Object.entries(embeddedAll).filter(([key]) => toolValues.has(key)),
		);
		const expected = Object.fromEntries(TOOL_DEFINITIONS.map((tool) => [tool.value, tool.name]));

		expect(embedded).toEqual(expected);
	});

	it("uses each tool's action when set, falling back to its description otherwise", () => {
		const { properties } = new Uptimeify().description;
		const operationProperty = properties.find(
			(property) =>
				property.name === 'operation' &&
				(property.displayOptions?.show?.resource as string[] | undefined)?.includes(
					'networkDiagnostics',
				),
		) as INodeProperties;
		const options = operationProperty.options as Array<{ value: string; action?: string }>;

		for (const tool of TOOL_DEFINITIONS) {
			const option = options.find((entry) => entry.value === tool.value);

			expect(option?.action).toBe(tool.action ?? tool.description);
		}
	});
});
