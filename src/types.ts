/**
 * Request and response models for the Skrap.ai API.
 *
 * Response types describe the documented fields. The API may add fields over time; they are
 * passed through untouched, so treat these types as "at least these fields".
 */

/* ------------------------------------------------------------------ shared */

/** Deliverability of an email address. */
export type EmailStatus = 'valid' | 'risky' | 'invalid' | 'unknown';

/** Present when the answer was a free repeat of a lookup you already paid for. */
export interface RepeatInfo {
  free: true;
  /** When the original (charged) lookup happened, ISO 8601. */
  firstChargedAt: string;
}

export interface Location {
  city: string | null;
  region: string | null;
  country: string | null;
}

export interface CompanyRef {
  name: string | null;
  domain: string | null;
  linkedinUrl: string | null;
}

/* ------------------------------------------------------------------ verify */

export interface VerifyEmailParams {
  /** Address to verify. */
  email: string;
}

export interface VerifyChecks {
  syntax: boolean;
  /** null when the domain's DNS could not be read. */
  mxFound: boolean | null;
  smtp: 'accepted' | 'rejected' | 'inconclusive' | 'not_checked';
  /** null when not known. */
  catchAll: boolean | null;
  disposable: boolean;
  roleAccount: boolean;
  freeProvider: boolean;
}

export type RiskReason = 'catch_all' | 'catch_all_unconfirmed' | 'role_account' | 'disposable';

export interface VerifyEmailResponse {
  email: string;
  status: EmailStatus;
  /** true: the answer is `unknown` for a temporary reason, try again later. */
  retryable: boolean;
  domainInfo?: { domain: string; hasMxRecords: boolean };
  /** 95 valid, 10 to 70 risky (by risk reason), 0 invalid, null unknown. */
  score: number | null;
  checks: VerifyChecks;
  /** Only for risky answers. */
  riskReasons: Array<RiskReason | (string & {})>;
  /** Typo hint, e.g. "jane@gmail.com" for "jane@gmial.com". */
  didYouMean: string | null;
  /** ID of this call; the same as the X-Request-Id header. */
  requestId?: string;
  repeat?: RepeatInfo;
  /** true: a test address at sandbox.skrap.ai, answered from fixed rules (free). */
  sandbox?: boolean;
}

/* ------------------------------------------------------------------ find */

export interface FindEmailParams {
  /** First name (or give `fullName`). */
  firstName?: string;
  /** Last name (or give `fullName`). */
  lastName?: string;
  /** Split into first and last name when `firstName` is empty. */
  fullName?: string;
  /** Company domain, e.g. example.com. Best results. */
  domain?: string;
  /** Company name, when you have no domain. */
  company?: string;
  /** Optional HQ hint that helps match a company name. */
  location?: string;
  /** Optional LinkedIn profile URL (linkedin.com/in/...) of the person; helps match records. */
  linkedinUrl?: string;
}

export interface FoundEmail {
  email: string;
  status: EmailStatus;
}

export interface CompanySuggestion {
  name: string | null;
  domain: string | null;
  employeeCount: number | string | null;
}

export interface CompanyResolution {
  input: string | null;
  resolvedDomain: string | null;
  companyName: string | null;
  needsConfirmation?: boolean;
  suggestions?: CompanySuggestion[];
}

/** Where a found address came from. */
export type FindSource = 'mail_server' | 'email_format' | 'best_guess' | 'records' | 'web';

export interface FindEmailResponse {
  /** The best address found, or null. */
  email?: string | null;
  status?: EmailStatus;
  /** Confidence 0-100 that the address is the person's mailbox; null without an address. */
  score?: number | null;
  /** The domain accepts any address, so no mailbox can be proven there; null when not known. */
  catchAll?: boolean | null;
  source?: FindSource | (string & {}) | null;
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
  /** Company domain searched (as sent, or resolved from `company`). */
  domain?: string | null;
  /** Company name, when the `company` sent matched one exactly. */
  companyName?: string | null;
  /** The address(es) found, best first (at most one today). */
  emails: FoundEmail[];
  domainStatus: EmailStatus;
  /**
   * true: a slow mail server is still answering. Not charged yet; poll
   * `getFindRefinement(requestId)` (or use `waitForFindRefinement`) until `ready` is true.
   */
  pendingRefinement?: boolean;
  requestId: string;
  /** true: `unknown` for a temporary reason; try again later. */
  retryable?: boolean;
  /**
   * true: the find outlived your `budgetMs` and is still running on the API (not charged).
   * Send the same request again to get its answer.
   */
  deferred?: boolean;
  companyResolution?: CompanyResolution;
  /** A company name matched several companies: resend with one of the suggested domains. */
  needsCompanyConfirmation?: boolean;
  suggestions?: CompanySuggestion[];
  repeat?: RepeatInfo;
  /** true: a sandbox.skrap.ai test request, answered from fixed rules (free). */
  sandbox?: boolean;
}

export interface FindRefinementResponse {
  ready: boolean;
  email?: string;
  status?: EmailStatus;
  domainStatus?: EmailStatus;
  retryable?: boolean;
}

/* ------------------------------------------------------------------ enrichment */

export interface EnrichJob {
  title: string | null;
  company: CompanyRef;
  startDate: string | null;
  endDate: string | null;
  current: boolean;
}

export interface EnrichEducation {
  school: string;
  degree: string | null;
  startYear: number | null;
  endYear: number | null;
}

export interface EnrichPerson {
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  headline: string | null;
  linkedinUrl: string | null;
  location: Location;
  currentJob: EnrichJob | null;
  /** Up to 15 jobs, in profile order. */
  experience: EnrichJob[];
  education: EnrichEducation[];
  skills: string[];
}

export type EmailProvider =
  | 'google_workspace'
  | 'microsoft_365'
  | 'zoho'
  | 'proofpoint'
  | 'mimecast'
  | 'barracuda'
  | 'other';

export interface EnrichCompany {
  name: string;
  domain: string | null;
  website: string | null;
  linkedinUrl: string | null;
  industry: string | null;
  type: string | null;
  size: string | null;
  employees: number | null;
  revenueRange: string | null;
  foundedYear: number | null;
  description: string | null;
  location: Location;
  followers: number | null;
  /** Who hosts the company's email (null: not known). */
  emailProvider: EmailProvider | null;
  /** false: the domain has no mail servers; null: not known. */
  acceptsEmail: boolean | null;
}

export interface HeadcountBreakdownRow {
  name: string;
  count: number;
  percent: number;
}

export interface HeadcountBreakdown {
  total: number | null;
  departments: HeadcountBreakdownRow[];
  countries: HeadcountBreakdownRow[];
}

interface EnrichCharge {
  /** Credits charged for this call (0 when nothing was found). */
  creditsCharged: number;
  requestId: string;
  /** true: a sandbox test input, answered from a fixed record (free). */
  sandbox?: boolean;
}

export interface ReverseEmailParams {
  /** Work email address (personal mailbox providers such as Gmail are refused). */
  email: string;
  /** Also return the full company profile (+1 credit when found). */
  includeCompany?: boolean;
}

export interface ReverseEmailResponse extends EnrichCharge {
  found: boolean;
  email?: string;
  /** false: the address belongs to a previous employer. */
  emailMatchesCurrentJob?: boolean;
  person: EnrichPerson | null;
  /** The person's current company. */
  company?: CompanyRef | null;
  /** Full company profile, with `includeCompany: true`. */
  companyProfile?: EnrichCompany | null;
}

export interface EnrichPersonParams {
  /** Profile URL, e.g. https://www.linkedin.com/in/jane-doe. */
  linkedinUrl: string;
  /** Look up the work email at the current employer (default true, +1 credit when returned). */
  includeEmail?: boolean;
}

export interface EnrichPersonResponse extends EnrichCharge {
  found: boolean;
  person: EnrichPerson | null;
  /** null when none on record. */
  workEmail?: { address: string; status: EmailStatus } | null;
}

export interface EnrichCompanyParams {
  /** Company domain (a website URL or an email address also works). */
  domain?: string;
  /** LinkedIn company URL, when you have no domain. */
  linkedinUrl?: string;
  /** Headcount by department and by country (+1 credit). */
  includeBreakdown?: boolean;
}

export interface EnrichCompanyResponse extends EnrichCharge {
  found: boolean;
  company: EnrichCompany | null;
  headcountBreakdown?: HeadcountBreakdown | null;
}

export type Seniority = 'c_suite' | 'vp' | 'director' | 'manager' | 'staff' | 'other';

export type Department =
  | 'sales'
  | 'marketing'
  | 'engineering'
  | 'it'
  | 'finance'
  | 'operations'
  | 'human_resources'
  | 'legal'
  | 'customer_service'
  | 'management'
  | 'research'
  | 'purchasing'
  | 'supply_chain'
  | 'manufacturing'
  | 'healthcare'
  | 'education'
  | 'public_sector'
  | 'science'
  | 'creative'
  | 'construction'
  | 'writing'
  | 'other';

export interface CompanyContactsParams {
  /** Company domain (or give `linkedinUrl`). */
  domain?: string;
  /** LinkedIn company URL (or give `domain`). */
  linkedinUrl?: string;
  seniority?: Array<Seniority | (string & {})>;
  department?: Array<Department | (string & {})>;
  /** ISO 2-letter country codes, e.g. ["US", "GB"]. */
  country?: string[];
  /** Only people who started in the last 90 days. */
  recentHires?: boolean;
  /** People per page, 1 to 25 (default 10). Trimmed to what your balance covers. */
  limit?: number;
  /** Page number (default 1, up to 40). */
  page?: number;
  /** Work emails (default true, no extra cost). */
  includeEmails?: boolean;
}

export interface CompanyContact {
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  title: string | null;
  headline: string | null;
  linkedinUrl: string | null;
  location: Location;
  startDate: string | null;
  /** null when none on record. */
  email: { address: string; status: EmailStatus } | null;
}

export interface CompanyContactsResponse extends EnrichCharge {
  found: boolean;
  company: CompanyRef | null;
  page: number;
  totalPages: number;
  people: CompanyContact[];
}

export type DecisionMakerRole = 'founder_ceo' | 'sales' | 'marketing' | 'engineering' | 'hr' | 'finance' | 'operations';

export interface DecisionMakersParams {
  /** Company domain (or give `linkedinUrl`). */
  domain?: string;
  /** LinkedIn company URL (or give `domain`). */
  linkedinUrl?: string;
  /** A role preset; each one tries its job titles from the most senior down. */
  role?: DecisionMakerRole | (string & {});
  /**
   * Your own job titles in order of preference, up to 10 (each one is a tier; with a role they
   * come first). Put a title in [brackets] to match it exactly.
   */
  titles?: string[];
  /** Where the people live: ISO 2-letter country codes, e.g. ["US", "GB"]. */
  country?: string[];
  /** People to return, 1 to 10 (default 3). Trimmed to what your balance covers. */
  limit?: number;
}

export type DecisionMakerSeniority = 'founder' | 'c_suite' | 'vp' | 'head' | 'director' | 'manager' | 'staff';

export interface DecisionMaker {
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  title: string | null;
  seniority: DecisionMakerSeniority | (string & {}) | null;
  /** Which tier of titles matched (1 = your first choice). */
  tier: number;
  /** null for people without an email. */
  linkedinUrl: string | null;
  /** null for people without an email. */
  location: Location | null;
  /** A verified work email (charged); null: none found (free, name and title only). */
  email: { address: string; status: EmailStatus } | null;
}

export interface DecisionMakersResponse extends EnrichCharge {
  found: boolean;
  company: CompanyRef | null;
  /** The role preset used, or "custom". */
  role: string;
  /** The job titles tried, in order (each inner list is one tier). */
  tiers: string[][];
  /** Best match first. */
  people: DecisionMaker[];
  /** People with a verified work email (what you were charged for). */
  withEmail: number;
  /** More people without an email that were found but not shown. */
  withoutEmailHidden: number;
}

/* ------------------------------------------------------------------ domain search */

export type DomainSearchSeniority = 'c_suite' | 'vp' | 'director' | 'manager' | 'staff';

export interface DomainSearchParams {
  /** Company domain, e.g. example.com (a website URL or an email address also works). */
  domain?: string;
  /** Company name (2 to 120 characters), when you have no domain. */
  company?: string;
  /** LinkedIn company id or URL (linkedin.com/company/...). */
  companyLinkedinId?: string;
  seniority?: Array<DomainSearchSeniority | (string & {})>;
  department?: Array<Department | (string & {})>;
  /** Page of people, 1 to 20 (default 1). */
  page?: number;
}

export interface DomainSearchCompany {
  name: string;
  domain: string | null;
  industry: string | null;
  size: string | null;
  employeeCount: number | string | null;
  headquarters: string | null;
  founded: string | null;
  revenue: string | null;
  linkedinUrl: string | null;
  logoUrl: string | null;
}

export interface EmailFormatShare {
  /** Pattern: {first}, {last}, {f} (first initial), {l} (last initial), e.g. {first}.{last}. */
  format: string;
  /** Share of confirmed addresses using it. */
  share: number;
}

export interface DomainEmailFormat {
  formats: EmailFormatShare[];
  /** Confirmed addresses behind the shares (bucketed): 5+, 25+, 100+, 500+. */
  evidence: string;
  other?: number;
  catchAll: boolean | null;
}

export interface DomainEmailFormatInfo {
  /** catch_all: the domain accepts any address; not_enough_confirmed: too few confirmed addresses yet. */
  reason: 'catch_all' | 'not_enough_confirmed';
  catchAll: boolean | null;
  /** The pattern tried first at this company (no share known), or null. */
  likelyFormat: string | null;
}

export interface DomainSearchPerson {
  /** Pass to `search.leadEmail(id, ...)` to get the email. */
  id: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  /** null for a person known by name only. */
  title: string | null;
  location: string | null;
  linkedinUrl: string | null;
}

export interface DomainSearchResponse {
  /** A company or people came back (what the credit is for). */
  found: boolean;
  domain: string | null;
  company: DomainSearchCompany | null;
  /** Present once enough addresses at the company are confirmed; otherwise read `emailFormatInfo`. */
  emailFormat: DomainEmailFormat | null;
  emailFormatInfo?: DomainEmailFormatInfo;
  people: DomainSearchPerson[];
  page: number;
  pageSize: number;
  /** People known at the company (an estimate past the pages read). */
  total: number;
  hasMore: boolean;
  filters: { seniority: string[]; department: string[] };
  /** 0 or 1. */
  creditsCharged: number;
  requestId: string;
  repeat?: RepeatInfo;
  /** true: the sandbox test company (free). */
  sandbox?: boolean;
}

/* ------------------------------------------------------------------ lead and company search */

export type SearchKind = 'prospect' | 'company';

/** A company or place: an id from `search.typeahead`, or a plain name that is looked up for you. */
export type SearchEntityRef = string | { id: string; text?: string };

/**
 * One filter value. Entity filters (location, company_hq, current_company) take
 * `{ include: [{ id, text }], exclude }`; option filters (seniority, department, headcount,
 * industry, revenue, funding_round, email_provider, recent_hire) `{ include: [ids] }`;
 * free-text filters `{ include: [words], exclude }`; ranges `{ min, max }`.
 * `search.filters()` lists every filter and its option ids.
 */
export interface SearchFilterValue {
  include?: SearchEntityRef[];
  exclude?: SearchEntityRef[];
  min?: number;
  max?: number;
}

export type SearchFilters = Record<string, SearchFilterValue>;

export interface SearchParams {
  /** Free text: job title words on a people search; a company name or what it does on a company search. */
  keywords?: string;
  /** Filters keyed by filter type (see `search.filters()`). */
  filters?: SearchFilters;
  /** Page number from 1 (default 1). Later pages of a counted search are free. */
  page?: number;
  /** Run live instead of returning the stored copy of a search you already made (always counts). */
  refresh?: boolean;
  /** Convenience: a person's name (people) or a company name (companies). */
  name?: string;
  /** Convenience: job title text. */
  jobTitle?: string;
  /** Convenience: a place name. */
  location?: string;
  /** Convenience: a company name. */
  currentCompany?: string;
}

export interface SearchLeadsParams extends SearchParams {
  /** prospect (people, default) or company. */
  searchKind?: SearchKind;
}

export interface SearchResultRow {
  /** Row id. For a person, pass it to `search.leadEmail(id, ...)`. */
  id: string;
  name: string;
  about?: string;
  company?: string;
  location?: string;
  linkedinUrl?: string;
  domain?: string;
  industry?: string;
  headcount?: string;
  companyLinkedinId?: string;
  companyType?: string;
  headquarters?: string;
  founded?: string;
  leadsAvailable?: number;
}

export interface SearchResponse {
  success: boolean;
  results: SearchResultRow[];
  /** Matches found (an estimate on large searches). */
  total: number;
  pageSize: number;
  /** partial: more rows of this page are loading; call `search.continuePage(continuationToken)`. */
  status: 'complete' | 'partial';
  /** Only with status partial. Valid for 5 minutes, for one call. */
  continuationToken?: string;
  fingerprint?: string;
  quota?: { counted: boolean };
  /** Only when the page came from the stored copy of a search you already made (free). */
  repeat?: { free: true; firstSearchedAt: string; windowDays: number };
  /** true: the sandbox test company (free). */
  sandbox?: boolean;
}

export interface SearchFilterDefinition {
  filter_type: string;
  label: string;
  section: string;
  control_kind: string;
  value_shape: string;
  supports_exclude: boolean;
  sort_order: number;
  meta: Record<string, unknown>;
}

export interface SearchFilterOption {
  filter_type: string;
  value_id: string;
  label: string;
  sort_order: number;
}

export interface SearchFiltersResponse {
  success: boolean;
  definitions: SearchFilterDefinition[];
  catalog: SearchFilterOption[];
}

export interface TypeaheadParams {
  entity: 'company' | 'location';
  /** What the user typed, 2 to 80 characters. */
  q: string;
}

export interface TypeaheadSuggestion {
  id: string;
  text: string;
  linkedinId?: string;
  match?: 'exact' | 'prefix' | 'word' | 'similar';
}

export interface TypeaheadResponse {
  success: boolean;
  suggestions: TypeaheadSuggestion[];
}

export interface LeadEmailParams {
  /** The person's full name (the row's `name`). */
  name: string;
  /** Company domain (best), or give `company` / `companyLinkedinId`. */
  domain?: string;
  company?: string;
  companyLinkedinId?: string;
  /** The person's LinkedIn profile URL, when known. */
  linkedinUrl?: string;
}

export interface LeadEmailResponse {
  emails: FoundEmail[];
  status?: EmailStatus;
  domainStatus: EmailStatus;
  /** The company domain searched. */
  domain: string;
  requestId: string;
  /** true: not final yet (and not charged yet); poll `getFindRefinement(requestId)`. */
  pendingRefinement: boolean;
  retryable?: boolean;
  repeat?: RepeatInfo;
}

/* ------------------------------------------------------------------ usage */

export type UsageTool = 'verify' | 'find' | 'search' | 'enrichment' | 'bulk-verify' | 'bulk-find' | 'other';
export type UsageKind = 'request' | 'bulk_job';
/** Tool filter values: the tools, plus bulk (both bulk tools) and enrich (= enrichment). */
export type UsageToolFilter = UsageTool | 'bulk' | 'enrich';

export interface UsageParams {
  /** Start: a Date, YYYY-MM-DD (UTC) or an ISO timestamp. Default: 30 days before `to`. */
  from?: string | Date;
  /** End: a Date, YYYY-MM-DD (the whole day, UTC) or an ISO timestamp. Default: now. Up to 366 days after `from`. */
  to?: string | Date;
  /** One tool or several. verify and find include their bulk jobs. */
  tool?: UsageToolFilter | UsageToolFilter[];
  /** request (single calls) or bulk_job. */
  kind?: UsageKind;
  /** Only this endpoint, e.g. /api/v2/verify-email. */
  endpoint?: string;
  /** Only calls made with this API key. */
  apiKeyId?: string;
  /** Team owners and admins: only this member's usage. */
  memberId?: string;
}

export interface UsageListParams extends UsageParams {
  /** Items per page, 1 to 500 (default 100). */
  limit?: number;
  /** `nextCursor` of the previous page. */
  cursor?: string;
}

export interface UsageItem {
  id: string;
  kind: UsageKind;
  /** ISO 8601. */
  timestamp: string;
  endpoint: string;
  tool: UsageTool | (string & {});
  status: string;
  credits: number;
  /** Bulk jobs: rows in the job; null for single calls. */
  rows: number | null;
  apiKeyId: string | null;
  apiKeyName: string | null;
  userId: string;
  userEmail: string | null;
  requestId: string | null;
  sandbox: boolean;
}

export interface UsagePage {
  /** Newest first. */
  items: UsageItem[];
  /** Pass as `cursor` for the next page; null on the last page. */
  nextCursor: string | null;
  /** Over the whole filtered range, not just this page. */
  totals: { credits: number; requests: number; bulkJobs: number };
  range: { from: string; to: string };
}

export interface UsageCsv {
  /**
   * CSV text with the columns timestamp, kind, tool, endpoint, status, credits, rows,
   * api_key_name, api_key_id, member_email, member_id, request_id, sandbox.
   */
  csv: string;
  /** Data rows in the file. */
  rows: number;
  /** true: the range held more than 100,000 rows and the file stops there; narrow the range. */
  truncated: boolean;
  /** File name suggested by the server, when given. */
  filename: string | null;
}

/* ------------------------------------------------------------------ bulk jobs */

export type TaskStatus = 'pending' | 'processing' | 'paused' | 'completed' | 'failed' | 'cancelled';
export type TaskType = 'bulk-verify' | 'bulk-find';

export interface TaskProgress {
  total: number;
  processed: number;
  percentage: number;
}

export interface BulkVerifyParams {
  /** Up to 25,000 addresses. */
  emails: string[];
  /** Optional name shown for the job in the app. */
  listName?: string;
}

export interface BulkFindRow {
  firstName: string;
  lastName?: string;
  /** Company domain (or give `company`). */
  domain?: string;
  /** Company name (or give `domain`). */
  company?: string;
}

export interface BulkFindParams {
  /** Up to 25,000 rows; each needs a first name and a domain or company. */
  data: BulkFindRow[];
  /** Optional name shown for the job in the app. */
  listName?: string;
}

export interface BulkJobCreated {
  taskId: string;
  status: TaskStatus;
  progress: TaskProgress;
  message?: string;
}

export interface TaskControls {
  canPause: boolean;
  canResume: boolean;
  canCancel: boolean;
  stalled: boolean;
  stopping: boolean;
}

export interface Task {
  taskId: string;
  type: TaskType | (string & {});
  status: TaskStatus;
  progress: TaskProgress;
  controls?: TaskControls;
  result?: {
    fileUrl?: string;
    expiresAt?: string;
    purgedAt?: string;
    resultsExpired?: boolean;
    hasPartialResults?: boolean;
  };
  error?: { code?: string; message: string };
  metadata?: {
    creditsRequired?: number;
    creditsUsed?: number;
    creditsRefunded?: number;
    startedAt?: string;
    completedAt?: string;
    pausedAt?: string;
    cancelledAt?: string;
    estimatedTimeRemaining?: number;
    pauseReason?: string;
    listName?: string;
    notChargedRows?: number;
    [key: string]: unknown;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface TaskResultsParams {
  /** Rows to skip (default 0). */
  offset?: number;
  /** Rows per page (default 50). */
  limit?: number;
}

export interface TaskResultRow {
  email: string;
  status: EmailStatus;
  recordIndex?: number;
  firstName?: string;
  lastName?: string;
  company?: string;
  domain?: string;
}

export interface StatusCounts {
  valid: number;
  risky: number;
  invalid: number;
  unknown: number;
}

export interface TaskResultsPage {
  taskId: string;
  type?: TaskType | (string & {});
  status: TaskStatus;
  progress?: TaskProgress;
  offset: number;
  limit: number;
  total: number;
  statusCounts: StatusCounts;
  rows: TaskResultRow[];
}

export interface TaskDownloadUrl {
  /** Short-lived signed URL of the results CSV. */
  downloadUrl: string;
  /** Seconds until `downloadUrl` stops working. */
  expiresIn: number;
  message?: string;
}

export interface TaskCsv {
  /** The results file, CSV text. */
  csv: string;
  /** File name suggested by the server, when given. */
  filename: string | null;
}

export interface TaskControlResponse {
  message: string;
  taskId: string;
  paused?: boolean;
  resumed?: boolean;
  controls?: TaskControls;
  reason?: string;
}

export interface WaitForTaskOptions {
  /** Delay between status checks in ms (default 5000). */
  intervalMs?: number;
  /** Give up after this many ms (default: no limit). */
  timeoutMs?: number;
  /** Stop waiting when aborted. */
  signal?: AbortSignal;
  /** Called after every status check. */
  onProgress?: (task: Task) => void;
}

/* ------------------------------------------------------------------ lists */

export type ListKind = 'prospect' | 'company';

export interface ListSummary {
  id: string;
  name: string;
  kind: ListKind;
  leadCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ListsResponse {
  success: boolean;
  lists: ListSummary[];
}

export interface CreateListParams {
  name: string;
  /** prospect (people, default) or company. */
  kind?: ListKind;
}

export interface CreatedList {
  success: boolean;
  list: { id: string; name: string; kind: ListKind; leads: Lead[]; createdAt?: string; updatedAt?: string };
}

export interface Lead {
  /** Your id for the lead (unique within the list). */
  id: string;
  /** Person name (or company name on a company list). */
  name: string;
  company: string;
  /** Required on prospect (people) lists. */
  email?: string;
  emailStatus?: 'valid' | 'risky' | 'invalid';
  jobRole?: string;
  domain?: string;
  location?: string;
  linkedinUrl?: string;
  about?: string;
  industry?: string;
  headcount?: string;
  companyType?: string;
  headquarters?: string;
  founded?: string;
  revenue?: string;
}

export interface AddLeadResponse {
  success: boolean;
  message?: string;
  lead: Lead;
}

export interface TransferLeadsParams {
  targetListId: string;
  leadIds: string[];
  /** copy (default) or move. */
  mode?: 'copy' | 'move';
}

export interface TransferLeadsResponse {
  success: boolean;
  mode: 'copy' | 'move';
  matched: number;
  added: number;
  skipped: number;
}

export interface ExportListsParams {
  /** List ids, or "all" (default). */
  ids?: string[] | 'all';
  kind?: ListKind;
  /** Include leads on your do-not-contact list (left out by default). */
  includeSuppressed?: boolean;
}

export interface ListsCsv {
  csv: string;
  /** How many leads were left out because they are on your do-not-contact list. */
  suppressed: number;
}

/* ------------------------------------------------------------------ account */

export interface Account {
  id: string;
  email: string;
  name?: string | null;
  plan: string;
  /** Spendable credits. */
  credits: number;
  team: { id: string; name: string } | null;
  apiKey: {
    id: string;
    name: string;
    /** The key's scopes; null = full access. */
    scopes?: string[] | null;
    /** The key's own credit cap; null = no cap. */
    creditCap?: number | null;
    creditCapPeriod?: 'day' | 'month';
  } | null;
}

/* ------------------------------------------------------------------ webhooks */

export type WebhookEventType = 'bulk_job.completed' | 'bulk_job.failed' | 'credits.low' | 'list.lead_added';

export interface CreateWebhookParams {
  /** Your HTTPS endpoint. */
  url: string;
  events: Array<WebhookEventType | (string & {})>;
  description?: string;
}

export interface CreatedWebhook {
  id: string;
  url: string;
  events: string[];
  /** Signing secret. Returned only once: store it now. */
  secret: string;
  createdAt?: string;
}

export interface Webhook {
  id: string;
  url: string;
  description?: string | null;
  events: string[];
  enabled: boolean;
  source?: string;
  scope?: 'team' | 'personal';
  disabledReason?: string | null;
  consecutiveFailures?: number;
  lastSuccessAt?: string | null;
  lastFailureAt?: string | null;
  createdAt?: string;
  secretHint?: string;
}

export interface WebhookList {
  webhooks: Webhook[];
}

export interface WebhookEvent<T = Record<string, unknown>> {
  id: string;
  type: WebhookEventType | (string & {});
  /** ISO 8601. */
  created: string;
  data: T;
}
