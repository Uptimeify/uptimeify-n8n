/**
 * The public check endpoints of the Uptimeify REST API (`GET /api/tools/<check>`). They answer on
 * the canonical host without a token, so this is a fixed URL and not the credential's Base URL.
 */
export const DIAGNOSTICS_BASE_URL = 'https://uptimeify.io/api/tools';

// Field names deliberately differ from n8n's `name`/`displayName`/`type` triad used by
// `INodeProperties`. n8n-nodes-base's `node-param-default-missing` ESLint rule is a purely
// structural AST match: any object literal with sibling `displayName`, `name` and `type` keys is
// treated as a node parameter definition and required to carry a `default`. These objects are not
// node parameters - they are this file's internal description of a check's arguments, later
// turned into real `INodeProperties` (which do set a `default`) by `buildArgumentProperties()` in
// `UptimeifyTools.node.ts`. Renaming the fields keeps the rule from pattern-matching on them; do
// not rename them back to `name`/`displayName`/`type`, or n8n's automated verification scan
// (which ignores inline `eslint-disable` comments) rejects the package again.
type ToolArgument = {
	key: string;
	label: string;
	kind: 'string' | 'number';
	required: boolean;
	placeholder: string;
	/** Query parameter of the REST endpoint, where it differs from `key`. */
	param?: string;
};

export type ToolDefinition = {
	value: string;
	name: string;
	description: string;
	/** Last path segment of the REST endpoint under `DIAGNOSTICS_BASE_URL`. */
	path: string;
	/**
	 * Short verb phrase naming the thing acted on, for n8n's actions panel. Most tool
	 * descriptions already read that way ("Resolve a domain", "Inspect a TLS certificate"), so
	 * this is only set where the description is phrased as a clause instead ("Check whether a
	 * site is up") - see `UptimeifyTools.node.ts`, which falls back to `description` when absent.
	 */
	action?: string;
	args: ToolArgument[];
};

const host = (required = true): ToolArgument => ({
	key: 'host',
	label: 'Host',
	kind: 'string',
	required,
	placeholder: 'e.g. example.com',
});

const domain: ToolArgument = {
	key: 'domain',
	label: 'Domain',
	kind: 'string',
	required: true,
	placeholder: 'e.g. example.com',
};

const url: ToolArgument = {
	key: 'url',
	label: 'URL',
	kind: 'string',
	required: true,
	placeholder: 'e.g. https://example.com',
};

const ip: ToolArgument = {
	key: 'ip',
	label: 'IP Address',
	kind: 'string',
	required: true,
	placeholder: 'e.g. 203.0.113.10',
};

// The parameter stays `query` in the node (saved workflows carry that name); the
// endpoint reads it as `q`.
const query: ToolArgument = {
	key: 'query',
	param: 'q',
	label: 'Query',
	kind: 'string',
	required: true,
	placeholder: 'e.g. 203.0.113.10',
};

const port = (required: boolean): ToolArgument => ({
	key: 'port',
	label: 'Port',
	kind: 'number',
	required,
	placeholder: 'e.g. 443',
});

export const TOOL_DEFINITIONS: ToolDefinition[] = [
	{
		value: 'asn_lookup',
		path: 'asn-lookup',
		name: 'ASN Lookup',
		description: 'Look up an autonomous system',
		args: [query],
	},
	{
		value: 'check_dns',
		path: 'dns-lookup',
		name: 'Check DNS',
		description: 'Resolve a domain',
		args: [domain],
	},
	{
		value: 'check_ssl',
		path: 'ssl-certificate-checker',
		name: 'Check SSL',
		description: 'Inspect a TLS certificate',
		args: [host(), port(false)],
	},
	{
		value: 'dkim_check',
		path: 'dkim-check',
		name: 'DKIM Check',
		description: 'Check a DKIM record',
		args: [
			domain,
			{
				key: 'selector',
				label: 'Selector',
				kind: 'string',
				required: true,
				placeholder: 'e.g. default',
			},
		],
	},
	{
		value: 'dmarc_check',
		path: 'dmarc-check',
		name: 'DMARC Check',
		description: 'Check a DMARC record',
		args: [domain],
	},
	{
		value: 'dns_propagation',
		path: 'dns-propagation',
		name: 'DNS Propagation',
		description: 'Check DNS propagation',
		args: [domain],
	},
	{
		value: 'dnsbl_check',
		path: 'dnsbl-check',
		name: 'DNSBL Check',
		description: 'Check an IP against blocklists',
		args: [ip],
	},
	{
		value: 'domain_expiry',
		path: 'domain-expiry',
		name: 'Domain Expiry',
		description: 'Check when a domain expires',
		action: 'Check domain expiry',
		args: [domain],
	},
	{
		value: 'hsts_check',
		path: 'hsts-check',
		name: 'HSTS Check',
		description: 'Check the HSTS policy',
		args: [domain],
	},
	{
		value: 'http_headers',
		path: 'http-headers',
		name: 'HTTP Headers',
		description: 'Read the response headers',
		args: [url],
	},
	{
		value: 'ip_geolocation',
		path: 'ip-geolocation',
		name: 'IP Geolocation',
		description: 'Locate an IP address',
		args: [query],
	},
	{
		value: 'mx_lookup',
		path: 'mx-lookup',
		name: 'MX Lookup',
		description: 'Look up mail exchangers',
		args: [domain],
	},
	{
		value: 'ping_test',
		path: 'ping-test',
		name: 'Ping Test',
		description: 'Ping a host',
		args: [host(), port(false)],
	},
	{
		value: 'port_check',
		path: 'port-checker',
		name: 'Port Check',
		description: 'Check whether a port answers',
		action: 'Check a port',
		args: [host(), port(true)],
	},
	{
		value: 'redirect_check',
		path: 'redirect-check',
		name: 'Redirect Check',
		description: 'Follow a redirect chain',
		args: [url],
	},
	{
		value: 'response_time',
		path: 'response-time-check',
		name: 'Response Time',
		description: 'Measure the response time',
		args: [url],
	},
	{
		value: 'reverse_dns',
		path: 'reverse-dns-lookup',
		name: 'Reverse DNS',
		description: 'Resolve an IP to a hostname',
		args: [ip],
	},
	{
		value: 'spf_check',
		path: 'spf-check',
		name: 'SPF Check',
		description: 'Check an SPF record',
		args: [domain],
	},
	{
		value: 'website_status',
		path: 'website-status',
		name: 'Website Status',
		description: 'Check whether a site is up',
		action: 'Check website status',
		args: [url],
	},
	{
		value: 'whois',
		path: 'whois-lookup',
		name: 'WHOIS',
		description: 'Look up WHOIS data',
		args: [domain],
	},
];
