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
		httpRequest: (options: IHttpRequestOptions) => Promise<unknown>,
		continueOnFail: boolean,
		overrides: Record<string, unknown> = {},
	): IExecuteFunctions {
		const node = createFakeNode();
		const params: Record<string, unknown> = {
			resource: 'networkDiagnostics',
			operation: 'website_status',
			website_status_url: 'https://example.com',
			...overrides,
		};

		const fakeContext = {
			getInputData: (): INodeExecutionData[] => [{ json: {} }],
			getNode: () => node,
			getNodeParameter: (name: string) => params[name],
			continueOnFail: () => continueOnFail,
			helpers: { httpRequest },
		};

		return fakeContext as unknown as IExecuteFunctions;
	}

	// The error shape produced by `this.helpers.httpRequest` on a non-2xx response - verified
	// against `@n8n/backend-network`'s `invokeAxios` (which rethrows the raw Axios error) and
	// against n8n-workflow's own `NodeApiError` constructor, which reads `response.status` off an
	// `AxiosError` - carries the status at `response.status` and the JSON body at `response.data`,
	// not at `statusCode` / `response.body`.
	// The body is the REST API's error shape: `{ statusCode, statusMessage, data: { retryAfter } }`.
	function rateLimitError(retryAfter?: number): { response: { status: number; data: unknown } } {
		return {
			response: {
				status: 429,
				data: {
					statusCode: 429,
					statusMessage: 'Too Many Requests',
					...(retryAfter === undefined ? {} : { data: { retryAfter } }),
				},
			},
		};
	}

	it('calls the REST check endpoint with the arguments as query parameters', async () => {
		const requests: IHttpRequestOptions[] = [];
		const context = createExecuteContext(
			async (options) => {
				requests.push(options);
				return { ok: true, host: 'example.com', open: true };
			},
			false,
			{ operation: 'port_check', port_check_host: 'example.com', port_check_port: 443 },
		);

		const result = await new Uptimeify().execute.call(context);

		expect(requests).toHaveLength(1);
		expect(requests[0].method).toBe('GET');
		expect(requests[0].url).toBe(`${DIAGNOSTICS_BASE_URL}/port-checker`);
		expect(requests[0].qs).toEqual({ host: 'example.com', port: 443 });
		expect(requests[0].body).toBeUndefined();
		expect(result[0][0].json).toEqual({ ok: true, host: 'example.com', open: true });
	});

	it('sends the Query parameter as `q` and leaves an empty optional argument out', async () => {
		const requests: IHttpRequestOptions[] = [];
		const record = async (options: IHttpRequestOptions) => {
			requests.push(options);
			return {};
		};

		await new Uptimeify().execute.call(
			createExecuteContext(record, false, {
				operation: 'asn_lookup',
				asn_lookup_query: '203.0.113.10',
			}),
		);
		await new Uptimeify().execute.call(
			createExecuteContext(record, false, {
				operation: 'check_ssl',
				check_ssl_host: 'example.com',
				check_ssl_port: 0,
			}),
		);

		expect(requests[0].url).toBe(`${DIAGNOSTICS_BASE_URL}/asn-lookup`);
		expect(requests[0].qs).toEqual({ q: '203.0.113.10' });
		expect(requests[1].qs).toEqual({ host: 'example.com' });
	});

	it('never speaks JSON-RPC: every check is a plain GET on its own path', () => {
		const paths = TOOL_DEFINITIONS.map((tool) => tool.path);

		expect(new Set(paths).size).toBe(TOOL_DEFINITIONS.length);
		for (const path of paths) expect(path).toMatch(/^[a-z]+(-[a-z]+)*$/);
	});

	it('reads retryAfter from a body that carries it at the top level too', async () => {
		const context = createExecuteContext(
			() => Promise.reject({ response: { status: 429, data: { retryAfter: 9 } } }),
			true,
		);

		const result = await new Uptimeify().execute.call(context);

		expect(result[0][0].json.error).toBe('The rate limit was reached. Retry in 9 seconds.');
	});

	it('names the seconds to wait when the endpoint returns a retryAfter', async () => {
		const context = createExecuteContext(() => Promise.reject(rateLimitError(42)), true);

		const result = await new Uptimeify().execute.call(context);

		expect(result[0][0].json.error).toBe('The rate limit was reached. Retry in 42 seconds.');
	});

	it('states the published limits when the endpoint returns no retryAfter', async () => {
		const context = createExecuteContext(() => Promise.reject(rateLimitError()), true);

		const result = await new Uptimeify().execute.call(context);

		expect(result[0][0].json.error).toBe(
			'The rate limit was reached. Limits are counted per IP and per check. Wait a minute and retry.',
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
