import { type ClientOptions, HttpClient, type RequestOptions, type WithResponse, sleep, withMeta } from './core';
import { SkrapError } from './errors';
import { AccountResource, Bulk, Enrich, Lists, Search, Tasks, Usage, Webhooks, seg } from './resources';
import type {
  DomainSearchParams,
  DomainSearchResponse,
  FindEmailParams,
  FindEmailResponse,
  FindRefinementResponse,
  VerifyEmailParams,
  VerifyEmailResponse,
} from './types';

export interface WaitForRefinementOptions {
  /** Delay between polls in ms (default 2000). */
  intervalMs?: number;
  /** Give up after this many ms (default 120000). */
  timeoutMs?: number;
  signal?: AbortSignal;
}

/** Options of `findEmail`: the usual request options plus a client budget. */
export interface FindEmailOptions extends RequestOptions {
  /**
   * Answer within this many ms (sent as the `x-skrap-budget-ms` header; the API uses at least
   * 3000, and ignores a budget not shorter than its own of about 50 s). A find that is not done
   * by then keeps running on the API, and you get `status: 'unknown'`, `retryable: true`,
   * `deferred: true` (free). Send the same request again to collect the answer: it joins the
   * running find instead of starting a new one.
   */
  budgetMs?: number;
}

/**
 * Skrap.ai API client.
 *
 * ```ts
 * import { Skrap } from 'skrap-ai';
 * const skrap = new Skrap(); // reads SKRAP_API_KEY
 * const result = await skrap.verifyEmail('jane@example.com');
 * ```
 */
export class Skrap {
  /** Enrichment: reverse email, person, company, company contacts, decision makers. */
  readonly enrich: Enrich;
  /** Lead and company search, its filters, and the email of a result row. */
  readonly search: Search;
  /** Start bulk verify / find jobs. */
  readonly bulk: Bulk;
  /** Bulk job status, results, download, pause / resume / cancel. */
  readonly tasks: Tasks;
  /** Lists of prospects and companies. */
  readonly lists: Lists;
  /** The key's owner and credit balance. */
  readonly account: AccountResource;
  /** Webhook subscriptions and signature checks. */
  readonly webhooks: Webhooks;
  /** What your keys and team spent: paged list and CSV export. */
  readonly usage: Usage;

  readonly #http: HttpClient;

  constructor(options: ClientOptions = {}) {
    this.#http = new HttpClient(options);
    this.enrich = new Enrich(this.#http);
    this.search = new Search(this.#http);
    this.bulk = new Bulk(this.#http);
    this.tasks = new Tasks(this.#http);
    this.lists = new Lists(this.#http);
    this.account = new AccountResource(this.#http);
    this.webhooks = new Webhooks(this.#http);
    this.usage = new Usage(this.#http);
  }

  /** API origin in use, e.g. https://api.skrap.ai. */
  get baseUrl(): string {
    return this.#http.baseUrl;
  }

  /**
   * Verify one email address against its mail server.
   * Charged (1 credit) only when the result is valid or risky.
   */
  async verifyEmail(params: VerifyEmailParams | string, opts?: RequestOptions): Promise<WithResponse<VerifyEmailResponse>> {
    const body = typeof params === 'string' ? { email: params } : params;
    if (!body || typeof body.email !== 'string' || !body.email.trim()) {
      throw new SkrapError('email is required', { code: 'VALIDATION_ERROR' });
    }
    const r = await this.#http.request(
      { method: 'POST', path: '/api/v2/verify-email', body, idempotent: true, acceptsIdempotencyKey: true },
      opts,
    );
    return withMeta(r.data as VerifyEmailResponse, r.meta);
  }

  /**
   * Find and verify the work email of a person at a company. Give a domain when you have one
   * (best results) or a company name. Charged (1 credit) only when a valid or risky email is found.
   *
   * When `pendingRefinement` is true the answer is not final (and not charged yet): call
   * `waitForFindRefinement(result.requestId)`. With `{ budgetMs }` the call answers within that
   * time; a find that needs longer comes back `deferred: true` (free): send it again for the answer.
   */
  async findEmail(params: FindEmailParams, opts: FindEmailOptions = {}): Promise<WithResponse<FindEmailResponse>> {
    const { budgetMs, ...requestOpts } = opts;
    if (budgetMs !== undefined) {
      if (!Number.isFinite(budgetMs) || budgetMs <= 0) {
        throw new SkrapError('budgetMs must be a positive number of milliseconds', { code: 'VALIDATION_ERROR' });
      }
      requestOpts.headers = { ...(requestOpts.headers ?? {}), 'x-skrap-budget-ms': String(Math.round(budgetMs)) };
    }
    const r = await this.#http.request(
      { method: 'POST', path: '/api/v2/find-email', body: params, idempotent: true, acceptsIdempotencyKey: true },
      requestOpts,
    );
    return withMeta(r.data as FindEmailResponse, r.meta);
  }

  /**
   * A company domain (or name, or LinkedIn company id) in: the company, its email format and one
   * page of 25 people (without emails; get one with `search.leadEmail(person.id, ...)`).
   * 1 credit when a company or people come back; nothing found is free, and so is the same page
   * again inside your plan's repeat window.
   */
  async domainSearch(params: DomainSearchParams | string, opts?: RequestOptions): Promise<WithResponse<DomainSearchResponse>> {
    const p: DomainSearchParams = typeof params === 'string' ? { domain: params } : params ?? {};
    const given = (v: string | undefined) => typeof v === 'string' && v.trim() !== '';
    if (!given(p.domain) && !given(p.company) && !given(p.companyLinkedinId)) {
      throw new SkrapError('domain, company or companyLinkedinId is required', { code: 'VALIDATION_ERROR' });
    }
    const list = (v: string[] | undefined) => (v && v.length ? v.join(',') : undefined);
    const r = await this.#http.request(
      {
        method: 'GET',
        path: '/api/v2/domain-search',
        query: {
          domain: p.domain,
          company: p.company,
          companyLinkedinId: p.companyLinkedinId,
          seniority: list(p.seniority),
          department: list(p.department),
          page: p.page,
        },
        idempotent: true,
      },
      opts,
    );
    return withMeta(r.data as DomainSearchResponse, r.meta);
  }

  /** Current state of a find that returned `pendingRefinement: true`. */
  async getFindRefinement(requestId: string, opts?: RequestOptions): Promise<WithResponse<FindRefinementResponse>> {
    const r = await this.#http.request(
      { method: 'GET', path: `/api/v1/find-email/refinement/${seg(requestId, 'requestId')}`, idempotent: true },
      opts,
    );
    return withMeta(r.data as FindRefinementResponse, r.meta);
  }

  /** Poll `getFindRefinement` until the answer is ready. */
  async waitForFindRefinement(requestId: string, options: WaitForRefinementOptions = {}): Promise<WithResponse<FindRefinementResponse>> {
    const interval = options.intervalMs ?? 2000;
    const timeout = options.timeoutMs ?? 120_000;
    const deadline = Date.now() + timeout;
    for (;;) {
      const r = await this.getFindRefinement(requestId, { signal: options.signal });
      if (r.ready) return r;
      if (Date.now() + interval > deadline) {
        throw new SkrapError(`Find ${requestId} still pending after ${timeout} ms`, { code: 'WAIT_TIMEOUT', retryable: true, body: r });
      }
      await sleep(interval, options.signal);
    }
  }

  /** Never print the API key. */
  toJSON(): Record<string, unknown> {
    return { baseUrl: this.baseUrl };
  }
}
