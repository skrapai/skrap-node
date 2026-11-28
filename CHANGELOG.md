# Changelog

All notable changes to this package are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this package uses [Semantic Versioning](https://semver.org/).

## [0.2.0] - Unreleased

### Added

- Domain search: `domainSearch()` (`GET /api/v2/domain-search`): the company, its email format and a page of people, from a domain, a company name or a LinkedIn company id.
- Enrichment: `enrich.decisionMakers()` (`POST /api/v2/enrich/decision-makers`).
- Lead and company search: `search.leads`, `search.companies`, `search.continuePage`, `search.filters`, `search.typeahead` and `search.leadEmail` (the `/api/v1/search/*` endpoints an API key with the `search` scope can call).
- Usage: `usage.list`, `usage.iterItems` and `usage.export` (`GET /api/v2/usage` and `/api/v2/usage/export`).
- `findEmail(params, { budgetMs })` sends the `x-skrap-budget-ms` header: a find not done within the budget answers `deferred: true` (free), and the same request again collects its answer.
- `idempotencyKey` request option, sent as `Idempotency-Key`. On the endpoints that honour it, a call with a key is also retried after a network error or timeout, and a `409 IDEMPOTENCY_REQUEST_IN_PROGRESS` is waited out.
- Types: `sandbox` on verify, find, enrichment, domain search and search answers; `requestId` on verify; `deferred` and the top-level find fields (`email`, `score`, `catchAll`, `source`, `firstName`, `lastName`, `fullName`, `domain`, `companyName`); `linkedinUrl` on find params; `scopes`, `creditCap` and `creditCapPeriod` on `account.get().apiKey`.

### Changed

- A 409 answer that the API marks `retryable: true` is retried like a 429.

## [0.1.0] - Unreleased

### Added

- `Skrap` client: API key from the `apiKey` option or `SKRAP_API_KEY`, `baseUrl`, `timeoutMs`, `maxRetries`, `maxRetryDelayMs`, custom `fetch` and default headers.
- Verify and find: `verifyEmail`, `findEmail`, `getFindRefinement`, `waitForFindRefinement`.
- Enrichment: `enrich.reverseEmail`, `enrich.person`, `enrich.company`, `enrich.companyContacts`.
- Bulk jobs:
  - `bulk.verify` and `bulk.find`
  - `tasks.get`, `tasks.results`, `tasks.iterResults` and `tasks.wait`
  - `tasks.download` and `tasks.downloadUrl`
  - `tasks.pause`, `tasks.resume` and `tasks.cancel`
- Lists: `lists.list`, `lists.create`, `lists.addLead`, `lists.transferLeads`, `lists.export`.
- Account: `account.get`.
- Webhooks: `webhooks.create`, `webhooks.list`, `webhooks.delete`, `webhooks.sample`, plus `verifyWebhookSignature` and `constructWebhookEvent`.
- Automatic retries with exponential backoff and jitter that honour `Retry-After`. Calls that could run twice are not retried after an unknown outcome.
- Typed errors (`SkrapError` and its subclasses) with `status`, `code`, `requestId`, `retryable`, `retryAfter` and `details`.
- `lastResponse` on every result, with status, request id, headers and rate-limit info.
- ESM and CommonJS builds with TypeScript types. No runtime dependencies.

[0.2.0]: https://github.com/skrapai/skrap-node/releases/tag/v0.2.0
[0.1.0]: https://github.com/skrapai/skrap-node/releases/tag/v0.1.0
