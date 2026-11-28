import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APIConnectionError, ConflictError } from '../src';
import { shouldRetry } from '../src/core';
import { BASE, client, settle } from './helpers';

describe('find options', () => {
  it('budgetMs is sent as x-skrap-budget-ms and a deferred answer is typed', async () => {
    const deferred = {
      emails: [],
      status: 'unknown',
      domainStatus: 'unknown',
      pendingRefinement: false,
      retryable: true,
      deferred: true,
      requestId: 'req_d',
    };
    const { skrap, calls } = client([{ body: deferred }]);
    const r = await skrap.findEmail({ firstName: 'Jane', lastName: 'Doe', domain: 'example.com' }, { budgetMs: 8000, headers: { 'x-trace': 't' } });
    expect(calls[0]!.headers['x-skrap-budget-ms']).toBe('8000');
    expect(calls[0]!.headers['x-trace']).toBe('t');
    expect(calls[0]!.body).toEqual({ firstName: 'Jane', lastName: 'Doe', domain: 'example.com' });
    expect(r.deferred).toBe(true);
    expect(r.retryable).toBe(true);
    expect(r.status).toBe('unknown');
  });

  it('no budget header unless asked; a bad budget is refused without a request', async () => {
    const { skrap, calls } = client([{ body: { emails: [], domainStatus: 'valid', requestId: 'r' } }]);
    await skrap.findEmail({ fullName: 'Jane Doe', company: 'Example Inc', linkedinUrl: 'https://www.linkedin.com/in/jane-doe' });
    expect(calls[0]!.headers['x-skrap-budget-ms']).toBeUndefined();
    expect(calls[0]!.body).toEqual({ fullName: 'Jane Doe', company: 'Example Inc', linkedinUrl: 'https://www.linkedin.com/in/jane-doe' });
    await expect(skrap.findEmail({ firstName: 'J', domain: 'x.com' }, { budgetMs: 0 })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(calls).toHaveLength(1);
  });

  it('sandbox answers carry sandbox: true', async () => {
    const { skrap } = client([
      { body: { email: 'valid@sandbox.skrap.ai', status: 'valid', retryable: false, requestId: 'req_v', sandbox: true } },
      { body: { email: 'ada.valid@sandbox.skrap.ai', emails: [{ email: 'ada.valid@sandbox.skrap.ai', status: 'valid' }], status: 'valid', domainStatus: 'valid', requestId: 'req_f', sandbox: true } },
    ]);
    const v = await skrap.verifyEmail('valid@sandbox.skrap.ai');
    expect(v.sandbox).toBe(true);
    expect(v.requestId).toBe('req_v');
    const f = await skrap.findEmail({ firstName: 'Ada', lastName: 'Valid', domain: 'sandbox.skrap.ai' });
    expect(f.sandbox).toBe(true);
    expect(f.email).toBe('ada.valid@sandbox.skrap.ai');
  });
});

describe('Idempotency-Key', () => {
  it('is sent as a header when given', async () => {
    const { skrap, calls } = client([{ status: 202, body: { taskId: 't1', status: 'pending', progress: { total: 1, processed: 0, percentage: 0 } } }, { body: {} }]);
    await skrap.bulk.verify({ emails: ['a@b.co'] }, { idempotencyKey: 'key-1' });
    expect(calls[0]!.headers['idempotency-key']).toBe('key-1');
    await skrap.account.get();
    expect(calls[1]!.headers['idempotency-key']).toBeUndefined();
  });

  it('a 409 the API marks retryable (request in progress) is retried', () => {
    const base = { idempotent: false, retryAfter: 1, maxRetryDelayMs: 60_000 };
    expect(shouldRetry({ ...base, status: 409, bodyRetryable: true })).toBe(true);
    expect(shouldRetry({ ...base, status: 409 })).toBe(false);
  });

  describe('with timers', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('makes a create call safe to retry after a network error, with the same key', async () => {
      const created = { taskId: 't1', status: 'pending', progress: { total: 1, processed: 0, percentage: 0 } };
      const { skrap, calls } = client([new TypeError('fetch failed'), { status: 202, body: created }]);
      const r = await settle(skrap.bulk.verify({ emails: ['a@b.co'] }, { idempotencyKey: 'key-2' }));
      expect(r.error).toBeUndefined();
      expect(calls).toHaveLength(2);
      expect(calls.map((c) => c.headers['idempotency-key'])).toEqual(['key-2', 'key-2']);
    });

    it('without a key a create call is not retried after a network error', async () => {
      const { skrap, calls } = client([new TypeError('fetch failed')]);
      const r = await settle(skrap.bulk.verify({ emails: ['a@b.co'] }));
      expect(r.error).toBeInstanceOf(APIConnectionError);
      expect(calls).toHaveLength(1);
    });

    it('a key on an endpoint that ignores it does not make the call retryable', async () => {
      const { skrap, calls } = client([new TypeError('fetch failed')]);
      const r = await settle(skrap.tasks.cancel('t1', { idempotencyKey: 'key-3' }));
      expect(r.error).toBeInstanceOf(APIConnectionError);
      expect(calls).toHaveLength(1);
    });

    it('waits for a request still in progress, then gets the stored answer', async () => {
      const { skrap, calls } = client([
        {
          status: 409,
          body: { error: 'still being processed', code: 'IDEMPOTENCY_REQUEST_IN_PROGRESS', retryable: true },
          headers: { 'retry-after': '1' },
        },
        { body: { found: true, creditsCharged: 1, requestId: 'req_e' }, headers: { 'idempotent-replayed': 'true' } },
      ]);
      const r = await settle(skrap.enrich.company({ domain: 'example.com' }, { idempotencyKey: 'key-4' }));
      expect(r.error).toBeUndefined();
      expect(calls).toHaveLength(2);
    });

    it('a reused key with another body is a ConflictError, not retried', async () => {
      const { skrap, calls } = client([{ status: 409, body: { error: 'already used', code: 'IDEMPOTENCY_KEY_REUSED' } }]);
      const r = await settle(skrap.lists.create({ name: 'Q2' }, { idempotencyKey: 'key-5' }));
      expect(r.error).toBeInstanceOf(ConflictError);
      expect((r.error as ConflictError).code).toBe('IDEMPOTENCY_KEY_REUSED');
      expect(calls).toHaveLength(1);
    });
  });
});

describe('enrich.decisionMakers', () => {
  it('posts the company, role, titles and limit', async () => {
    const body = {
      found: true,
      company: { name: 'Example Inc', domain: 'example.com', linkedinUrl: null },
      role: 'sales',
      tiers: [['Chief Revenue Officer'], ['VP Sales']],
      people: [
        { fullName: 'Jane Doe', firstName: 'Jane', lastName: 'Doe', title: 'VP Sales', seniority: 'vp', tier: 2, linkedinUrl: null, location: null, email: { address: 'jane.doe@example.com', status: 'valid' } },
      ],
      withEmail: 1,
      withoutEmailHidden: 0,
      creditsCharged: 1,
      requestId: 'req_dm',
    };
    const { skrap, calls } = client([{ body }]);
    const params = { domain: 'example.com', role: 'sales', titles: ['Head of Revenue'], country: ['US'], limit: 3 };
    const r = await skrap.enrich.decisionMakers(params);
    expect(calls[0]!.method).toBe('POST');
    expect(calls[0]!.url).toBe(`${BASE}/api/v2/enrich/decision-makers`);
    expect(calls[0]!.body).toEqual(params);
    expect(r.people[0]!.email?.address).toBe('jane.doe@example.com');
    expect(r.withEmail).toBe(1);
  });

  it('is not retried after a network error (it can charge)', async () => {
    vi.useFakeTimers();
    try {
      const { skrap, calls } = client([new TypeError('fetch failed')]);
      const r = await settle(skrap.enrich.decisionMakers({ domain: 'example.com', role: 'sales' }));
      expect(r.error).toBeInstanceOf(APIConnectionError);
      expect(calls).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('domainSearch', () => {
  const answer = {
    found: true,
    domain: 'example.com',
    company: { name: 'Example Inc', domain: 'example.com', industry: null, size: null, employeeCount: 320, headquarters: null, founded: null, revenue: null, linkedinUrl: null, logoUrl: null },
    emailFormat: { formats: [{ format: '{first}.{last}', share: 0.82 }], evidence: '100+', other: 0.18, catchAll: false },
    people: [{ id: 'in:jane-doe', name: 'Jane Doe', firstName: 'Jane', lastName: 'Doe', title: 'VP Sales', location: null, linkedinUrl: null }],
    page: 2,
    pageSize: 25,
    total: 140,
    hasMore: true,
    filters: { seniority: ['vp', 'director'], department: ['sales'] },
    creditsCharged: 1,
    requestId: 'req_ds',
  };

  it('GETs /api/v2/domain-search with comma-joined filters', async () => {
    const { skrap, calls } = client([{ body: answer }]);
    const r = await skrap.domainSearch({ domain: 'example.com', seniority: ['vp', 'director'], department: ['sales'], page: 2 });
    expect(calls[0]!.method).toBe('GET');
    expect(calls[0]!.url).toBe(`${BASE}/api/v2/domain-search?domain=example.com&seniority=vp%2Cdirector&department=sales&page=2`);
    expect(calls[0]!.body).toBeUndefined();
    expect(r.emailFormat?.formats[0]!.format).toBe('{first}.{last}');
    expect(r.people[0]!.id).toBe('in:jane-doe');
    expect(r.creditsCharged).toBe(1);
  });

  it('accepts a domain string, a company name or a LinkedIn id', async () => {
    const { skrap, calls } = client([{ body: answer }, { body: answer }, { body: answer }]);
    await skrap.domainSearch('example.com');
    await skrap.domainSearch({ company: 'Example Inc' });
    await skrap.domainSearch({ companyLinkedinId: 'https://www.linkedin.com/company/example' });
    expect(calls.map((c) => c.url.replace(BASE, ''))).toEqual([
      '/api/v2/domain-search?domain=example.com',
      '/api/v2/domain-search?company=Example+Inc',
      '/api/v2/domain-search?companyLinkedinId=https%3A%2F%2Fwww.linkedin.com%2Fcompany%2Fexample',
    ]);
  });

  it('refuses a call without a company, without a request', async () => {
    const { skrap, calls } = client([]);
    await expect(skrap.domainSearch({ page: 1 })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(skrap.domainSearch('  ')).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(calls).toHaveLength(0);
  });
});

describe('search', () => {
  const page = {
    success: true,
    results: [{ id: 'in:jane-doe', name: 'Jane Doe', about: 'VP Sales', company: 'Example GmbH' }],
    total: 50,
    pageSize: 25,
    status: 'partial',
    continuationToken: 'tok_1',
    quota: { counted: true },
  };

  it('leads posts the search body', async () => {
    const { skrap, calls } = client([{ body: page }]);
    const params = {
      searchKind: 'prospect' as const,
      filters: { seniority: { include: ['300', '220'] }, location: { include: [{ id: '101282230', text: 'Germany' }] } },
      page: 1,
    };
    const r = await skrap.search.leads(params);
    expect(calls[0]!.method).toBe('POST');
    expect(calls[0]!.url).toBe(`${BASE}/api/v1/search/leads`);
    expect(calls[0]!.body).toEqual(params);
    expect(r.status).toBe('partial');
    expect(r.continuationToken).toBe('tok_1');
  });

  it('companies sets searchKind company', async () => {
    const { skrap, calls } = client([{ body: { ...page, status: 'complete' } }]);
    await skrap.search.companies({ filters: { year_founded: { min: 2018 } } });
    expect(calls[0]!.body).toEqual({ filters: { year_founded: { min: 2018 } }, searchKind: 'company' });
  });

  it('continuePage posts the token and is not retried after a network error', async () => {
    const { skrap, calls } = client([{ body: { ...page, status: 'complete' } }]);
    await skrap.search.continuePage('tok_1');
    expect(calls[0]!.url).toBe(`${BASE}/api/v1/search/leads/continue`);
    expect(calls[0]!.body).toEqual({ continuationToken: 'tok_1' });
    await expect(skrap.search.continuePage('')).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    vi.useFakeTimers();
    try {
      const second = client([new TypeError('fetch failed')]);
      const r = await settle(second.skrap.search.continuePage('tok_2'));
      expect(r.error).toBeInstanceOf(APIConnectionError);
      expect(second.calls).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('filters and typeahead are GETs', async () => {
    const { skrap, calls } = client([
      { body: { success: true, definitions: [], catalog: [{ filter_type: 'seniority', value_id: '300', label: 'Vice President', sort_order: 5 }] } },
      { body: { success: true, suggestions: [{ id: '2135371', text: 'Stripe', match: 'exact' }] } },
    ]);
    const f = await skrap.search.filters();
    const t = await skrap.search.typeahead({ entity: 'company', q: 'stripe' });
    expect(calls.map((c) => `${c.method} ${c.url.replace(BASE, '')}`)).toEqual([
      'GET /api/v1/search/filters',
      'GET /api/v1/search/typeahead?entity=company&q=stripe',
    ]);
    expect(f.catalog[0]!.value_id).toBe('300');
    expect(t.suggestions[0]!.text).toBe('Stripe');
  });

  it('leadEmail posts the name and company for the row id', async () => {
    const { skrap, calls } = client([
      { body: { emails: [{ email: 'jane.doe@example.com', status: 'valid' }], domainStatus: 'valid', domain: 'example.com', requestId: 'req_l', pendingRefinement: false } },
    ]);
    const r = await skrap.search.leadEmail('in:jane-doe', { name: 'Jane Doe', domain: 'example.com' });
    expect(calls[0]!.url).toBe(`${BASE}/api/v1/search/leads/in%3Ajane-doe/email`);
    expect(calls[0]!.body).toEqual({ name: 'Jane Doe', domain: 'example.com' });
    expect(r.emails[0]!.email).toBe('jane.doe@example.com');
    await expect(skrap.search.leadEmail('in:x', { name: ' ' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(skrap.search.leadEmail('', { name: 'X' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(calls).toHaveLength(1);
  });
});

describe('usage', () => {
  const item = {
    id: 'u1',
    kind: 'request',
    timestamp: '2026-11-14T09:12:44.120Z',
    endpoint: '/api/v2/verify-email',
    tool: 'verify',
    status: 'success',
    credits: 1,
    rows: null,
    apiKeyId: 'k1',
    apiKeyName: 'Production',
    userId: 'u0',
    userEmail: 'you@company.com',
    requestId: 'req_1',
    sandbox: false,
  };
  const totals = { credits: 2, requests: 2, bulkJobs: 0 };
  const range = { from: '2026-11-01T00:00:00.000Z', to: '2026-11-14T23:59:59.999Z' };

  it('list passes the filters as query parameters', async () => {
    const { skrap, calls } = client([{ body: { items: [item], nextCursor: null, totals, range } }]);
    const r = await skrap.usage.list({
      from: '2026-11-01',
      to: new Date('2026-11-14T23:59:59.999Z'),
      tool: ['verify', 'bulk'],
      kind: 'request',
      apiKeyId: 'k1',
      memberId: 'm1',
      limit: 50,
      cursor: 'c0',
    });
    const url = new URL(calls[0]!.url);
    expect(calls[0]!.method).toBe('GET');
    expect(url.pathname).toBe('/api/v2/usage');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      from: '2026-11-01',
      to: '2026-11-14T23:59:59.999Z',
      tool: 'verify,bulk',
      kind: 'request',
      apiKeyId: 'k1',
      memberId: 'm1',
      limit: '50',
      cursor: 'c0',
    });
    expect(r.items[0]!.credits).toBe(1);
    expect(r.totals.credits).toBe(2);
  });

  it('list without params sends no query', async () => {
    const { skrap, calls } = client([{ body: { items: [], nextCursor: null, totals, range } }]);
    await skrap.usage.list();
    expect(calls[0]!.url).toBe(`${BASE}/api/v2/usage`);
  });

  it('iterItems follows nextCursor', async () => {
    const { skrap, calls } = client([
      { body: { items: [item, { ...item, id: 'u2' }], nextCursor: 'c1', totals, range } },
      { body: { items: [{ ...item, id: 'u3' }], nextCursor: null, totals, range } },
    ]);
    const ids: string[] = [];
    for await (const i of skrap.usage.iterItems({ tool: 'verify', pageSize: 2 })) ids.push(i.id);
    expect(ids).toEqual(['u1', 'u2', 'u3']);
    expect(new URL(calls[0]!.url).searchParams.get('limit')).toBe('2');
    expect(new URL(calls[0]!.url).searchParams.get('cursor')).toBeNull();
    expect(new URL(calls[1]!.url).searchParams.get('cursor')).toBe('c1');
  });

  it('export returns the CSV, row count, truncation flag and filename', async () => {
    const csv = 'timestamp,kind,tool,endpoint,status,credits,rows,api_key_name,api_key_id,member_email,member_id,request_id,sandbox\n2026-11-14T09:12:44.120Z,request,verify,/api/v2/verify-email,success,1,,Production,k1,you@company.com,u0,req_1,false\n';
    const { skrap, calls } = client([
      {
        text: csv,
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="skrap-usage-2026-11-01-2026-11-14.csv"',
          'x-skrap-rows': '1',
          'x-skrap-truncated': 'true',
        },
      },
      { text: csv, headers: { 'content-type': 'text/csv' } },
    ]);
    const r = await skrap.usage.export({ from: '2026-11-01', to: '2026-11-14', tool: 'enrichment' });
    expect(calls[0]!.url).toBe(`${BASE}/api/v2/usage/export?from=2026-11-01&to=2026-11-14&tool=enrichment`);
    expect(r.csv).toBe(csv);
    expect(r.rows).toBe(1);
    expect(r.truncated).toBe(true);
    expect(r.filename).toBe('skrap-usage-2026-11-01-2026-11-14.csv');
    const plain = await skrap.usage.export();
    expect(plain.rows).toBe(1);
    expect(plain.truncated).toBe(false);
    expect(plain.filename).toBeNull();
  });
});
