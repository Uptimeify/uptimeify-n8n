# n8n-nodes-uptimeify

n8n community nodes for [Uptimeify](https://uptimeify.io), an EU-hosted white-label monitoring
platform for agencies and MSPs.

This package adds two nodes:

- **Uptimeify** — manage websites, service monitors, customers, incidents, status pages,
  maintenance windows, notification channels, tags, Incident Management, and network diagnostics
  (the 20 public network checks).
- **Uptimeify Trigger** — start a workflow when Uptimeify raises or resolves an alert, or when an
  Incident Management incident is created, acknowledged, changed or resolved.

## Installation

Follow the [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/)
and install `@uptimeify/n8n-nodes-uptimeify`.

## Credentials

The Uptimeify and Uptimeify Trigger nodes need an API token. Create one in Uptimeify under
**Settings > API tokens**:

- Leave the customer field **empty** for an organization-wide token. It sees every customer and
  is the only kind Incident Management accepts.
- Pick a customer to scope the token to that customer.

The token is shown once, on creation. Set **Base URL** only if you reach Uptimeify under your own
white-label domain; it defaults to `https://uptimeify.io`.

The **Network Diagnostics** resource uses this credential too: its requests go to the diagnostics
API on `uptimeify.io` with the API token as a Bearer header, so they count against your
organization's limit instead of your IP. They ignore the credential's Base URL.

## Operations

| Resource                                  | Operations                                                                                                                                                                                                                                                       |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer                                  | Create, Get, Get Many, Update, Bulk Action, Get SMS Usage                                                                                                                                                                                                        |
| Customer Domain                           | Create, Get, Get Many, Update, Delete                                                                                                                                                                                                                            |
| Customer IP                               | Create, Get, Get Many, Update, Delete                                                                                                                                                                                                                            |
| CVE Finding                               | Get Many, Update (mark as patched or not affected)                                                                                                                                                                                                               |
| CVE Monitor                               | Create, Get, Get Many, Update, Delete                                                                                                                                                                                                                            |
| CVE Product                               | Get Many (catalog lookup)                                                                                                                                                                                                                                        |
| Incident                                  | Get, Get Many, Delete                                                                                                                                                                                                                                            |
| Incident Management: Alert Source         | Create, Get, Get Many, Update, Delete, Send Test Alert                                                                                                                                                                                                           |
| Incident Management: Escalation Tier      | Create, Get, Update, Delete                                                                                                                                                                                                                                      |
| Incident Management: Incident             | Ingest Event, Create, Get, Get Many, Get Timeline, Acknowledge, Add Comment, Assign Role, Add Responder, Escalate, Update Status, Set Severity, Set Service, Set Classification, Set Conference Link, Snooze, Post Status Page Update, Merge, Resolve            |
| Incident Management: On-Call              | Get Many, Get for Team                                                                                                                                                                                                                                           |
| Incident Management: Outbound Integration | Create, Get, Get Many, Update, Delete, Get Delivery History, Retry Delivery                                                                                                                                                                                      |
| Incident Management: Routing Rule         | Create, Get, Get Many, Update, Delete                                                                                                                                                                                                                            |
| Incident Management: Schedule             | Create, Get, Get Many, Update, Delete, Create Override, Get Overrides, Delete Override                                                                                                                                                                           |
| Incident Management: Service              | Create, Get, Get Many, Update, Delete                                                                                                                                                                                                                            |
| Incident Management: Team                 | Create, Get, Get Many, Update, Delete, Get Escalation Tiers, Add Member, Update Member, Remove Member                                                                                                                                                            |
| Maintenance Window                        | Create, Get, Get Many, Update, Delete, Preview Occurrences                                                                                                                                                                                                       |
| Monitor                                   | Create, Get, Get Many, Update, Delete, Trigger Check, Get Check History, Get Alert History, Get Incident History                                                                                                                                                 |
| Network Diagnostic                        | ASN Lookup, Check DNS, Check SSL, DKIM Check, DMARC Check, DNS Propagation, DNSBL Check, Domain Expiry, HSTS Check, HTTP Headers, IP Geolocation, MX Lookup, Ping Test, Port Check, Redirect Check, Response Time, Reverse DNS, SPF Check, Website Status, WHOIS |
| Notification Channel                      | Create, Get Many, Update, Delete, Test                                                                                                                                                                                                                           |
| Status Page                               | Create, Get Many, Update, Delete                                                                                                                                                                                                                                 |
| Tag                                       | Create, Get Many, Update, Delete, Assign to Monitor, Remove From Monitor                                                                                                                                                                                         |
| Third-Party Monitor                       | Create, Get, Get Many, Update, Delete                                                                                                                                                                                                                            |
| Website                                   | Create, Get, Get Many, Update, Delete, Trigger Check, Change Status, Get Check History, Get Uptime Stats                                                                                                                                                         |

**CVE monitors** watch software products from a catalog (PHP 8.4, nginx, Debian 13, ...) for newly published
vulnerabilities (NVD, OSV, CISA KEV). Look product slugs and branches up with **CVE Product > Get Many**, create the
monitor with **CVE Monitor > Create**, and work the results off with **CVE Finding** (Get Many, then Update to
`patched` or `not_affected`). Each started 10 products take one monitor quota slot. **Digest Interval** also offers
`hourly`, `every_3_hours` and `every_12_hours`; these only work on an Uptimeify version that supports them and
are answered with 400 before that.

The Monitor resource covers DNS, ICMP, TCP, SMTP, SSH, FTP and IMAP/POP through a single
**Monitor Type** field. Domain expiry monitoring lives under Customer Domain, DNSBL monitoring
under Customer IP.

Incident Management is split into one resource per entity: **Incident** covers the whole incident
lifecycle (the timeline is the `events` list of the incident, returned one row per event by **Get
Timeline**), **On-Call** answers who is on call now (organization-wide or for one team), **Team**
manages teams and their members, **Escalation Tier** and **Schedule** the escalation chain of a team,
and **Service**, **Alert Source**, **Routing Rule** and **Outbound Integration** the rest of the setup.
IDs are numeric. User IDs (assignments, team members, overrides) are the user's ID string, for example
`u_abc123`; a team membership has its own numeric **Member ID** (`members[].id` of **Team: Get**).

Not covered on purpose: credential rotation of alert sources (rotate token, HMAC secret, bearer
token) and the inbound token of outbound integrations, which hand out one-time secrets and stay in
the Uptimeify UI;
postmortems, NIS-2 report cases and other compliance endpoints; reports and analytics; per-user
notification settings; chat app (Slack) management; bulk incident actions (an n8n workflow already
runs one call per item). Escalation tier time windows and schedule rotations are not editable from
the node yet.

For SMTP, SSH, FTP and IMAP/POP monitors, **Check Mode** decides whether the monitor logs in with
credentials (`Protocol`) or only checks that the port answers (`TCP`, no credentials stored). On
**Create** it is a standalone field. On **Update** it instead sits inside the **Update Fields**
options collection and is only sent when you deliberately set it there — this keeps a routine edit
(renaming the monitor, changing its interval, …) from silently flipping it back to `Protocol`
mode. Likewise, whether a type-specific config object (e.g. **SMTP Options**) is sent on update
depends only on whether you filled in that type's options collection, not on whether Check Mode
was set.

## Uptimeify Trigger

**Source** picks what starts the workflow:

- **Monitoring Alerts** (default, and what every workflow from before 0.4.0 uses): on activation
  the node creates a webhook notification channel in Uptimeify pointing at its own webhook URL,
  with a generated signing secret. On deactivation it deletes that channel again.
- **Incident Management**: on activation the node creates a `webhook` outbound integration with a
  generated signing secret. Under **Incident Filters** you can narrow it to **Incident Events**
  (Incident Created, Acknowledged, Severity Changed, Status Changed, Comment, Resolved),
  **Severities** and **Team IDs**; without a filter, everything starts the workflow. On deactivation it deletes it again. Each run receives
  `{ incident: { id, title, severity, status, url }, team, event, detail, actor, at }`. Needs an
  organization-wide token and an n8n URL Uptimeify can reach over the public internet.

Every request is verified against the `X-Webhook-Signature` header (HMAC-SHA256 over the raw
body). A request that does not verify is answered with 401 and does not start the workflow. Turn
**Verify Signature** off only if a proxy in front of n8n rewrites the request body.

For Monitoring Alerts, scope the channel to the whole organization, to one customer, or to a single website. Customer,
Website and Source Channel (the parent channel a website-level override belongs to) are picked
through the same searchable-list-or-by-ID field the Uptimeify action node uses. The values are not
interchangeable with the action node's pickers, though: the channel endpoint the trigger calls
only accepts numeric IDs, so these pickers hand back the numeric ID rather than the public UUID
the action node's Customer and Website pickers use.

**Events** (Monitoring Alerts) picks which notification types start the workflow: Alert, Recovery, Reminder, Slow,
Unstable, Warning and CVE. CVE matches the notifications of CVE monitors, whose payload carries a `findings` list
(plus `findingsTotal`). Those payloads start the workflow only when CVE is selected (or the list is
empty), never on Warning alone. Leave it empty and every type starts the workflow; select some and
anything else is acknowledged without a run.

## Network Diagnostics

The Network Diagnostics resource of the **Uptimeify** node runs the 20 network checks against
Uptimeify's diagnostics REST API (`GET https://uptimeify.io/api/tools/...`), always with the
credential's API token (`Authorization: Bearer ...`). The limit is 60 calls per minute per
diagnostic for your organization; Port Check counts one call per port. An invalid, revoked or
expired token fails with "API token invalid or revoked". On a 429 the error states the seconds from
`Retry-After`; otherwise it states the limit above.

## Notes

- `Status Page: Create` answers with `{ statusPage, dns }`, so the new page is at
  `$json.statusPage`.
- Incident Management operations need an organization-wide token **and** Incident Management
  enabled for the organization. Otherwise the API answers 403 and the node explains which of the
  two is missing.
- `Website: Get Check History` and the monitor history operations cap out at 200 entries. There
  is no pagination on those endpoints.

## Example workflows

**Page the on-call engineer when a site goes down**

`Uptimeify Trigger` (Events: Alert) → `IF` (`{{ $json.incident.error_details.blocking_response }}`
is empty) → `Uptimeify` (Incident Management: Incident, Ingest Event, payload
`{{ JSON.stringify($json) }}`).

The `IF` step splits a real outage from a check that a firewall turned away. When
`blocking_response` is set, an edge rejected the check and the origin may be healthy.

**Post incident changes to a chat the built-in integrations do not cover**

`Uptimeify Trigger` (Source: Incident Management, Incident Filters > Incident Events: Incident Created, Resolved) →
your chat node, text `{{ $json.event }}: {{ $json.incident.title }} ({{ $json.incident.severity }})
{{ $json.incident.url }}`.

**Check certificates every night**

`Schedule Trigger` (daily) → `Uptimeify` (Website, Get Many, Return All) → `Uptimeify`
(Network Diagnostics, Check SSL, Host `{{ $json.url.replace(/^https?:\/\//, '').split('/')[0] }}`)
→ `IF` (days remaining below 21) → your notification of choice.

## License

[MIT](LICENSE)
