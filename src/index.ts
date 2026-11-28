import { Skrap } from './client';

export { Skrap };
export type { FindEmailOptions, WaitForRefinementOptions } from './client';
export {
  DEFAULT_BASE_URL,
  DEFAULT_MAX_RETRIES,
  DEFAULT_TIMEOUT_MS,
  type ClientOptions,
  type FetchLike,
  type RateLimitInfo,
  type RequestOptions,
  type ResponseMeta,
  type WithResponse,
} from './core';
export {
  APIConnectionError,
  APITimeoutError,
  AuthenticationError,
  ConflictError,
  InsufficientCreditsError,
  NotFoundError,
  PermissionDeniedError,
  RateLimitError,
  ServerError,
  SkrapError,
  ValidationError,
} from './errors';
export {
  WebhookSignatureError,
  constructWebhookEvent,
  verifyWebhookSignature,
  type VerifyWebhookOptions,
} from './webhooks';
export type { AccountResource, Bulk, Enrich, Lists, Search, Tasks, Usage, Webhooks } from './resources';
export * from './types';
export { VERSION } from './version';
