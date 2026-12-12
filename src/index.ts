import type {
  WorkflowActivation,
  WorkflowActivationCreateOptions,
  WorkflowActivationEvent,
  WorkflowActivationEventsOptions,
  WorkflowActivationTestOptions,
  WorkflowActivationUpdateOptions,
  WorkflowBlockDiff,
  WorkflowTriggerPreviewOptions,
  WorkflowApiResult,
  WorkflowCheckpointApproveOptions,
  WorkflowDefinition,
  WorkflowDefinitionGetOptions,
  WorkflowDefinitionListOptions,
  WorkflowDefinitionSaveOptions,
  WorkflowEstimate,
  WorkflowForkOptions,
  WorkflowIssue,
  WorkflowRun,
  WorkflowRunListOptions,
  WorkflowRunOptions,
  WorkflowRunSummary,
  WorkflowCheckpoint,
  WorkflowSchedule,
  WorkflowScheduleCreateOptions,
  WorkflowScheduleListOptions,
  WorkflowScheduleTrigger,
  WorkflowScheduleUpdateOptions,
  WorkflowRetryOptions,
  WorkflowShareOptions,
  WorkflowUploadOptions,
  WorkflowUploadSignOptions,
  WorkflowLayoutOptions,
  WorkflowWaitOptions,
} from "./types";
import { createHmac, timingSafeEqual } from "crypto";
import http from "http";
import https from "https";
import axios, { AxiosInstance } from "axios";
import {
  ValyuOptions,
  DeepResearchModeValue,
  SearchResponse,
  SearchType,
  SearchOptions,
  ContentsOptions,
  ContentsResponse,
  ContentsAsyncJobResponse,
  ContentsJobResponse,
  ContentsJobWaitOptions,
  AnswerOptions,
  AnswerResponse,
  AnswerSuccessResponse,
  AnswerStreamChunk,
  SearchResult,
  DeepResearchCreateOptions,
  DeepResearchCreateResponse,
  DeepResearchStatusResponse,
  DeepResearchListResponse,
  DeepResearchUpdateResponse,
  DeepResearchCancelResponse,
  DeepResearchDeleteResponse,
  DeepResearchTogglePublicResponse,
  DeepResearchGetAssetsOptions,
  DeepResearchGetAssetsResponse,
  DeepResearchRespondResponse,
  DeepResearchStatusOptions,
  DeepResearchEditOptions,
  DeepResearchEditRecord,
  DeepResearchEditResponse,
  DeepResearchVersion,
  DeepResearchEditErrorResponse,
  DeepResearchEditListResponse,
  DeepResearchVersionListResponse,
  DeepResearchRestoreVersionResponse,
  WaitForEditOptions,
  WaitOptions,
  StreamCallback,
  StreamOptions,
  ListOptions,
  CreateBatchOptions,
  CreateBatchResponse,
  BatchStatusResponse,
  AddBatchTasksOptions,
  AddBatchTasksResponse,
  ListBatchTasksOptions,
  ListBatchTasksResponse,
  CancelBatchResponse,
  ListBatchesOptions,
  ListBatchesResponse,
  BatchWaitOptions,
  DeepResearchBatch,
  DatasourcesListOptions,
  DatasourcesListResponse,
  DatasourcesCategoriesResponse,
  DatasourcesSearchOptions,
  DatasourcesSearchResponse,
  WorkflowsListOptions,
  WorkflowsListResponse,
  WorkflowResponse,
  WorkflowVersionsResponse,
  WorkflowPreviewOptions,
  WorkflowPreviewResponse,
  WorkflowCreateOptions,
  WorkflowUpdateOptions,
  WorkflowDeleteResponse,
  RateLimitDetail,
  ResponseWarning,
  MonitorCreateOptions,
  MonitorUpdateOptions,
  MonitorListOptions,
  MonitorAlertsListOptions,
  MonitorFeedbackOptions,
  MonitorFeedbackListOptions,
  MonitorResponse,
  MonitorListResponse,
  MonitorDeleteResponse,
  MonitorWebhookTestResponse,
  MonitorAlertResponse,
  MonitorAlertsListResponse,
  MonitorFeedbackResponse,
  MonitorFeedbackListResponse,
  MonitorFeedbackDeleteResponse,
  MonitorErrorResponse,
  MonitorWebhookVerifyOptions,
  WebhookHeaderValue,
  WorkflowDefinitionListPageOptions,
  WorkflowDefinitionListItem,
  WorkflowDefinitionVersionsPageOptions,
  WorkflowDefinitionForkFromOptions,
  WorkflowTriggerPreview,
  WorkflowForkRunOptions,
  WorkflowForkPreview,
  WorkflowRunDeleteResult,
  WorkflowTaskLocation,
  WorkflowRunShare,
  WorkflowRunGetOptions,
  WorkflowActivationListOptions,
  WorkflowStepFindings,
} from "./types";

const SDK_VERSION = "2.13.2";


// The run-level `tier` option is deprecated. Warn once per process.
let workflowRunTierWarned = false;

const ANSWER_DEPRECATION_MESSAGE =
  "Valyu.answer() is deprecated and stops working on 2026-12-17. Use DeepResearch with mode: 'instant' (valyu.deepresearch.create({ query, mode: 'instant' })) or search(). Migration guide: https://docs.valyu.ai/api-reference/endpoint/answer#migrate-from-answer";
let answerDeprecationWarned = false;

/** `maxRateLimitRetries` when the constructor options do not set one. */
const DEFAULT_MAX_RATE_LIMIT_RETRIES = 2;

/** Seconds to wait before retrying a 429 that carries no retry_after and no Retry-After header. */
const DEFAULT_RATE_LIMIT_RETRY_AFTER_SECONDS = 1;

/** Longest a single 429 retry wait is allowed to be, regardless of what the server asks for. */
const MAX_RATE_LIMIT_RETRY_DELAY_MS = 60000;

/**
 * Maximum combined character length of research_strategy (or its legacy
 * alias strategy) and report_format accepted by the DeepResearch create
 * endpoint. The server rejects anything strictly greater than this with a
 * 400. Enforced client-side so the caller fails fast without a round trip.
 */
const MAX_STRATEGY_REPORT_FORMAT_COMBINED_LENGTH = 15000;

/**
 * HTTP status codes that indicate a transient gateway/server/rate-limit
 * condition rather than a definitive answer about the task. The status
 * endpoint is idempotent and meant to be polled, so these are retried.
 */
const TRANSIENT_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);

/**
 * Polling cadence for deepresearch.wait() and stream() when the caller does
 * not set one. A server Retry-After hint replaces the default, clamped to
 * these bounds; an interval the caller passes explicitly always wins.
 */
const DEFAULT_POLL_INTERVAL_MS = 5000;
const MIN_POLL_INTERVAL_MS = 1000;
const MAX_POLL_INTERVAL_MS = 30000;

/**
 * Tasks whose last status response (and ETag) is kept for conditional
 * polling. Least recently polled tasks are evicted first.
 */
const POLL_CACHE_SIZE = 128;

/** Default timeout for DeepResearch, batch and workflow requests. */
const DEFAULT_REQUEST_TIMEOUT_MS = 120000;

/** Default maximum time for deepresearch.wait() and stream(). */
const DEFAULT_MAX_WAIT_TIME_MS = 7200000;

/** Parse a Retry-After header (delta-seconds or HTTP-date) into milliseconds. */
function parseRetryAfterMs(value: unknown): number | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  if (Number.isNaN(date)) return undefined;
  return Math.max(0, date - Date.now());
}

/** Milliseconds to wait before the next poll. */
function nextPollIntervalMs(
  userIntervalMs: number | undefined,
  retryAfterMs: number | undefined
): number {
  if (userIntervalMs !== undefined) return userIntervalMs;
  if (retryAfterMs === undefined) return DEFAULT_POLL_INTERVAL_MS;
  return Math.min(Math.max(retryAfterMs, MIN_POLL_INTERVAL_MS), MAX_POLL_INTERVAL_MS);
}

/** Default wait for an edit; edits finish in seconds to a few minutes. */
const DEFAULT_EDIT_MAX_WAIT_TIME_MS = 600000;

/** The documented fields of an edit record; the SDK returns only these. */
const EDIT_RECORD_FIELDS = [
  "edit_id",
  "deepresearch_id",
  "status",
  "target",
  "instruction",
  "focus",
  "base_version",
  "version",
  "created_at",
  "completed_at",
  "retry_after_seconds",
  "summary",
  "changes",
  "unapplied",
  "stats",
  "warnings",
  "decline",
  "error",
  "citations",
  "mode",
  "pdf_url",
] as const;

/** The documented fields of a version entry; the SDK returns only these. */
const VERSION_FIELDS = [
  "version",
  "kind",
  "target",
  "created_at",
  "edit_id",
  "instruction",
  "summary",
  "stats",
  "is_head",
  "pdf_url",
  "restored_from",
] as const;

function pickFields(source: any, fields: readonly string[]): Record<string, any> {
  const out: Record<string, any> = {};
  if (!source || typeof source !== "object") return out;
  for (const key of fields) {
    if (source[key] !== undefined) out[key] = source[key];
  }
  return out;
}

/** An edit record with only its documented fields (progress carries only `step`). */
function editRecord(source: any): DeepResearchEditRecord {
  const record = pickFields(source, EDIT_RECORD_FIELDS);
  const progress = source?.progress;
  if (progress && typeof progress === "object" && progress.step !== undefined) {
    record.progress = { step: progress.step };
  }
  return record as DeepResearchEditRecord;
}

function versionEntry(source: any): DeepResearchVersion {
  return pickFields(source, VERSION_FIELDS) as DeepResearchVersion;
}

/**
 * A failed edit, edits, versions or restore request, with the API's error
 * code and its details (focus candidates, the running edit, a retry delay).
 */
function editErrorResponse(e: any): DeepResearchEditErrorResponse {
  const body = e?.response?.data;
  const result: DeepResearchEditErrorResponse = {
    success: false,
    error: errorText(e) || "Request failed",
  };
  if (typeof e?.response?.status === "number") result.httpStatus = e.response.status;
  if (typeof body?.code === "string") result.code = body.code;
  if (Array.isArray(body?.candidates)) result.candidates = body.candidates;
  if (typeof body?.active_edit_id === "string") result.active_edit_id = body.active_edit_id;
  if (typeof body?.retry_after_seconds === "number") {
    result.retry_after_seconds = body.retry_after_seconds;
  }
  return result;
}

/** No response, a rate limit or a server error: the edit itself is unaffected. */
function isTransientEditError(e: DeepResearchEditErrorResponse): boolean {
  return e.httpStatus === undefined || TRANSIENT_STATUS_CODES.has(e.httpStatus);
}

/** Error text from an error body: its `error`, else its `message`. */
function bodyErrorText(data: any): string | undefined {
  return data?.error || data?.message;
}

/** Error text from a failed request, else the transport error's message. */
function errorText(e: any): string {
  return bodyErrorText(e?.response?.data) || e?.message;
}

/**
 * Thrown by withRateLimitRetry / fetchWithRateLimitRetry once
 * maxRateLimitRetries is exhausted on a 429. A 429 means the request was
 * never accepted (and never billed), so every retry leading up to this was
 * safe to make. `message` carries the server's own text.
 */
export class RateLimitError extends Error {
  /** Seconds to wait before retrying: the body's retry_after, else the Retry-After header. */
  retryAfter: number;
  plan?: string;
  limit?: { endpoint: string; requestsPerSecond: number };
  upgradeUrl?: string;
  contactUrl?: string;

  constructor(message: string, detail: RateLimitDetail) {
    super(message);
    this.name = "RateLimitError";
    this.retryAfter = detail.retryAfter;
    this.plan = detail.plan;
    this.limit = detail.limit;
    this.upgradeUrl = detail.upgradeUrl;
    this.contactUrl = detail.contactUrl;
  }
}

/**
 * Human-readable text for a 429 body specifically: its `message` (e.g.
 * "Search rate limit reached: ..."), else its `error`, else `fallback`.
 * A 429's `error` is a machine code ("rate_limited"), not the human text -
 * the opposite of bodyErrorText's assumption for every other endpoint,
 * where `error` already IS the human-readable string - so this is kept
 * separate rather than changing bodyErrorText itself.
 */
function rateLimitErrorText(data: any, fallback: string): string {
  return data?.message || data?.error || fallback;
}

/**
 * Build a RateLimitDetail from a 429 body and a raw Retry-After header
 * value. Shared core for both the axios and fetch adapters below so the
 * retry_after/plan/limit/upgrade_url/contact_url mapping lives in one place.
 */
function buildRateLimitDetail(
  data: any,
  retryAfterHeaderValue: unknown
): RateLimitDetail {
  const headerMs = parseRetryAfterMs(retryAfterHeaderValue);
  const retryAfter =
    typeof data?.retry_after === "number"
      ? data.retry_after
      : headerMs !== undefined
        ? Math.ceil(headerMs / 1000)
        : DEFAULT_RATE_LIMIT_RETRY_AFTER_SECONDS;

  return {
    retryAfter,
    plan: data?.plan,
    limit: data?.limit
      ? {
          endpoint: data.limit.endpoint,
          requestsPerSecond: data.limit.requests_per_second,
        }
      : undefined,
    upgradeUrl: data?.upgrade_url,
    contactUrl: data?.contact_url,
  };
}

/** RateLimitDetail from a rejected axios call, or undefined when it was not a 429. */
function rateLimitDetailFrom(e: any): RateLimitDetail | undefined {
  if (e?.response?.status !== 429) return undefined;
  return buildRateLimitDetail(e.response.data, e.response.headers?.["retry-after"]);
}

/** RateLimitDetail from a fetch Response, or undefined when it was not a 429. */
function rateLimitDetailFromFetchResponse(
  response: Response,
  data: any
): RateLimitDetail | undefined {
  if (response.status !== 429) return undefined;
  return buildRateLimitDetail(data, response.headers.get("retry-after"));
}

/**
 * RateLimitDetail from whatever a retry-wrapped call can throw: a
 * RateLimitError (maxRateLimitRetries exhausted) or a raw 429 rejection
 * (maxRateLimitRetries: 0, so nothing was wrapped into an error). Used in
 * catch blocks that populate a response's `rateLimit` field.
 */
function rateLimitDetailFromCatch(e: any): RateLimitDetail | undefined {
  if (e instanceof RateLimitError) {
    return {
      retryAfter: e.retryAfter,
      plan: e.plan,
      limit: e.limit,
      upgradeUrl: e.upgradeUrl,
      contactUrl: e.contactUrl,
    };
  }
  return rateLimitDetailFrom(e);
}

/**
 * Older responses send warnings as plain strings: normalise those to
 * `{ type: "warning", message }` and drop anything else malformed, so a bad
 * entry never breaks the response.
 */
function normalizeWarnings(value: unknown): ResponseWarning[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.flatMap((w): ResponseWarning[] => {
    if (typeof w === "string") return [{ type: "warning", message: w }];
    if (w && typeof w.type === "string" && typeof w.message === "string") {
      return [w];
    }
    return [];
  });
}

/** Internal keys a DeepResearch response may carry. The SDK removes them, as the Python SDK does. */
const INTERNAL_DELIVERABLE_KEYS = ["s3_key"];
const INTERNAL_SOURCE_KEYS = ["org_id", "doc_id", "source_id"];
const INTERNAL_BATCH_KEYS = ["organisation_id", "api_key_id", "credit_id"];

function dropKeys(value: unknown, keys: readonly string[]): void {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return;
  for (const k of keys) delete (value as Record<string, unknown>)[k];
}

/**
 * Removes internal keys from a DeepResearch response body in place: `s3_key` from deliverables, `org_id`,
 * `doc_id` and `source_id` from sources, and `organisation_id`, `api_key_id` and `credit_id` from batches.
 * It walks nested objects and lists (a batch's tasks, a list page), at most 6 levels deep.
 */
export function stripInternalFields<T>(body: T, depth = 0): T {
  if (body === null || typeof body !== "object" || depth > 6) return body;
  if (Array.isArray(body)) {
    for (const item of body) stripInternalFields(item, depth + 1);
    return body;
  }
  const obj = body as Record<string, unknown>;
  if ("batch_id" in obj) dropKeys(obj, INTERNAL_BATCH_KEYS);
  for (const [key, value] of Object.entries(obj)) {
    if (key === "deliverables" && Array.isArray(value)) for (const d of value) dropKeys(d, INTERNAL_DELIVERABLE_KEYS);
    if (key === "sources" && Array.isArray(value)) for (const src of value) dropKeys(src, INTERNAL_SOURCE_KEYS);
    stripInternalFields(value, depth + 1);
  }
  return body;
}

function withWarnings<T extends { warnings?: ResponseWarning[] }>(body: T): T {
  if (!body || body.warnings === undefined) return body;
  return { ...body, warnings: normalizeWarnings(body.warnings) };
}

/**
 * Instant tasks report their mode as `research_mode` only. Mirror it into
 * `mode` so the mode reads the same way for every task.
 */
function withMode<T extends { mode?: DeepResearchModeValue; research_mode?: DeepResearchModeValue }>(
  body: T
): T {
  if (body.mode !== undefined || body.research_mode === undefined) return body;
  return { ...body, mode: body.research_mode };
}

interface PollResult {
  status: DeepResearchStatusResponse;
  /** False only when the server answered 304 Not Modified. */
  changed: boolean;
  /** The server's Retry-After hint in milliseconds, if any. */
  retryAfterMs?: number;
}

/** Normalize API job response (snake_case) to SDK format (camelCase). */
function normalizeContentsJobResponse(api: Record<string, any>): ContentsJobResponse {
  return {
    success: api.success ?? true,
    jobId: api.job_id ?? api.jobId,
    status: api.status ?? "pending",
    urlsTotal: api.urls_total ?? api.urlsTotal ?? 0,
    urlsProcessed: api.urls_processed ?? api.urlsProcessed ?? 0,
    urlsFailed: api.urls_failed ?? api.urlsFailed ?? 0,
    createdAt: api.created_at ?? api.createdAt ?? 0,
    updatedAt: api.updated_at ?? api.updatedAt ?? 0,
    currentBatch: api.current_batch ?? api.currentBatch,
    totalBatches: api.total_batches ?? api.totalBatches,
    results: api.results,
    actualCostDollars: api.actual_cost_dollars ?? api.actualCostDollars,
    error: api.error,
    webhookSecret: api.webhook_secret ?? api.webhookSecret,
  };
}

/** Normalize API async job creation response (202) to SDK format. */
function normalizeContentsAsyncJobResponse(
  api: Record<string, any>
): ContentsAsyncJobResponse {
  return {
    success: api.success ?? true,
    jobId: api.job_id ?? api.jobId,
    status: "pending",
    urlsTotal: api.urls_total ?? api.urlsTotal ?? 0,
    pollUrl: api.poll_url ?? api.pollUrl,
    webhookSecret: api.webhook_secret ?? api.webhookSecret,
    txId: api.tx_id ?? api.txId ?? "",
  };
}

/**
 * Verify webhook signature for Contents API async completion notifications.
 * Use the raw request body (not parsed JSON) as payload.
 * @param payload - Raw request body string
 * @param signature - X-Webhook-Signature header value
 * @param timestamp - X-Webhook-Timestamp header value
 * @param secret - webhookSecret from job creation
 */
export function verifyContentsWebhookSignature(
  payload: string,
  signature: string,
  timestamp: string,
  secret: string
): boolean {
  if (
    typeof payload !== "string" ||
    typeof signature !== "string" ||
    typeof timestamp !== "string" ||
    typeof secret !== "string"
  ) {
    return false;
  }
  return safeEqual(signature, hexSignature(payload, timestamp, secret));
}

/** `sha256=` plus the hex HMAC-SHA256 of `"<timestamp>.<payload>"`, keyed by `secret` as text. */
function hexSignature(
  payload: string | Uint8Array,
  timestamp: string,
  secret: string
): string {
  const digest = createHmac("sha256", secret)
    .update(`${timestamp}.`)
    .update(payload)
    .digest("hex");
  return `sha256=${digest}`;
}

/** Compares two strings by their UTF-8 bytes in constant time. Never throws. */
function safeEqual(received: string, expected: string): boolean {
  const a = Buffer.from(received, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** One header value, or `undefined` when it is missing, empty or sent more than once. */
function singleHeader(value: WebhookHeaderValue): string | undefined {
  const text = Array.isArray(value) ? (value.length === 1 ? value[0] : undefined) : value;
  return typeof text === "string" && text !== "" ? text : undefined;
}

/** The Standard Webhooks key: the secret, without any `whsec_` prefix, base64-decoded. */
function standardWebhookKey(secret: string): Buffer | undefined {
  const raw = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  if (!raw || raw.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
    return undefined;
  }
  const key = Buffer.from(raw, "base64");
  return key.length > 0 ? key : undefined;
}

/**
 * Verify the signature of a Monitor webhook.
 *
 * Every Monitor webhook carries two signatures over the same raw body; checking
 * either one is enough:
 * - **Standard Webhooks** (`webhook-id`, `webhook-timestamp`, `webhook-signature`):
 *   pass `options.webhookId`. The signature header holds one or more
 *   space-separated `v1,<base64>` values, each an HMAC-SHA256 over
 *   `"<webhook-id>.<timestamp>.<raw body>"` keyed by the base64-decoded
 *   `webhook_secret` (with or without a `whsec_` prefix).
 * - **Valyu headers** (`X-Valyu-Signature`, `X-Valyu-Timestamp`): leave
 *   `webhookId` out. The signature is `sha256=` plus the hex HMAC-SHA256 of
 *   `"<timestamp>.<raw body>"` keyed by `webhook_secret`.
 *
 * Header values can be passed straight from `req.headers[...]` (a string, a
 * list or nothing) or from `headers.get(...)`. Pass the raw request body, not
 * parsed JSON. A timestamp more than `toleranceSeconds` from now (default 300)
 * is rejected, which stops a captured request being replayed later; pass
 * `null` to skip that check.
 *
 * Returns `false`, and never throws, for a missing or malformed header, a
 * wrong signature, a secret that is not valid base64 (Standard Webhooks only)
 * or a stale timestamp.
 *
 * @param payload - Raw request body (string or bytes)
 * @param signature - `webhook-signature` or `X-Valyu-Signature` header value
 * @param timestamp - `webhook-timestamp` or `X-Valyu-Timestamp` header value (seconds since the epoch)
 * @param secret - The monitor's `webhook_secret`
 * @param options.webhookId - `webhook-id` header value, to verify the Standard Webhooks signature
 * @param options.toleranceSeconds - How far the timestamp may be from now, or `null` for no check
 * @param options.now - The current time in seconds, for tests
 */
export function verifyMonitorWebhookSignature(
  payload: string | Uint8Array,
  signature: WebhookHeaderValue,
  timestamp: WebhookHeaderValue,
  secret: string,
  options: MonitorWebhookVerifyOptions = {}
): boolean {
  try {
    if (typeof payload !== "string" && !(payload instanceof Uint8Array)) return false;
    if (typeof secret !== "string" || secret === "") return false;
    const ts = singleHeader(timestamp);
    if (ts === undefined || !/^\d{1,15}$/.test(ts)) return false;
    const tolerance =
      options.toleranceSeconds === undefined ? 300 : options.toleranceSeconds;
    if (tolerance !== null) {
      const now = options.now ?? Date.now() / 1000;
      // Written so that a NaN tolerance or clock fails closed.
      if (!(Math.abs(now - Number(ts)) <= tolerance)) return false;
    }

    if (options.webhookId !== undefined) {
      const webhookId = singleHeader(options.webhookId);
      const header = Array.isArray(signature) ? signature.join(" ") : signature;
      const key = standardWebhookKey(secret);
      if (webhookId === undefined || typeof header !== "string" || !key) return false;
      const expected = `v1,${createHmac("sha256", key)
        .update(`${webhookId}.${ts}.`)
        .update(payload)
        .digest("base64")}`;
      return header
        .split(" ")
        .some((candidate) => candidate !== "" && safeEqual(candidate, expected));
    }

    const header = singleHeader(signature);
    if (header === undefined) return false;
    return safeEqual(header, hexSignature(payload, ts, secret));
  } catch {
    return false;
  }
}

/**
 * Verify a Monitor webhook in one line from the raw body, the request headers
 * and the monitor's `webhook_secret`:
 *
 * ```ts
 * verifyMonitorWebhook(rawBody, req.headers, webhookSecret);
 * ```
 *
 * `headers` can be Node's `req.headers` (a plain object, any key case) or a
 * Web `Headers` object. Checks the Standard Webhooks signature
 * (`webhook-id`, `webhook-timestamp`, `webhook-signature`) and, if that is
 * absent or does not verify, the Valyu signature (`X-Valyu-Signature`,
 * `X-Valyu-Timestamp`). Returns `false`, and never throws, for any input it
 * cannot verify, including a missing `headers` object.
 */
export function verifyMonitorWebhook(
  payload: string | Uint8Array,
  headers:
    | Record<string, WebhookHeaderValue>
    | { get(name: string): string | null }
    | null
    | undefined,
  secret: string,
  options: { toleranceSeconds?: number | null; now?: number } = {}
): boolean {
  try {
    if (headers === null || typeof headers !== "object") return false;
    const getHeader = (name: string): WebhookHeaderValue => {
      if (typeof (headers as { get?: unknown }).get === "function") {
        return (headers as { get(n: string): string | null }).get(name);
      }
      for (const [key, value] of Object.entries(headers as Record<string, WebhookHeaderValue>)) {
        if (key.toLowerCase() === name) return value;
      }
      return undefined;
    };

    const webhookId = getHeader("webhook-id");
    if (
      webhookId != null &&
      verifyMonitorWebhookSignature(
        payload,
        getHeader("webhook-signature"),
        getHeader("webhook-timestamp"),
        secret,
        { ...options, webhookId }
      )
    ) {
      return true;
    }
    return verifyMonitorWebhookSignature(
      payload,
      getHeader("x-valyu-signature"),
      getHeader("x-valyu-timestamp"),
      secret,
      options
    );
  } catch {
    return false;
  }
}

/**
 * The failure shape of a Monitor call. The API answers with an RFC 9457
 * problem (`code`, `detail`, `hint`, `retryable`, `instance`, and sometimes
 * `field_errors` and `recovery`); the gateway's own 401 and 403 carry only
 * `message` or `error`. `error` stays the one readable string, as on every
 * other namespace, and the rest is kept so a caller can branch on `code`.
 * `httpStatus` is the HTTP status, as on the workflows and edit errors.
 */
function monitorFailure(e: any): MonitorErrorResponse {
  const data = e?.response?.data;
  const body: Record<string, any> = data && typeof data === "object" ? data : {};
  const text = String(body.detail || body.message || body.error || e?.message || "Request failed");
  const hint = typeof body.hint === "string" && body.hint ? body.hint : "";
  const joiner = /[.!?]$/.test(text) ? " " : ". ";
  const out: MonitorErrorResponse = { success: false, error: hint ? `${text}${joiner}${hint}` : text };
  if (typeof body.code === "string") out.code = body.code;
  if (typeof e?.response?.status === "number") out.httpStatus = e.response.status;
  if (typeof body.hint === "string") out.hint = body.hint;
  if (typeof body.retryable === "boolean") out.retryable = body.retryable;
  const requestId = body.instance || e?.response?.headers?.["x-valyu-tx-id"];
  if (typeof requestId === "string") out.requestId = requestId;
  if (Array.isArray(body.field_errors)) out.fieldErrors = body.field_errors;
  if (body.recovery && typeof body.recovery === "object") out.recovery = body.recovery;
  const rateLimit = rateLimitDetailFromCatch(e);
  if (rateLimit) out.rateLimit = rateLimit;
  return out;
}

const MONITOR_OPTION_KEYS = [
  "query", "name", "sources", "active", "webhookUrl", "pauseAt",
  "emailAlerts", "emailRecipients", "digest", "deepResearch", "extract",
];
const MONITOR_DIGEST_KEYS = ["every", "at", "timezone", "days"];
const MONITOR_DEEP_RESEARCH_KEYS = ["mode", "query", "settings"];

/**
 * A failure for the first key of `options` the SDK does not know, so a
 * misspelt or snake_case key (`monitor_id`, `webhook_url`) is refused
 * instead of silently dropped. `null` when every key is known.
 */
function unknownMonitorOption(
  options: unknown,
  known: readonly string[],
  prefix = ""
): MonitorErrorResponse | null {
  if (!options || typeof options !== "object") return null;
  const unknown = Object.keys(options).find((key) => !known.includes(key));
  if (unknown === undefined) return null;
  const camel = unknown.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
  const advice = known.includes(camel)
    ? `Did you mean \`${prefix}${camel}\`?`
    : `Known options: ${known.map((key) => prefix + key).join(", ")}.`;
  return { success: false, error: `Unknown option \`${prefix}${unknown}\`. ${advice}` };
}

/** The unknown-key failure of a monitor create or update, checking `digest` and `deepResearch` too. */
function unknownMonitorPayloadOption(
  options: MonitorCreateOptions | MonitorUpdateOptions
): MonitorErrorResponse | null {
  return (
    unknownMonitorOption(options, MONITOR_OPTION_KEYS) ||
    unknownMonitorOption(options?.digest, MONITOR_DIGEST_KEYS, "digest.") ||
    unknownMonitorOption(options?.deepResearch, MONITOR_DEEP_RESEARCH_KEYS, "deepResearch.")
  );
}

/**
 * A `digest` or `deep_research` object the API takes: `null` stays `null`
 * (the feature off) and only the keys that are set are sent.
 */
function monitorFeaturePayload(
  options: object | null,
  keys: readonly string[]
): Record<string, unknown> | null {
  if (options === null) return null;
  const source = options as Record<string, unknown>;
  const body: Record<string, unknown> = {};
  for (const key of keys) {
    if (source[key] !== undefined) body[key] = source[key];
  }
  return body;
}

/** The body of a monitor create or update, from the SDK's camelCase options. */
function monitorPayload(
  options: MonitorCreateOptions | MonitorUpdateOptions
): Record<string, any> {
  const body: Record<string, any> = {};
  if (options.query !== undefined) body.query = options.query;
  if (options.name !== undefined) body.name = options.name;
  if (options.sources !== undefined) body.sources = options.sources;
  if (options.active !== undefined) body.active = options.active;
  if (options.webhookUrl !== undefined) body.webhook_url = options.webhookUrl;
  if (options.pauseAt !== undefined) body.pause_at = options.pauseAt;
  if (options.emailAlerts !== undefined) body.email_alerts = options.emailAlerts;
  if (options.emailRecipients !== undefined) body.email_recipients = options.emailRecipients;
  if (options.digest !== undefined) {
    body.digest = monitorFeaturePayload(options.digest, MONITOR_DIGEST_KEYS);
  }
  if (options.deepResearch !== undefined) {
    body.deep_research = monitorFeaturePayload(options.deepResearch, MONITOR_DEEP_RESEARCH_KEYS);
  }
  if (options.extract !== undefined) body.extract = options.extract;
  return body;
}

/**
 * Build a human-readable error string from an API error response.
 *
 * Validation failures carry an `errors` array naming each offending field, so
 * fold those into the message. Without them a caller only sees a summary like
 * "2 validation errors", which says nothing about which parameter was wrong or
 * what the API expected instead.
 */
function apiErrorMessage(e: any): string {
  const data = e?.response?.data;
  const summary = data?.message || data?.error || e?.message;

  const details: string[] = [];
  for (const item of Array.isArray(data?.errors) ? data.errors : []) {
    let detail =
      item && typeof item === "object" ? item.message || item.code : item;
    if (detail && item?.key && !String(detail).includes(item.key)) {
      detail = `${item.key}: ${detail}`;
    }
    if (detail) details.push(String(detail));
  }

  if (!details.length) return String(summary);
  return `${summary}: ${details.join("; ")}`;
}

/** The headers of a workflow answer that the SDK passes on: `Idempotent-Replayed`, `Retry-After` (seconds) and `ETag`. */
function workflowResponseMeta(headers: any): { idempotentReplayed?: boolean; retryAfter?: number; etag?: string } {
  const out: { idempotentReplayed?: boolean; retryAfter?: number; etag?: string } = {};
  if (!headers) return out;
  const read = (name: string): string | undefined => {
    const v = typeof headers.get === "function" ? headers.get(name) : headers[name] ?? headers[name.toLowerCase()];
    return v === undefined || v === null ? undefined : String(v);
  };
  if (read("idempotent-replayed")?.toLowerCase() === "true") out.idempotentReplayed = true;
  const retry = read("retry-after");
  if (retry !== undefined && retry.trim() !== "" && Number.isFinite(Number(retry))) out.retryAfter = Number(retry);
  const etag = read("etag");
  if (etag) out.etag = etag;
  return out;
}

/**
 * The `error` text of a failed graph workflow call. It holds the API message, the error code,
 * and each issue (compile error, field problem) with its code, step and path, so a caller can
 * fix a definition from the text alone. `code`, `fields` and `details` stay on the result.
 */
function workflowErrorMessage(e: any, bodyOverride?: any): string {
  const data = bodyOverride ?? e?.response?.data;
  const base = String(data?.error ?? data?.message ?? e?.message);
  const lines: string[] = [];
  const issueText = (item: any): string => {
    if (!item || typeof item !== "object") return String(item);
    const where: string[] = [];
    if (item.step) where.push(`step ${item.step}`);
    if (Array.isArray(item.path) && item.path.length) where.push(`path ${item.path.join(".")}`);
    else if (item.field) where.push(`field ${item.field}`);
    const head = item.code ? (where.length ? `${item.code} (${where.join(", ")})` : item.code) : where.join(", ");
    return head && item.message ? `${head}: ${item.message}` : head || String(item.message ?? "");
  };
  const details = data?.details && typeof data.details === "object" ? data.details : {};
  for (const key of ["errors", "invalid_orgs"]) {
    if (Array.isArray(details[key])) lines.push(...details[key].map(issueText));
  }
  if (Array.isArray(data?.fields)) lines.push(...data.fields.map(issueText));
  if (details.latest_version !== undefined) lines.push(`latest_version ${details.latest_version}`);
  const shown = lines.slice(0, 10);
  if (lines.length > 10) shown.push(`and ${lines.length - 10} more (see \`details\`)`);
  const code = typeof data?.code === "string" ? data.code : undefined;
  const text = code && !base.includes(code) ? `${base} [${code}]` : base;
  return shown.length ? `${text}: ${shown.join("; ")}` : text;
}

const MAX_FILE_CONTEXT_CHARS = 50000;
const MAX_TOTAL_FILE_CONTEXT_CHARS = 100000;

/**
 * Check files[].context against the per-file and combined limits.
 * Returns an error message, or undefined when the contexts are within limits.
 */
function validateFileContexts(
  files: DeepResearchCreateOptions["files"]
): string | undefined {
  if (!files) return undefined;
  let total = 0;
  for (let i = 0; i < files.length; i++) {
    const ctx = files[i]?.context;
    if (!ctx) continue;
    if (ctx.length > MAX_FILE_CONTEXT_CHARS) {
      return `files[${i}].context exceeds 50,000 character limit (${ctx.length} characters)`;
    }
    total += ctx.length;
  }
  if (total > MAX_TOTAL_FILE_CONTEXT_CHARS) {
    return `files[].context combined length exceeds 100,000 character limit (${total} characters)`;
  }
  return undefined;
}

/**
 * Check tools.ultrasearch: a boolean, or an object with a finite max_usd above 0.
 * Returns an error message, or undefined when the value is valid or absent.
 */
function validateUltrasearch(tools: unknown): string | undefined {
  const value = (tools as Record<string, any> | undefined)?.ultrasearch;
  if (value === undefined || typeof value === "boolean") return undefined;
  const maxUsd =
    value !== null && typeof value === "object" ? value.max_usd : undefined;
  if (typeof maxUsd !== "number" || !Number.isFinite(maxUsd) || maxUsd <= 0) {
    return "tools.ultrasearch must be a boolean or { max_usd: number } with max_usd above 0";
  }
  return undefined;
}

/**
 * Build the request fields that are valid for both freeform and workflow runs.
 *
 * Workflow templates supply the freeform fields (prompt, strategy, report
 * format) but everything below is a per-run concern, so a workflow run accepts
 * the same values a freeform run does. Request-body values win over the
 * template server-side, except `tools`, which is merged with it.
 */
function buildSharedFields(
  options: DeepResearchCreateOptions
): Record<string, any> {
  const fields: Record<string, any> = {};

  if (options.tools) {
    fields.tools = options.tools;
  } else if (options.codeExecution !== undefined) {
    // Backward compatibility: top-level code_execution (deprecated)
    fields.code_execution = options.codeExecution;
  }

  if (options.search) {
    const search: Record<string, any> = {};
    if (options.search.searchType) search.search_type = options.search.searchType;
    if (options.search.includedSources)
      search.included_sources = options.search.includedSources;
    if (options.search.excludedSources)
      search.excluded_sources = options.search.excludedSources;
    if (options.search.sourceBiases)
      search.source_biases = options.search.sourceBiases;
    if (options.search.startDate) search.start_date = options.search.startDate;
    if (options.search.endDate) search.end_date = options.search.endDate;
    if (options.search.referenceDate)
      search.reference_date = options.search.referenceDate;
    if (options.search.historicalCache !== undefined)
      search.historical_cache = options.search.historicalCache;
    if (options.search.historicalCacheStrict !== undefined)
      search.historical_cache_strict = options.search.historicalCacheStrict;
    if (options.search.category) search.category = options.search.category;
    if (options.search.countryCode !== undefined)
      search.country_code = options.search.countryCode;
    fields.search = search;
  }

  if (options.urls) fields.urls = options.urls;
  if (options.files) fields.files = options.files;
  if (options.deliverables) fields.deliverables = options.deliverables;
  if (options.mcpServers) {
    fields.mcp_servers = options.mcpServers.map(
      ({ toolPrefix, allowedTools, ...server }) => {
        const mapped: Record<string, any> = { ...server };
        if (toolPrefix !== undefined) mapped.tool_prefix = toolPrefix;
        if (allowedTools !== undefined) mapped.allowed_tools = allowedTools;
        return mapped;
      }
    );
  }
  if (options.skills !== undefined) fields.skills = options.skills;
  if (options.previousReports) fields.previous_reports = options.previousReports;
  if (options.webhookUrl) fields.webhook_url = options.webhookUrl;
  if (options.brandCollectionId)
    fields.brand_collection_id = options.brandCollectionId;
  if (options.coverArt) {
    const { kind, data, url, filename, mediaType } = options.coverArt;
    const coverArt: Record<string, any> = {};
    if (kind !== undefined) coverArt.kind = kind;
    if (data !== undefined) coverArt.data = data;
    if (url !== undefined) coverArt.url = url;
    if (filename !== undefined) coverArt.filename = filename;
    if (mediaType !== undefined) coverArt.mediaType = mediaType;
    fields.cover_art = coverArt;
  }
  if (options.alertEmail) {
    fields.alert_email =
      typeof options.alertEmail === "string"
        ? options.alertEmail
        : {
            email: options.alertEmail.email,
            custom_url: options.alertEmail.custom_url,
          };
  }
  if (options.metadata) fields.metadata = options.metadata;
  if (options.hitl) {
    const hitl: Record<string, any> = {};
    if (options.hitl.planningQuestions !== undefined)
      hitl.planning_questions = options.hitl.planningQuestions;
    if (options.hitl.planReview !== undefined)
      hitl.plan_review = options.hitl.planReview;
    if (options.hitl.sourceReview !== undefined)
      hitl.source_review = options.hitl.sourceReview;
    if (options.hitl.outlineReview !== undefined)
      hitl.outline_review = options.hitl.outlineReview;
    fields.hitl = hitl;
  }

  return fields;
}

// Valyu API client
/** "lite" is the old name of "standard": send "standard", as the Python SDK does. */
function apiMode<T extends string | undefined>(mode: T): T | "standard" {
  return mode === "lite" ? "standard" : mode;
}

export class Valyu {
  private baseUrl: string;
  private headers: Record<string, string>;
  private client: AxiosInstance;
  // Timeout for DeepResearch, batch and workflow requests (0 = none)
  private timeout: number;
  // Automatic 429 retries for search/contents/answer/create calls (0 = none)
  private maxRateLimitRetries: number;
  // taskId -> last ETag (if any) and status response, for conditional polling
  private pollCache = new Map<
    string,
    { etag?: string; status: DeepResearchStatusResponse }
  >();

  // DeepResearch namespace
  public deepresearch: {
    create: (
      options: DeepResearchCreateOptions
    ) => Promise<DeepResearchCreateResponse>;
    status: (
      taskId: string,
      options?: DeepResearchStatusOptions
    ) => Promise<DeepResearchStatusResponse>;
    wait: (
      taskId: string,
      options?: WaitOptions
    ) => Promise<DeepResearchStatusResponse>;
    stream: (
      taskId: string,
      callback: StreamCallback,
      options?: StreamOptions
    ) => Promise<void>;
    list: (options: ListOptions) => Promise<DeepResearchListResponse>;
    update: (
      taskId: string,
      instruction: string
    ) => Promise<DeepResearchUpdateResponse>;
    cancel: (taskId: string) => Promise<DeepResearchCancelResponse>;
    delete: (taskId: string) => Promise<DeepResearchDeleteResponse>;
    togglePublic: (
      taskId: string,
      isPublic: boolean
    ) => Promise<DeepResearchTogglePublicResponse>;
    getAssets: (
      taskId: string,
      assetId: string,
      options?: DeepResearchGetAssetsOptions
    ) => Promise<DeepResearchGetAssetsResponse>;
    respond: (
      taskId: string,
      interactionId: string,
      response: Record<string, any>
    ) => Promise<DeepResearchRespondResponse>;
    respondPlanningQuestions: (taskId: string, interactionId: string, answers: { question: string; answer: string }[]) => Promise<DeepResearchRespondResponse>;
    approvePlan: (taskId: string, interactionId: string, modifications?: string) => Promise<DeepResearchRespondResponse>;
    respondSourceReview: (taskId: string, interactionId: string, options?: { includedDomains?: string[]; excludedDomains?: string[] }) => Promise<DeepResearchRespondResponse>;
    approveOutline: (taskId: string, interactionId: string, modifications?: string) => Promise<DeepResearchRespondResponse>;
    edit: (
      taskId: string,
      options: DeepResearchEditOptions
    ) => Promise<DeepResearchEditResponse>;
    getEdit: (taskId: string, editId: string) => Promise<DeepResearchEditResponse>;
    listEdits: (taskId: string) => Promise<DeepResearchEditListResponse>;
    waitForEdit: (
      taskId: string,
      editId: string,
      options?: WaitForEditOptions
    ) => Promise<DeepResearchEditResponse & { success: true }>;
    listVersions: (taskId: string) => Promise<DeepResearchVersionListResponse>;
    restoreVersion: (
      taskId: string,
      version: number
    ) => Promise<DeepResearchRestoreVersionResponse>;
  };

  // Batch API namespace
  public batch: {
    create: (options?: CreateBatchOptions) => Promise<CreateBatchResponse>;
    status: (batchId: string) => Promise<BatchStatusResponse>;
    addTasks: (
      batchId: string,
      options: AddBatchTasksOptions
    ) => Promise<AddBatchTasksResponse>;
    listTasks: (
      batchId: string,
      options?: ListBatchTasksOptions
    ) => Promise<ListBatchTasksResponse>;
    cancel: (batchId: string) => Promise<CancelBatchResponse>;
    list: (options?: ListBatchesOptions) => Promise<ListBatchesResponse>;
    waitForCompletion: (
      batchId: string,
      options?: BatchWaitOptions
    ) => Promise<DeepResearchBatch>;
  };

  // Datasources API namespace
  public datasources: {
    list: (options?: DatasourcesListOptions) => Promise<DatasourcesListResponse>;
    categories: () => Promise<DatasourcesCategoriesResponse>;
    search: (
      query: string,
      options?: DatasourcesSearchOptions
    ) => Promise<DatasourcesSearchResponse>;
  };

  // Workflows API namespace
  public workflows: {
    /** @deprecated Task templates are deprecated. Use `workflows.definitions.list()`. */
    list: (options?: WorkflowsListOptions) => Promise<WorkflowsListResponse>;
    /** @deprecated Task templates are deprecated. Use `workflows.definitions.get()`. */
    get: (slug: string, version?: number) => Promise<WorkflowResponse>;
    /** @deprecated Task templates are deprecated. Use `workflows.definitions.versions()`. */
    versions: (slug: string) => Promise<WorkflowVersionsResponse>;
    /** @deprecated Task templates are deprecated. Use `workflows.runs.estimate()`. */
    preview: (
      slug: string,
      options?: WorkflowPreviewOptions
    ) => Promise<WorkflowPreviewResponse>;
    /** @deprecated Task templates are deprecated. Use `workflows.definitions.save()`. */
    create: (options: WorkflowCreateOptions) => Promise<WorkflowResponse>;
    /** @deprecated Task templates are deprecated. Use `workflows.definitions.save()`. */
    update: (
      slug: string,
      options: WorkflowUpdateOptions
    ) => Promise<WorkflowResponse>;
    /** @deprecated Task templates are deprecated. Use `workflows.definitions.delete()`. */
    delete: (slug: string) => Promise<WorkflowDeleteResponse>;
    /** Graph workflow definitions. */
    definitions: {
      list: (options?: WorkflowDefinitionListOptions) => Promise<WorkflowApiResult<Record<string, any>>>;
      get: (name: string, options?: WorkflowDefinitionGetOptions) => Promise<WorkflowApiResult<Record<string, any>>>;
      versions: (name: string, options?: { ownerOrg?: string }) => Promise<WorkflowApiResult<{ versions: any[] }>>;
      validate: (definition: WorkflowDefinition) => Promise<WorkflowApiResult<{ ok: boolean; digest: string | null; errors: WorkflowIssue[]; warnings: WorkflowIssue[]; graph: Record<string, any> | null }>>;
      /** Save the next version of a name. A refused save has `code` `workflow_definition.invalid`; `error` and `details.errors` list each issue with its code, step and path. */
      save: (definition: WorkflowDefinition, options?: WorkflowDefinitionSaveOptions) => Promise<WorkflowApiResult<Record<string, any>>>;
      /** Change the editor positions of steps. It does not change the compile digest. */
      setLayout: (name: string, options: WorkflowLayoutOptions) => Promise<WorkflowApiResult<Record<string, any>>>;
      fork: (options: WorkflowForkOptions) => Promise<WorkflowApiResult<Record<string, any>>>;
      share: (name: string, options: WorkflowShareOptions) => Promise<WorkflowApiResult<{ name: string; shared_with: string[]; forkable: boolean }>>;
      delete: (name: string) => Promise<WorkflowApiResult<{ name: string; deleted: boolean; deleted_at: string; versions: number }>>;
      programs: () => Promise<WorkflowApiResult<{ programs: any[] }>>;
      /** List definitions with paging (`GET /workflows/definitions`). The list key is `definitions`; `next_cursor` is always present and is `null` on the last page. Pass it as `cursor` for the next page. */
      listPage: (options?: WorkflowDefinitionListPageOptions) => Promise<WorkflowApiResult<{ definitions: WorkflowDefinitionListItem[]; next_cursor: string | null }>>;
      /** List the versions of one name, oldest first, with paging (`GET /workflows/definitions/{name}/versions`). Without `limit`, every version. */
      versionsPage: (name: string, options?: WorkflowDefinitionVersionsPageOptions) => Promise<WorkflowApiResult<{ versions: any[]; next_cursor: string | null }>>;
      /** Copy a shipped definition, or one that another organisation shares as forkable, into your organisation (`POST /workflows/definitions/{name}/fork`). `name` is the source. The answer is the answer of a save. */
      forkFrom: (name: string, options?: WorkflowDefinitionForkFromOptions) => Promise<WorkflowApiResult<Record<string, any>>>;
      /** Free preview of the monitor triggers of a definition, or of a saved name and version (`POST /workflows/definitions/validate/triggers`). */
      validateTriggers: (options: WorkflowTriggerPreviewOptions) => Promise<WorkflowApiResult<WorkflowTriggerPreview>>;
      /** The same operations as above, on the canonical `/workflows/definitions...` paths. The names match the Python SDK (`definitions.canonical`). */
      canonical: {
        list: (options?: WorkflowDefinitionListPageOptions) => Promise<WorkflowApiResult<{ definitions: WorkflowDefinitionListItem[]; next_cursor: string | null }>>;
        get: (name: string, options?: WorkflowDefinitionGetOptions) => Promise<WorkflowApiResult<Record<string, any>>>;
        versions: (name: string, options?: WorkflowDefinitionVersionsPageOptions) => Promise<WorkflowApiResult<{ versions: any[]; next_cursor: string | null }>>;
        save: (definition: WorkflowDefinition, options?: WorkflowDefinitionSaveOptions) => Promise<WorkflowApiResult<Record<string, any>>>;
        validate: (definition: WorkflowDefinition) => Promise<WorkflowApiResult<{ ok: boolean; digest: string | null; errors: WorkflowIssue[]; warnings: WorkflowIssue[]; graph: Record<string, any> | null }>>;
        validateTriggers: (options: WorkflowTriggerPreviewOptions) => Promise<WorkflowApiResult<WorkflowTriggerPreview>>;
        setLayout: (name: string, options: WorkflowLayoutOptions) => Promise<WorkflowApiResult<Record<string, any>>>;
        share: (name: string, options: WorkflowShareOptions) => Promise<WorkflowApiResult<{ name: string; shared_with: string[]; forkable: boolean }>>;
        delete: (name: string, options?: { ownerOrg?: string }) => Promise<WorkflowApiResult<{ id: string; name: string; deleted: boolean; deleted_at: string; versions: number }>>;
        fork: (name: string, options?: WorkflowDefinitionForkFromOptions) => Promise<WorkflowApiResult<Record<string, any>>>;
      };
    };
    /** Runs of graph workflows. */
    runs: {
      /** Start a run. This reserves spend. */
      start: (options: WorkflowRunOptions) => Promise<WorkflowApiResult<Record<string, any>>>;
      /** Price range for a run. It creates nothing and accepts partial inputs. */
      estimate: (options: Omit<WorkflowRunOptions, "idempotencyKey" | "webhookUrl">) => Promise<WorkflowApiResult<{ estimate: WorkflowEstimate; consents_needed: string[]; [key: string]: any }>>;
      /** Read a run. `status` is queued, running, awaiting_input, completed, failed or cancelled. `pending_checkpoints` lists each checkpoint that waits for you. */
      get: (runId: string, options?: WorkflowRunGetOptions) => Promise<WorkflowApiResult<WorkflowRun>>;
      /** Poll `get` until the run ends, or until it waits at a checkpoint. After `timeoutMs` it returns the last response: read `status`. */
      wait: (runId: string, options?: WorkflowWaitOptions) => Promise<WorkflowApiResult<WorkflowRun>>;
      list: (options?: WorkflowRunListOptions) => Promise<WorkflowApiResult<{ runs: WorkflowRunSummary[]; next_cursor: string | null }>>;
      cancel: (runId: string) => Promise<WorkflowApiResult<WorkflowRun>>;
      /** Retry failed steps or items. This reserves spend. With `idempotencyKey`, the same key and request starts nothing and answers the run as it is (`idempotentReplayed: true`). */
      retry: (runId: string, options?: WorkflowRetryOptions) => Promise<WorkflowApiResult<WorkflowRun>>;
      /** Free. Show which steps a fork of a finished run would reuse and which it would run again. It creates nothing and has no price. */
      forkPreview: (runId: string, options?: WorkflowForkRunOptions) => Promise<WorkflowApiResult<WorkflowForkPreview>>;
      /** Create a new run that reuses the finished steps of `runId` and runs the others. This reserves spend for the steps that run again only. */
      fork: (runId: string, options?: WorkflowForkRunOptions) => Promise<WorkflowApiResult<Record<string, any>>>;
      /** Delete a finished run (completed, failed or cancelled). A 202 answer (`pending: true`) means the clean-up goes on: call again after `retry_after` seconds (also `retryAfter`). */
      delete: (runId: string) => Promise<WorkflowApiResult<WorkflowRunDeleteResult>>;
      /** Read what a verify step did: the report versions, the corrections and the open questions. */
      findings: (runId: string, stepId: string) => Promise<WorkflowApiResult<WorkflowStepFindings>>;
      /** Find the run and step of a task that a run made. */
      findTask: (taskId: string) => Promise<WorkflowApiResult<WorkflowTaskLocation>>;
      /** Read the public link state of a run. */
      getShare: (runId: string) => Promise<WorkflowApiResult<WorkflowRunShare>>;
      /** Turn the public read-only link of a run on or off. */
      setShare: (runId: string, options: { public: boolean }) => Promise<WorkflowApiResult<WorkflowRunShare>>;
      stepData: (runId: string, stepId: string, options?: { item?: string }) => Promise<WorkflowApiResult<{ data: any }>>;
      stepReport: (runId: string, stepId: string, options?: { item?: string; version?: number }) => Promise<WorkflowApiResult<Record<string, any>>>;
      stepItems: (runId: string, stepId: string, options?: { limit?: number; cursor?: string }) => Promise<WorkflowApiResult<{ items: any[]; total: number; next_cursor: string | null }>>;
      getCheckpoint: (runId: string, checkpointId: string) => Promise<WorkflowApiResult<WorkflowCheckpoint>>;
      approveCheckpoint: (runId: string, checkpointId: string, options: WorkflowCheckpointApproveOptions) => Promise<WorkflowApiResult<WorkflowRun & { versions: any; warnings: any[] }>>;
      /** Download the file that an output step built. */
      downloadOutput: (runId: string, stepId: string) => Promise<WorkflowApiResult<{ data: Buffer; contentType: string | null; filename: string | null }>>;
    };
    /** Schedules: run a saved workflow version with fixed inputs on a cadence. */
    schedules: {
      /** The next 5 fire times of a trigger. It saves nothing. */
      preview: (options: { trigger: WorkflowScheduleTrigger }) => Promise<WorkflowApiResult<{ trigger: WorkflowScheduleTrigger; next_fires: string[] }>>;
      /** Create a schedule. A step that needs `allowPublish` or `allowUltrasearch` needs the consent here. With `idempotencyKey`, the same key and request answers the schedule again (`idempotentReplayed: true`). */
      create: (options: WorkflowScheduleCreateOptions) => Promise<WorkflowApiResult<WorkflowSchedule>>;
      /** List your schedules, newest first. Follow `next_cursor`. */
      list: (options?: WorkflowScheduleListOptions) => Promise<WorkflowApiResult<{ schedules: WorkflowSchedule[]; next_cursor?: string | null }>>;
      get: (scheduleId: string) => Promise<WorkflowApiResult<WorkflowSchedule>>;
      update: (scheduleId: string, options: WorkflowScheduleUpdateOptions) => Promise<WorkflowApiResult<WorkflowSchedule>>;
      pause: (scheduleId: string) => Promise<WorkflowApiResult<WorkflowSchedule>>;
      /** Resume a paused schedule. The API checks the version, the inputs and the consents again. */
      resume: (scheduleId: string) => Promise<WorkflowApiResult<WorkflowSchedule>>;
      /** Start one run now. This reserves spend. The timing of the schedule does not change. */
      runNow: (scheduleId: string, options?: { idempotencyKey?: string }) => Promise<WorkflowApiResult<{ run_id: string; schedule: WorkflowSchedule }>>;
      delete: (scheduleId: string) => Promise<WorkflowApiResult<{ id: string; deleted: boolean }>>;
    };
    /** Monitor triggers: turn the triggers of a saved workflow on and off, read the matches, run a test. Every method after `create` takes the activation `id`. */
    activations: {
      /** List the monitor triggers of your organisation, with `monitors_used` and `monitors_limit`. Follow `next_cursor`. */
      list: (options?: WorkflowActivationListOptions) => Promise<WorkflowApiResult<{ activations: WorkflowActivation[]; monitors_used?: number; monitors_limit?: number; next_cursor?: string | null }>>;
      /** Create the trigger of a saved workflow (`workflow` is the name) and turn it on (`enabled: false` saves it off). It needs a subscription plan and an API key with no budget cap. With `idempotencyKey`, the same key and request answers the activation again (`idempotentReplayed: true`). */
      create: (options: WorkflowActivationCreateOptions) => Promise<WorkflowApiResult<WorkflowActivation>>;
      get: (id: string, options?: { ownerOrg?: string }) => Promise<WorkflowApiResult<WorkflowActivation>>;
      /** Move to another version, set or clear the daily cap, or change the run options. Send only what changes. */
      update: (id: string, options: WorkflowActivationUpdateOptions) => Promise<WorkflowApiResult<WorkflowActivation>>;
      /** Delete the trigger and its monitors. Past runs stay. */
      delete: (id: string, options?: { ownerOrg?: string }) => Promise<WorkflowApiResult<{ id: string; deleted: boolean; deleted_at?: string }>>;
      /** Turn the trigger on. After an automatic pause, this starts the counts again. */
      on: (id: string, options?: { ownerOrg?: string }) => Promise<WorkflowApiResult<WorkflowActivation>>;
      off: (id: string, options?: { ownerOrg?: string }) => Promise<WorkflowApiResult<WorkflowActivation>>;
      /** Pause the trigger. Matching stops like `off`; `status` is `paused` and `pause_reason` says the owner paused it. `resume` or `on` turns it on again. */
      pause: (id: string, options?: { ownerOrg?: string }) => Promise<WorkflowApiResult<WorkflowActivation>>;
      /** Resume a paused or off trigger: the same as `on` (the same checks, plan and consents). */
      resume: (id: string, options?: { ownerOrg?: string }) => Promise<WorkflowApiResult<WorkflowActivation>>;
      /** Free. The trigger blocks that a move to `version` would add, change, remove or keep. */
      diff: (id: string, version: number, options?: { ownerOrg?: string }) => Promise<WorkflowApiResult<{ workflow: { name: string; version: number }; diff: WorkflowBlockDiff }>>;
      /** The matches of the last 14 days, newest first. */
      events: (id: string, options?: WorkflowActivationEventsOptions) => Promise<WorkflowApiResult<{ events: WorkflowActivationEvent[]; next_cursor?: string | null }>>;
      /** Start ONE REAL, PAID run from a sample. `confirm: true` is required. A test run does not count toward the daily cap. With `idempotencyKey`, a repeat answers the same run; this route sends no `Idempotent-Replayed` header, so `idempotentReplayed` is not set. */
      test: (id: string, options: WorkflowActivationTestOptions) => Promise<WorkflowApiResult<{ run_id: string; activation: WorkflowActivation }>>;
      /** Free. Check the trigger blocks of a definition, or of a saved name and version. Same route as `definitions.validateTriggers`. */
      previewTriggers: (options: WorkflowTriggerPreviewOptions) => Promise<WorkflowApiResult<WorkflowTriggerPreview>>;
    };
    uploads: {
      /** Sign an upload URL for a large file input. */
      sign: (options: WorkflowUploadSignOptions) => Promise<WorkflowApiResult<{ upload_id: string; url: string; method: string; headers: Record<string, string>; expires_at: string }>>;
      /** Sign an upload, send the bytes, and return the `upload_id`. Use `{ upload_id }` as the input value in `runs.start()`. */
      upload: (options: WorkflowUploadOptions) => Promise<WorkflowApiResult<{ upload_id: string }>>;
    };
  };

  // Monitor API namespace
  public monitor: {
    create: (options: MonitorCreateOptions) => Promise<MonitorResponse>;
    list: (options?: MonitorListOptions) => Promise<MonitorListResponse>;
    get: (monitorId: string) => Promise<MonitorResponse>;
    update: (
      monitorId: string,
      options: MonitorUpdateOptions
    ) => Promise<MonitorResponse>;
    delete: (monitorId: string) => Promise<MonitorDeleteResponse>;
    /** Shorthand for `update(id, { active: false })`. */
    pause: (monitorId: string) => Promise<MonitorResponse>;
    /** Shorthand for `update(id, { active: true })`. */
    resume: (monitorId: string) => Promise<MonitorResponse>;
    testWebhook: (monitorId: string) => Promise<MonitorWebhookTestResponse>;
    rotateWebhookSecret: (monitorId: string) => Promise<MonitorResponse>;
    alerts: {
      list: (options?: MonitorAlertsListOptions) => Promise<MonitorAlertsListResponse>;
      get: (alertId: string) => Promise<MonitorAlertResponse>;
    };
    feedback: {
      submit: (
        alertId: string,
        options: MonitorFeedbackOptions
      ) => Promise<MonitorFeedbackResponse>;
      get: (alertId: string) => Promise<MonitorFeedbackResponse>;
      delete: (alertId: string) => Promise<MonitorFeedbackDeleteResponse>;
      list: (
        monitorId: string,
        options?: MonitorFeedbackListOptions
      ) => Promise<MonitorFeedbackListResponse>;
    };
  };

  /**
   * @param apiKey - API key (default: the VALYU_API_KEY environment variable)
   * @param baseUrl - API base URL
   * @param options.timeout - Timeout in milliseconds for DeepResearch, batch
   *   and workflow requests (default: 120000; 0 disables it)
   * @param options.maxRateLimitRetries - How many times to automatically
   *   retry a 429 on search/contents/answer/create calls (default: 2; 0 disables it)
   */
  constructor(
    apiKey?: string,
    baseUrl: string = "https://api.valyu.ai/v1",
    options: ValyuOptions = {}
  ) {
    if (!apiKey) {
      apiKey = process.env.VALYU_API_KEY;
      if (!apiKey) {
        throw new Error("VALYU_API_KEY is not set");
      }
    }
    this.baseUrl = baseUrl;
    this.timeout = options.timeout ?? DEFAULT_REQUEST_TIMEOUT_MS;
    this.maxRateLimitRetries =
      options.maxRateLimitRetries ?? DEFAULT_MAX_RATE_LIMIT_RETRIES;
    this.headers = {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "User-Agent": `valyu-js/${SDK_VERSION}`,
      "X-Valyu-SDK": "valyu-js",
      "X-Valyu-SDK-Version": SDK_VERSION,
    };

    this.client = axios.create({
      baseURL: this.baseUrl,
      headers: this.headers,
      httpAgent: new http.Agent({ keepAlive: true }),
      httpsAgent: new https.Agent({ keepAlive: true }),
    });
    // DeepResearch responses: remove internal keys (stripInternalFields).
    this.client.interceptors?.response?.use((response) => {
      if (String(response?.config?.url ?? "").includes("/deepresearch")) stripInternalFields(response.data);
      return response;
    });

    // Initialize DeepResearch namespace
    this.deepresearch = {
      create: this._deepresearchCreate.bind(this),
      status: this._deepresearchStatus.bind(this),
      wait: this._deepresearchWait.bind(this),
      stream: this._deepresearchStream.bind(this),
      list: this._deepresearchList.bind(this),
      update: this._deepresearchUpdate.bind(this),
      cancel: this._deepresearchCancel.bind(this),
      delete: this._deepresearchDelete.bind(this),
      togglePublic: this._deepresearchTogglePublic.bind(this),
      getAssets: this._deepresearchGetAssets.bind(this),
      respond: this._deepresearchRespond.bind(this),
      respondPlanningQuestions: this._deepresearchRespondPlanningQuestions.bind(this),
      approvePlan: this._deepresearchApprovePlan.bind(this),
      respondSourceReview: this._deepresearchRespondSourceReview.bind(this),
      approveOutline: this._deepresearchApproveOutline.bind(this),
      edit: this._deepresearchEdit.bind(this),
      getEdit: this._deepresearchGetEdit.bind(this),
      listEdits: this._deepresearchListEdits.bind(this),
      waitForEdit: this._deepresearchWaitForEdit.bind(this),
      listVersions: this._deepresearchListVersions.bind(this),
      restoreVersion: this._deepresearchRestoreVersion.bind(this),
    };

    // Initialize Batch namespace
    this.batch = {
      create: this._batchCreate.bind(this),
      status: this._batchStatus.bind(this),
      addTasks: this._batchAddTasks.bind(this),
      listTasks: this._batchListTasks.bind(this),
      cancel: this._batchCancel.bind(this),
      list: this._batchList.bind(this),
      waitForCompletion: this._batchWaitForCompletion.bind(this),
    };

    // Initialize Datasources namespace
    this.datasources = {
      list: this._datasourcesList.bind(this),
      categories: this._datasourcesCategories.bind(this),
      search: this._datasourcesSearch.bind(this),
    };

    // Initialize Workflows namespace
    this.workflows = {
      list: this._workflowsList.bind(this),
      get: this._workflowsGet.bind(this),
      versions: this._workflowsVersions.bind(this),
      preview: this._workflowsPreview.bind(this),
      create: this._workflowsCreate.bind(this),
      update: this._workflowsUpdate.bind(this),
      delete: this._workflowsDelete.bind(this),
      definitions: {
        list: (o = {}) => this._wf("GET", "/workflows", { query: { kind: o.kind ?? "graph", scope: o.scope, q: o.q, limit: o.limit, cursor: o.cursor } }),
        get: (name, o = {}) => this._wf("GET", `/workflows/${encodeURIComponent(name)}`, { query: { version: o.version, owner_org: o.ownerOrg } }),
        versions: (name, o = {}) => this._wf("GET", `/workflows/${encodeURIComponent(name)}/versions`, { query: { owner_org: o.ownerOrg } }),
        validate: (definition) => this._wf("POST", "/workflows/validate", { body: { definition } }),
        save: (definition, o = {}) => this._wf("POST", "/workflows", { body: { definition, ...(o.baseVersion !== undefined ? { base_version: o.baseVersion } : {}), ...(o.layout !== undefined ? { layout: o.layout } : {}) } }),
        setLayout: (name, o) => this._wf("PUT", `/workflows/${encodeURIComponent(name)}/layout`, { body: { layout: o.layout, ...(o.version !== undefined ? { version: o.version } : {}) } }),
        fork: (o) => this._wf("POST", "/workflows", { body: { forked_from: { owner_org: o.ownerOrg, name: o.name, version: o.version }, ...(o.newName !== undefined ? { name: o.newName } : {}) } }),
        share: (name, o) => this._wf("PUT", `/workflows/${encodeURIComponent(name)}/sharing`, { body: { orgs: o.orgs, ...(o.forkable !== undefined ? { forkable: o.forkable } : {}) } }),
        delete: (name) => this._wf("DELETE", `/workflows/${encodeURIComponent(name)}`),
        programs: () => this._wf("GET", "/workflows/programs"),
        listPage: (o = {}) => this._wf("GET", "/workflows/definitions", { query: { q: o.q, scope: o.scope, owner_org: o.ownerOrg, limit: o.limit, cursor: o.cursor } }),
        versionsPage: (name, o = {}) => this._wf("GET", `/workflows/definitions/${encodeURIComponent(name)}/versions`, { query: { owner_org: o.ownerOrg, limit: o.limit, cursor: o.cursor } }),
        forkFrom: (name, o = {}) => this._wf("POST", `/workflows/definitions/${encodeURIComponent(name)}/fork`, { body: { ...(o.ownerOrg !== undefined ? { owner_org: o.ownerOrg } : {}), ...(o.version !== undefined ? { version: o.version } : {}), ...(o.newName !== undefined ? { new_name: o.newName } : {}) } }),
        validateTriggers: (o) => this._wf("POST", "/workflows/definitions/validate/triggers", { body: this._wfTriggerPreviewBody(o) }),
        canonical: {
          list: (o = {}) => this._wf("GET", "/workflows/definitions", { query: { q: o.q, scope: o.scope, owner_org: o.ownerOrg, limit: o.limit, cursor: o.cursor } }),
          get: (name, o = {}) => this._wf("GET", `/workflows/definitions/${encodeURIComponent(name)}`, { query: { version: o.version, owner_org: o.ownerOrg } }),
          versions: (name, o = {}) => this._wf("GET", `/workflows/definitions/${encodeURIComponent(name)}/versions`, { query: { owner_org: o.ownerOrg, limit: o.limit, cursor: o.cursor } }),
          save: (definition, o = {}) => this._wf("POST", "/workflows/definitions", { body: { definition, ...(o.baseVersion !== undefined ? { base_version: o.baseVersion } : {}), ...(o.layout !== undefined ? { layout: o.layout } : {}) } }),
          validate: (definition) => this._wf("POST", "/workflows/definitions/validate", { body: { definition } }),
          validateTriggers: (o) => this._wf("POST", "/workflows/definitions/validate/triggers", { body: this._wfTriggerPreviewBody(o) }),
          setLayout: (name, o) => this._wf("PUT", `/workflows/definitions/${encodeURIComponent(name)}/layout`, { body: { layout: o.layout, ...(o.version !== undefined ? { version: o.version } : {}) } }),
          share: (name, o) => this._wf("PUT", `/workflows/definitions/${encodeURIComponent(name)}/sharing`, { body: { orgs: o.orgs, ...(o.forkable !== undefined ? { forkable: o.forkable } : {}) } }),
          delete: (name, o = {}) => this._wf("DELETE", `/workflows/definitions/${encodeURIComponent(name)}`, { query: { owner_org: o.ownerOrg } }),
          fork: (name, o = {}) => this._wf("POST", `/workflows/definitions/${encodeURIComponent(name)}/fork`, { body: { ...(o.ownerOrg !== undefined ? { owner_org: o.ownerOrg } : {}), ...(o.version !== undefined ? { version: o.version } : {}), ...(o.newName !== undefined ? { new_name: o.newName } : {}) } }),
        },
      },
      runs: {
        start: (o) => this._wf("POST", "/workflows/runs", { body: this._wfRunBody(o), idempotencyKey: o.idempotencyKey }),
        estimate: (o) => this._wf("POST", "/workflows/runs/estimate", { body: this._wfRunBody(o as WorkflowRunOptions) }),
        get: (runId, o = {}) => this._wf("GET", `/workflows/runs/${encodeURIComponent(runId)}`, { ifNoneMatch: o.ifNoneMatch }),
        wait: (runId, o = {}) => this._wfWait(runId, o),
        list: (o = {}) => this._wf("GET", "/workflows/runs", { query: { limit: o.limit, cursor: o.cursor, status: o.status, workflow: o.workflow, q: o.q, terminal: o.terminal ? "true" : undefined } }),
        cancel: (runId) => this._wf("POST", `/workflows/runs/${encodeURIComponent(runId)}/cancel`, { body: {} }),
        retry: (runId, o = {}) => this._wf("POST", `/workflows/runs/${encodeURIComponent(runId)}/retry`, { body: { ...(o.steps !== undefined ? { steps: o.steps } : {}), ...(o.items !== undefined ? { items: o.items } : {}) }, idempotencyKey: o.idempotencyKey }),
        forkPreview: (runId, o = {}) => this._wf("POST", `/workflows/runs/${encodeURIComponent(runId)}/fork-preview`, { body: this._wfForkBody(o) }),
        fork: (runId, o = {}) => this._wf("POST", `/workflows/runs/${encodeURIComponent(runId)}/fork`, { body: this._wfForkBody(o), idempotencyKey: o.idempotencyKey }),
        delete: (runId) => this._wf("DELETE", `/workflows/runs/${encodeURIComponent(runId)}`),
        findings: (runId, stepId) => this._wf("GET", `/workflows/runs/${encodeURIComponent(runId)}/steps/${encodeURIComponent(stepId)}/findings`),
        findTask: (taskId) => this._wf("GET", `/workflows/tasks/${encodeURIComponent(taskId)}`),
        getShare: (runId) => this._wf("GET", `/workflows/runs/${encodeURIComponent(runId)}/share`),
        setShare: (runId, o) => this._wf("PUT", `/workflows/runs/${encodeURIComponent(runId)}/share`, { body: { public: o.public } }),
        // The route answers with the stored object itself: it is kept under `data`.
        stepData: (runId, stepId, o = {}) => this._wf("GET", `/workflows/runs/${encodeURIComponent(runId)}/steps/${encodeURIComponent(stepId)}/data`, { query: { item: o.item }, raw: true }),
        stepReport: (runId, stepId, o = {}) => this._wf("GET", `/workflows/runs/${encodeURIComponent(runId)}/steps/${encodeURIComponent(stepId)}/report`, { query: { item: o.item, version: o.version } }),
        stepItems: (runId, stepId, o = {}) => this._wf("GET", `/workflows/runs/${encodeURIComponent(runId)}/steps/${encodeURIComponent(stepId)}/items`, { query: { limit: o.limit, cursor: o.cursor } }),
        getCheckpoint: (runId, cid) => this._wf("GET", `/workflows/runs/${encodeURIComponent(runId)}/checkpoints/${encodeURIComponent(cid)}`),
        approveCheckpoint: (runId, cid, o) => this._wf("POST", `/workflows/runs/${encodeURIComponent(runId)}/checkpoints/${encodeURIComponent(cid)}/confirm`, { body: this._wfConfirmBody(o) }),
        downloadOutput: (runId, stepId) => this._wfDownload(`/workflows/runs/${encodeURIComponent(runId)}/outputs/${encodeURIComponent(stepId)}`),
      },
      schedules: {
        preview: (o) => this._wf("POST", "/workflows/schedules/preview", { body: { trigger: o.trigger } }),
        create: (o) => this._wf("POST", "/workflows/schedules", { body: this._wfScheduleBody(o), idempotencyKey: o.idempotencyKey }),
        list: (o = {}) => this._wf("GET", "/workflows/schedules", { query: { status: o.status, workflow: o.workflow, limit: o.limit, cursor: o.cursor } }),
        get: (id) => this._wf("GET", `/workflows/schedules/${encodeURIComponent(id)}`),
        update: (id, o) => this._wf("PATCH", `/workflows/schedules/${encodeURIComponent(id)}`, { body: this._wfScheduleBody(o) }),
        pause: (id) => this._wf("POST", `/workflows/schedules/${encodeURIComponent(id)}/pause`, { body: {} }),
        resume: (id) => this._wf("POST", `/workflows/schedules/${encodeURIComponent(id)}/resume`, { body: {} }),
        runNow: (id, o = {}) => this._wf("POST", `/workflows/schedules/${encodeURIComponent(id)}/run-now`, { body: {}, idempotencyKey: o.idempotencyKey }),
        delete: (id) => this._wf("DELETE", `/workflows/schedules/${encodeURIComponent(id)}`),
      },
      activations: {
        list: (o = {}) => this._wf("GET", "/workflows/activations", { query: { workflow: o.workflow, status: o.status, limit: o.limit, cursor: o.cursor } }),
        create: (o) => this._wf("POST", "/workflows/activations", { body: this._wfActivationBody(o), idempotencyKey: o.idempotencyKey }),
        get: (id, o = {}) => this._wf("GET", this._wfActivationPath(id), { query: { owner_org: o.ownerOrg } }),
        update: (id, o) => this._wf("PATCH", this._wfActivationPath(id), { query: { owner_org: o.ownerOrg }, body: this._wfActivationBody(o) }),
        delete: (id, o = {}) => this._wf("DELETE", this._wfActivationPath(id), { query: { owner_org: o.ownerOrg } }),
        on: (id, o = {}) => this._wf("POST", this._wfActivationPath(id, "/on"), { query: { owner_org: o.ownerOrg }, body: {} }),
        off: (id, o = {}) => this._wf("POST", this._wfActivationPath(id, "/off"), { query: { owner_org: o.ownerOrg }, body: {} }),
        pause: (id, o = {}) => this._wf("POST", this._wfActivationPath(id, "/pause"), { query: { owner_org: o.ownerOrg }, body: {} }),
        resume: (id, o = {}) => this._wf("POST", this._wfActivationPath(id, "/resume"), { query: { owner_org: o.ownerOrg }, body: {} }),
        diff: (id, version, o = {}) => this._wf("GET", this._wfActivationPath(id, "/diff"), { query: { version, owner_org: o.ownerOrg } }),
        events: (id, o = {}) => this._wf("GET", this._wfActivationPath(id, "/events"), { query: { status: o.status, limit: o.limit, cursor: o.cursor, owner_org: o.ownerOrg } }),
        test: (id, o) => this._wf("POST", this._wfActivationPath(id, "/test"), {
          query: { owner_org: o.ownerOrg },
          body: { sample: o.sample, confirm: o.confirm, ...(o.block !== undefined ? { block: o.block } : {}) },
          idempotencyKey: o.idempotencyKey,
        }),
        previewTriggers: (o) => this._wf("POST", "/workflows/definitions/validate/triggers", { body: this._wfTriggerPreviewBody(o) }),
      },
      uploads: {
        sign: (o) => this._wf("POST", "/workflows/uploads", { body: { filename: o.filename, media_type: o.mediaType, size: o.size } }),
        upload: (o) => this._wfUpload(o),
      },
    };

    // Initialize Monitor namespace
    this.monitor = {
      create: this._monitorCreate.bind(this),
      list: this._monitorList.bind(this),
      get: this._monitorGet.bind(this),
      update: this._monitorUpdate.bind(this),
      delete: this._monitorDelete.bind(this),
      pause: this._monitorPause.bind(this),
      resume: this._monitorResume.bind(this),
      testWebhook: this._monitorTestWebhook.bind(this),
      rotateWebhookSecret: this._monitorRotateWebhookSecret.bind(this),
      alerts: {
        list: this._monitorAlertsList.bind(this),
        get: this._monitorAlertsGet.bind(this),
      },
      feedback: {
        submit: this._monitorFeedbackSubmit.bind(this),
        get: this._monitorFeedbackGet.bind(this),
        delete: this._monitorFeedbackDelete.bind(this),
        list: this._monitorFeedbackList.bind(this),
      },
    };
  }

  /**
   * Validates a date bound: a bare date (YYYY-MM-DD) or a full ISO-8601 datetime.
   *
   * The API accepts a sub-day timestamp on startDate/endDate whenever
   * historicalCache is true - that is how an intraday point-in-time cutoff is
   * expressed, and without it a backtest can only be pinned to a whole day. This
   * validator used to accept YYYY-MM-DD only, so the SDK rejected those requests
   * before they were ever sent, and no JS caller could run a sub-day backtest.
   * (DeepResearchSearchConfig's own startDate/endDate docs already described the
   * datetime form, so the SDK contradicted itself.)
   *
   * Bare dates stay valid and unchanged. Enforcement of "a time component
   * requires historicalCache=true" stays server-side, where it already lives.
   */
  private validateDateFormat(date: string): boolean {
    const bareDate = /^\d{4}-\d{2}-\d{2}$/;
    const isoDateTime =
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})?$/;
    if (!bareDate.test(date) && !isoDateTime.test(date)) {
      return false;
    }
    const parsedDate = new Date(date);
    return parsedDate instanceof Date && !isNaN(parsedDate.getTime());
  }

  /**
   * Validates if a string is a valid URL
   */
  private validateUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Validates if a string is a valid domain (with optional path)
   */
  private validateDomain(domain: string): boolean {
    // Domain must have at least one dot and valid structure
    // Supports: example.com, example.com/path, subdomain.example.com/path/to/resource
    const domainRegex =
      /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(\/.+)?$/;
    return domainRegex.test(domain);
  }

  /**
   * Validates if a string is a valid dataset identifier (provider/datasetname)
   */
  private validateDatasetId(datasetId: string): boolean {
    // Dataset format: provider/datasetname (exactly one slash)
    // Provider and dataset name can contain alphanumeric, hyphens, underscores
    const parts = datasetId.split("/");
    if (parts.length !== 2) return false;

    const providerRegex = /^[a-zA-Z0-9_-]+$/;
    const datasetRegex = /^[a-zA-Z0-9_-]+$/;

    return (
      providerRegex.test(parts[0]) &&
      datasetRegex.test(parts[1]) &&
      parts[0].length > 0 &&
      parts[1].length > 0
    );
  }

  /**
   * Validates source strings (domains, URLs, or dataset IDs)
   */
  private validateSource(source: string): boolean {
    // Check if it's a valid URL
    if (this.validateUrl(source)) {
      return true;
    }

    // Check if it's a valid domain (with optional path)
    if (this.validateDomain(source)) {
      return true;
    }

    // Check if it's a valid dataset identifier
    if (this.validateDatasetId(source)) {
      return true;
    }

    return false;
  }

  /**
   * Validates an array of source strings
   */
  private validateSources(sources: string[]): {
    valid: boolean;
    invalidSources: string[];
  } {
    const invalidSources: string[] = [];

    for (const source of sources) {
      if (!this.validateSource(source)) {
        invalidSources.push(source);
      }
    }

    return {
      valid: invalidSources.length === 0,
      invalidSources,
    };
  }

  /**
   * Search for information using the Valyu DeepSearch API
   * @param query - The search query string
   * @param options - Search configuration options
   * @param options.searchType - Type of search: "web", "proprietary", "all", or "news"
   * @param options.maxNumResults - Maximum number of results (API default 5, this SDK sends 10 when unset). The API caps this at 20 unless your key has the increased-results permission; a higher value is lowered and the response carries a `max_num_results_capped` warning
   * @param options.maxPrice - Maximum cost of the whole request (API default 1000). Sent only when set
   * @param options.isToolCall - Whether this is a tool call
   * @param options.relevanceThreshold - Minimum relevance score (0-1)
   * @param options.includedSources - List of specific sources to include
   * @param options.excludeSources - List of URLs/domains to exclude from search results
   * @param options.excludedSources - Alias of excludeSources; excludeSources wins if both are set
   * @param options.category - Deprecated. Use `instructions` instead
   * @param options.scopePolicy - "advisory" (API default) or "strict". Strict searches exactly the datasets in includedSources and the response carries `source_scope`
   * @param options.hlsCoverage - Wiley HLS coverage: "hls" (API default) or "increased_coverage"
   * @param options.startDate - Start date filter (YYYY-MM-DD format)
   * @param options.endDate - End date filter (YYYY-MM-DD format)
   * @param options.historicalCache - When true and a date range is set, return the newest cached snapshot inside the range instead of the latest crawl. No-op without a date range (default: false)
   * @param options.includeAbstracts - Search PubMed's complete abstract corpus and return document-level abstracts instead of full-text papers (default: false)
   * @param options.includeImageLinks - When false, image markdown in result content `![alt](url)` becomes `[Image: alt]` (URL removed, alt text kept) and images with no alt text are removed (default: true)
   * @param options.countryCode - Country code filter for search results
   * @param options.responseLength - Response content length: "short"/"medium"/"large"/"max" or integer character count
   * @param options.fastMode - Fast mode for quicker but shorter results (default: false)
   * @param options.urlOnly - Returns shortened snippets (default: false)
   * @returns Promise resolving to search results
   */
  async search(
    query: string,
    options: SearchOptions = {}
  ): Promise<SearchResponse> {
    try {
      // `excludedSources` is an alias of `excludeSources`
      if (options.excludedSources !== undefined && options.excludeSources === undefined) {
        options = { ...options, excludeSources: options.excludedSources };
      }

      // Default values
      const defaultSearchType: SearchType = "all";
      const defaultMaxNumResults = 10;
      const defaultIsToolCall = true;
      const defaultRelevanceThreshold = 0.5;

      // Validate searchType
      let finalSearchType: SearchType = defaultSearchType;
      const providedSearchTypeString = options.searchType?.toLowerCase();

      if (
        providedSearchTypeString === "web" ||
        providedSearchTypeString === "proprietary" ||
        providedSearchTypeString === "all" ||
        providedSearchTypeString === "news"
      ) {
        finalSearchType = providedSearchTypeString as SearchType;
      } else if (options.searchType !== undefined) {
        return {
          success: false,
          error:
            "Invalid searchType provided. Must be one of: all, web, proprietary, news",
          tx_id: null,
          query,
          results: [],
          results_by_source: { web: 0, proprietary: 0 },
          total_deduction_dollars: 0.0,
          total_characters: 0,
        };
      }

      // Validate date formats
      if (options.startDate && !this.validateDateFormat(options.startDate)) {
        return {
          success: false,
          error:
            "Invalid startDate format. Must be YYYY-MM-DD or a full ISO-8601 datetime",
          tx_id: null,
          query,
          results: [],
          results_by_source: { web: 0, proprietary: 0 },
          total_deduction_dollars: 0.0,
          total_characters: 0,
        };
      }

      if (options.endDate && !this.validateDateFormat(options.endDate)) {
        return {
          success: false,
          error:
            "Invalid endDate format. Must be YYYY-MM-DD or a full ISO-8601 datetime",
          tx_id: null,
          query,
          results: [],
          results_by_source: { web: 0, proprietary: 0 },
          total_deduction_dollars: 0.0,
          total_characters: 0,
        };
      }

      // Validate maxNumResults range
      const maxNumResults = options.maxNumResults ?? defaultMaxNumResults;
      if (maxNumResults < 1 || maxNumResults > 100) {
        return {
          success: false,
          error: "maxNumResults must be between 1 and 100",
          tx_id: null,
          query,
          results: [],
          results_by_source: { web: 0, proprietary: 0 },
          total_deduction_dollars: 0.0,
          total_characters: 0,
        };
      }

      // Validate includedSources format
      if (options.includedSources !== undefined) {
        if (!Array.isArray(options.includedSources)) {
          return {
            success: false,
            error: "includedSources must be an array",
            tx_id: null,
            query,
            results: [],
            results_by_source: { web: 0, proprietary: 0 },
              total_deduction_dollars: 0.0,
            total_characters: 0,
          };
        }

        const includedSourcesValidation = this.validateSources(
          options.includedSources
        );
        if (!includedSourcesValidation.valid) {
          return {
            success: false,
            error: `Invalid includedSources format. Invalid sources: ${includedSourcesValidation.invalidSources.join(
              ", "
            )}. Sources must be valid URLs, domains (with optional paths), or dataset identifiers in 'provider/dataset' format.`,
            tx_id: null,
            query,
            results: [],
            results_by_source: { web: 0, proprietary: 0 },
              total_deduction_dollars: 0.0,
            total_characters: 0,
          };
        }
      }

      // Validate excludeSources format
      if (options.excludeSources !== undefined) {
        if (!Array.isArray(options.excludeSources)) {
          return {
            success: false,
            error: "excludeSources must be an array",
            tx_id: null,
            query,
            results: [],
            results_by_source: { web: 0, proprietary: 0 },
              total_deduction_dollars: 0.0,
            total_characters: 0,
          };
        }

        const excludeSourcesValidation = this.validateSources(
          options.excludeSources
        );
        if (!excludeSourcesValidation.valid) {
          return {
            success: false,
            error: `Invalid excludeSources format. Invalid sources: ${excludeSourcesValidation.invalidSources.join(
              ", "
            )}. Sources must be valid URLs, domains (with optional paths), or dataset identifiers in 'provider/dataset' format.`,
            tx_id: null,
            query,
            results: [],
            results_by_source: { web: 0, proprietary: 0 },
              total_deduction_dollars: 0.0,
            total_characters: 0,
          };
        }
      }

      // Build payload with snake_case for API
      const payload: Record<string, any> = {
        query,
        search_type: finalSearchType,
        max_num_results: maxNumResults,
        is_tool_call: options.isToolCall ?? defaultIsToolCall,
        relevance_threshold:
          options.relevanceThreshold ?? defaultRelevanceThreshold,
      };

      // Add maxPrice only if explicitly provided
      if (options.maxPrice !== undefined) {
        payload.max_price = options.maxPrice;
      }

      // Add optional parameters only if provided
      if (options.includedSources !== undefined) {
        payload.included_sources = options.includedSources;
      }

      if (options.excludeSources !== undefined) {
        payload.excluded_sources = options.excludeSources;
      }

      if (options.sourceBiases !== undefined) {
        payload.source_biases = options.sourceBiases;
      }

      if (options.category !== undefined) {
        payload.category = options.category;
      }

      if (options.scopePolicy !== undefined) {
        payload.scope_policy = options.scopePolicy;
      }

      if (options.hlsCoverage !== undefined) {
        payload.hls_coverage = options.hlsCoverage;
      }

      if (options.startDate !== undefined) {
        payload.start_date = options.startDate;
      }

      if (options.endDate !== undefined) {
        payload.end_date = options.endDate;
      }

      if (options.historicalCache !== undefined) {
        payload.historical_cache = options.historicalCache;
      }

      if (options.historicalCacheStrict !== undefined) {
        payload.historical_cache_strict = options.historicalCacheStrict;
      }

      if (options.includeAbstracts !== undefined) {
        payload.include_abstracts = options.includeAbstracts;
      }

      if (options.includeImageLinks === false) {
        payload.include_image_links = false;
      }

      if (options.countryCode !== undefined) {
        payload.country_code = options.countryCode;
      }

      if (options.responseLength !== undefined) {
        payload.response_length = options.responseLength;
      }

      if (options.fastMode !== undefined) {
        payload.fast_mode = options.fastMode;
      }

      if (options.urlOnly !== undefined) {
        payload.url_only = options.urlOnly;
      }

      if (options.instructions !== undefined) {
        payload.instructions = options.instructions;
      }

      const response = await this.withRateLimitRetry(() =>
        this.client.post(`${this.baseUrl}/search`, payload, {
          headers: this.headers,
        })
      );

      if (!response.status || response.status < 200 || response.status >= 300) {
        return {
          success: false,
          error: response.data?.error,
          tx_id: null,
          query,
          results: [],
          results_by_source: { web: 0, proprietary: 0 },
          total_deduction_dollars: 0.0,
          total_characters: 0,
        };
      }

      return withWarnings(response.data);
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
        rateLimit: rateLimitDetailFromCatch(e),
        tx_id: null,
        query,
        results: [],
        results_by_source: { web: 0, proprietary: 0 },
        total_deduction_dollars: 0.0,
        total_characters: 0,
      };
    }
  }

  /**
   * Extract content from URLs with optional AI processing
   * @param urls - Array of URLs to process (max 10 sync, max 50 with async: true)
   * @param options - Content extraction configuration options
   * @param options.summary - AI summary configuration: false (raw), true (auto), string (custom), or JSON schema
   * @param options.extractEffort - Extraction thoroughness: "normal", "high", or "auto"
   * @param options.responseLength - Content length per URL
   * @param options.maxPriceDollars - Maximum cost limit in USD
   * @param options.screenshot - Request page screenshots (default: false)
   * @param options.async - Force async processing (required for >10 URLs)
   * @param options.webhookUrl - HTTPS URL for completion notification (async only)
   * @param options.startDate - Start date filter (YYYY-MM-DD format), inclusive
   * @param options.endDate - End date filter (YYYY-MM-DD format), inclusive
   * @param options.historicalCache - When true and a date range is set, return the newest cached snapshot inside the range instead of the latest crawl. No-op without a date range (default: false)
   * @param options.includeImageLinks - When false, image markdown in result content `![alt](url)` becomes `[Image: alt]` (URL removed, alt text kept) and images with no alt text are removed (default: true)
   * @param options.maxAge - Oldest cached copy of a page, in seconds, that you accept. 0 forces a live crawl. Integer from 0 to 2592000 (30 days). Omit for the default cache policy. Cannot be combined with historicalCache
   * @returns Promise resolving to sync results or async job (when async: true or >10 URLs)
   */
  async contents(
    urls: string[],
    options: ContentsOptions = {}
  ): Promise<ContentsResponse | ContentsAsyncJobResponse> {
    try {
      // Validate URLs array
      if (!urls || !Array.isArray(urls)) {
        return {
          success: false,
          error: "urls must be an array",
          urls_requested: 0,
          urls_processed: 0,
          urls_failed: 0,
          results: [],
          total_cost_dollars: 0,
          total_characters: 0,
        };
      }

      if (urls.length === 0) {
        return {
          success: false,
          error: "urls array cannot be empty",
          urls_requested: 0,
          urls_processed: 0,
          urls_failed: 0,
          results: [],
          total_cost_dollars: 0,
          total_characters: 0,
        };
      }

      const isAsync = options.async === true || urls.length > 10;

      if (urls.length > 10 && !options.async) {
        return {
          success: false,
          error:
            "Requests with more than 10 URLs require async processing. Add async: true to the request.",
          urls_requested: urls.length,
          urls_processed: 0,
          urls_failed: urls.length,
          results: [],
          total_cost_dollars: 0,
          total_characters: 0,
        };
      }

      if (urls.length > 50) {
        return {
          success: false,
          error: "Maximum 50 URLs allowed per request",
          urls_requested: urls.length,
          urls_processed: 0,
          urls_failed: urls.length,
          results: [],
          total_cost_dollars: 0,
          total_characters: 0,
        };
      }

      // Validate extractEffort if provided
      if (
        options.extractEffort &&
        !["normal", "high", "auto"].includes(options.extractEffort)
      ) {
        return {
          success: false,
          error: "extractEffort must be 'normal', 'high', or 'auto'",
          urls_requested: urls.length,
          urls_processed: 0,
          urls_failed: urls.length,
          results: [],
          total_cost_dollars: 0,
          total_characters: 0,
        };
      }

      // Validate responseLength if provided
      if (options.responseLength !== undefined) {
        const validLengths = ["short", "medium", "large", "max"];
        if (
          typeof options.responseLength === "string" &&
          !validLengths.includes(options.responseLength)
        ) {
          return {
            success: false,
            error:
              "responseLength must be 'short', 'medium', 'large', 'max', or a number",
            urls_requested: urls.length,
            urls_processed: 0,
            urls_failed: urls.length,
            results: [],
            total_cost_dollars: 0,
            total_characters: 0,
          };
        }
        if (
          typeof options.responseLength === "number" &&
          options.responseLength <= 0
        ) {
          return {
            success: false,
            error: "responseLength number must be positive",
            urls_requested: urls.length,
            urls_processed: 0,
            urls_failed: urls.length,
            results: [],
            total_cost_dollars: 0,
            total_characters: 0,
          };
        }
      }

      // Build payload with snake_case for API
      const payload: Record<string, any> = {
        urls,
      };

      // Add optional parameters only if provided
      if (options.summary !== undefined) {
        payload.summary = options.summary;
      }

      if (options.extractEffort !== undefined) {
        payload.extract_effort = options.extractEffort;
      }

      if (options.responseLength !== undefined) {
        payload.response_length = options.responseLength;
      }

      if (options.maxPriceDollars !== undefined) {
        payload.max_price_dollars = options.maxPriceDollars;
      }

      if (options.screenshot !== undefined) {
        payload.screenshot = options.screenshot;
      }

      if (isAsync) {
        payload.async = true;
      }
      if (options.webhookUrl !== undefined) {
        payload.webhook_url = options.webhookUrl;
      }

      if (options.startDate !== undefined) {
        payload.start_date = options.startDate;
      }

      if (options.endDate !== undefined) {
        payload.end_date = options.endDate;
      }

      if (options.historicalCache !== undefined) {
        payload.historical_cache = options.historicalCache;
      }

      if (options.historicalCacheStrict !== undefined) {
        payload.historical_cache_strict = options.historicalCacheStrict;
      }

      if (options.includeImageLinks === false) {
        payload.include_image_links = false;
      }

      if (options.maxAge !== undefined) {
        payload.max_age = options.maxAge;
      }

      const response = await this.withRateLimitRetry(() =>
        this.client.post(`${this.baseUrl}/contents`, payload, {
          headers: this.headers,
        })
      );

      if (!response.status || response.status < 200 || response.status >= 300) {
        return {
          success: false,
          error: response.data?.error || "Request failed",
          urls_requested: urls.length,
          urls_processed: 0,
          urls_failed: urls.length,
          results: [],
          total_cost_dollars: 0,
          total_characters: 0,
        };
      }

      // 202 Accepted - async job created
      if (response.status === 202) {
        return normalizeContentsAsyncJobResponse(response.data);
      }

      return response.data as ContentsResponse;
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
        rateLimit: rateLimitDetailFromCatch(e),
        urls_requested: urls.length,
        urls_processed: 0,
        urls_failed: urls.length,
        results: [],
        total_cost_dollars: 0,
        total_characters: 0,
      };
    }
  }

  /**
   * Get async Contents job status and results
   * @param jobId - Job ID from contents() async response
   * @returns Promise resolving to job status
   */
  async getContentsJob(jobId: string): Promise<ContentsJobResponse> {
    try {
      const response = await this.client.get(
        `${this.baseUrl}/contents/jobs/${jobId}`,
        { headers: this.headers }
      );
      return normalizeContentsJobResponse(response.data);
    } catch (e: any) {
      const errData = e.response?.data;
      const status = e.response?.status;
      return {
        success: false,
        jobId,
        status: "failed",
        urlsTotal: 0,
        urlsProcessed: 0,
        urlsFailed: 0,
        createdAt: 0,
        updatedAt: 0,
        error:
          bodyErrorText(errData) ||
          (status === 403
            ? "Forbidden - you do not have access to this job"
            : status === 404
              ? `Job ${jobId} not found`
              : e.message),
      };
    }
  }

  /**
   * Wait for async Contents job completion (polls until terminal state)
   * @param jobId - Job ID from contents() async response
   * @param options - Wait configuration (pollInterval, maxWaitTime, onProgress)
   * @returns Promise resolving to final job status with results
   */
  async waitForJob(
    jobId: string,
    options: ContentsJobWaitOptions = {}
  ): Promise<ContentsJobResponse> {
    const pollInterval = options.pollInterval ?? 5000;
    const maxWaitTime = options.maxWaitTime ?? 7200000;
    const startTime = Date.now();

    while (true) {
      const status = await this.getContentsJob(jobId);

      if (!status.success && status.error) {
        throw new Error(status.error);
      }

      if (options.onProgress) {
        options.onProgress(status);
      }

      if (
        status.status === "completed" ||
        status.status === "partial" ||
        status.status === "failed"
      ) {
        return status;
      }

      if (Date.now() - startTime > maxWaitTime) {
        throw new Error("Maximum wait time exceeded");
      }

      await new Promise((resolve) => setTimeout(resolve, pollInterval));
    }
  }

  /**
   * DeepResearch: Create a new research task
   * @param options.mode - "instant", "fast", "standard" (default), "heavy" or "max" ("lite" is deprecated and sent as "standard"). "instant" returns a short cited answer, typically in under 30 seconds; HITL checkpoints do not run in instant mode
   * @param options.search - Search configuration options
   * @param options.search.searchType - Type of search: "all", "web", or "proprietary" (default: "all")
   * @param options.search.includedSources - Array of source types to include (e.g., ["academic", "finance", "web"])
   * @param options.search.excludedSources - Array of source types to exclude (e.g., ["web", "patent"])
   * @param options.search.startDate - Start date filter in ISO format (YYYY-MM-DD)
   * @param options.search.endDate - End date filter in ISO format (YYYY-MM-DD)
   * @param options.search.historicalCache - When true and a date range is set, searches return the newest cached snapshot inside the range instead of the latest crawl. Locked for the whole research run - the agent cannot toggle it mid-research
   * @param options.search.category - Category filter for search results
   */
  private async _deepresearchCreate(
    options: DeepResearchCreateOptions
  ): Promise<DeepResearchCreateResponse> {
    try {
      const ultrasearchError = validateUltrasearch(options.tools);
      if (ultrasearchError) {
        return { success: false, error: ultrasearchError };
      }

      // Enforce the server's combined-length cap on research_strategy (or its
      // legacy alias strategy) plus report_format before doing any work, so the
      // client-side error matches the server's 400 body exactly and no request
      // is made when the payload is guaranteed to be rejected.
      const effectiveStrategy = options.researchStrategy ?? options.strategy;
      const combined =
        (effectiveStrategy?.length ?? 0) + (options.reportFormat?.length ?? 0);
      if (combined > MAX_STRATEGY_REPORT_FORMAT_COMBINED_LENGTH) {
        return {
          success: false,
          error: `research_strategy and report_format combined length (${combined}) exceeds 15,000 character limit`,
        };
      }

      // Use query field (input is supported for backward compatibility)
      const queryValue = options.query ?? options.input;

      // Workflow runs: the template supplies the freeform fields
      if (options.workflowId) {
        if (
          queryValue ||
          options.strategy ||
          options.researchStrategy ||
          options.reportFormat
        ) {
          return {
            success: false,
            error:
              "workflowId is mutually exclusive with query/input/researchStrategy/reportFormat - the workflow template supplies those fields",
          };
        }
        const filesError = validateFileContexts(options.files);
        if (filesError) {
          return { success: false, error: filesError };
        }

        const payload: Record<string, any> = {
          workflow_id: options.workflowId,
        };
        if (options.workflowParams !== undefined) {
          payload.workflow_params = options.workflowParams;
        }
        if (options.workflowVersion !== undefined) {
          payload.workflow_version = options.workflowVersion;
        }
        // Only send mode/output_formats when explicitly set so the
        // workflow's recommended defaults apply otherwise
        const explicitMode = apiMode(options.mode ?? options.model);
        if (explicitMode) payload.mode = explicitMode;
        if (options.outputFormats) payload.output_formats = options.outputFormats;

        // Per-run options are as valid on a workflow run as on a freeform one -
        // the template only supplies the freeform fields.
        Object.assign(payload, buildSharedFields(options));

        const response = await this.withRateLimitRetry(() =>
          this.client.post(
            `${this.baseUrl}/deepresearch/tasks`,
            payload,
            { headers: this.headers, timeout: this.timeout }
          )
        );
        return withMode(withWarnings({ success: true, ...response.data }));
      }

      // Validation
      if (!queryValue?.trim()) {
        return {
          success: false,
          error: "query is required and cannot be empty",
        };
      }

      if (queryValue.length > 25000) {
        return {
          success: false,
          error: `query exceeds 25,000 character limit (${queryValue.length} characters)`,
        };
      }

      const filesError = validateFileContexts(options.files);
      if (filesError) {
        return { success: false, error: filesError };
      }

      // Build payload with snake_case
      // Prefer mode over model (backward compatible)
      const mode = apiMode(options.mode ?? options.model);
      const payload: Record<string, any> = {
        query: queryValue,
        mode: mode || "standard", // Matches the API default
        output_formats: options.outputFormats || ["markdown"],
      };

      // Freeform-only fields - a workflow template supplies these instead
      if (options.strategy) payload.strategy = options.strategy;
      if (options.researchStrategy)
        payload.research_strategy = options.researchStrategy;
      if (options.reportFormat)
        payload.report_format = options.reportFormat;

      Object.assign(payload, buildSharedFields(options));

      const response = await this.withRateLimitRetry(() =>
        this.client.post(
          `${this.baseUrl}/deepresearch/tasks`,
          payload,
          { headers: this.headers, timeout: this.timeout }
        )
      );

      return withMode(withWarnings({ success: true, ...response.data }));
    } catch (e: any) {
      return {
        success: false,
        error: apiErrorMessage(e),
        rateLimit: rateLimitDetailFromCatch(e),
      };
    }
  }

  /**
   * DeepResearch: Get task status
   *
   * Polling is conditional: when the server sends an ETag, the next call for
   * the same task sends it back as If-None-Match, and a 304 Not Modified
   * returns the previous response without downloading it again. Servers that
   * send no ETag are polled with plain requests.
   */
  private async _deepresearchStatus(
    taskId: string,
    options: DeepResearchStatusOptions = {}
  ): Promise<DeepResearchStatusResponse> {
    return (await this._deepresearchPollStatus(taskId, 5, options.version)).status;
  }

  private async _deepresearchPollStatus(
    taskId: string,
    maxAttempts: number = 5,
    version?: number
  ): Promise<PollResult> {
    // The status endpoint is idempotent and built to be polled, so transient
    // failures are retried with exponential backoff + jitter instead of being
    // reported as task failures. Treated as transient (and retried): network
    // errors and timeouts, HTTP 429/5xx (e.g. an ALB 502 gateway page), and
    // non-JSON or empty response bodies. Only a definitive error response (a
    // 4xx other than 429 carrying a JSON error) is returned as a failure.
    const query = version !== undefined ? `?version=${encodeURIComponent(version)}` : "";
    const url = `${this.baseUrl}/deepresearch/tasks/${taskId}/status${query}`;
    // A version snapshot is cached apart from the head, so neither reuses the other's ETag.
    const cacheKey = `${taskId}${query}`;
    let lastError = "status endpoint unreachable";

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let retryAfterMs: number | undefined;
      const cached = this.pollCache.get(cacheKey);
      try {
        const response = await this.client.get(url, {
          headers: cached?.etag
            ? { ...this.headers, "If-None-Match": cached.etag }
            : this.headers,
          timeout: this.timeout,
          // Classify status codes ourselves rather than letting axios throw.
          validateStatus: () => true,
        });
        retryAfterMs = parseRetryAfterMs(response.headers?.["retry-after"]);

        if (response.status === 304) {
          if (cached) {
            // Not modified: the body is empty by definition, so reuse the
            // last response rather than parse it.
            this.pollCache.delete(cacheKey);
            this.pollCache.set(cacheKey, cached);
            return { status: { ...cached.status }, changed: false, retryAfterMs };
          }
          // A 304 we did not ask for has nothing to reuse.
          lastError = "HTTP 304 without a cached response";
        } else if (TRANSIENT_STATUS_CODES.has(response.status)) {
          // Gateway/rate-limit/server blip - the task is unaffected.
          lastError = `HTTP ${response.status}`;
        } else {
          const contentType = String(
            response.headers?.["content-type"] || ""
          );
          const body = response.data;
          // An HTML 502 page or an empty body is a gateway artifact, not the
          // task's real status. Guard before trusting it so we never conflate
          // a bad body with a failed task.
          const isJsonObject =
            contentType.toLowerCase().includes("application/json") &&
            typeof body === "object" &&
            body !== null &&
            !Array.isArray(body);

          if (!isJsonObject) {
            lastError = `non-JSON/empty status response (HTTP ${response.status}, content-type: ${contentType || "none"})`;
          } else if (response.status >= 400) {
            // Definitive error response (e.g. 4xx) - terminal, not transient.
            return {
              status: {
                success: false,
                error: bodyErrorText(body) || `HTTP Error: ${response.status}`,
              },
              changed: true,
              retryAfterMs,
            };
          } else {
            const { success: _ignored, ...rest } = body as any;
            if (rest.active_edit) rest.active_edit = editRecord(rest.active_edit);
            const status: DeepResearchStatusResponse = withMode(
              withWarnings({ success: true, ...rest })
            );
            const etag = response.headers?.["etag"];
            this.rememberPoll(cacheKey, {
              etag: typeof etag === "string" ? etag : undefined,
              status: { ...status },
            });
            return { status, changed: true, retryAfterMs };
          }
        }
      } catch (e: any) {
        // Network errors / timeouts - no HTTP response was received.
        lastError = e?.message || String(e);
      }

      if (attempt < maxAttempts - 1) {
        // Exponential backoff capped at 30s, with jitter to avoid synchronised
        // retries hammering a recovering gateway. A server-sent Retry-After
        // is honoured when it asks for longer.
        let delayMs = Math.min(2 ** attempt, 30) * 1000 + Math.random() * 1000;
        if (retryAfterMs !== undefined) {
          delayMs = Math.max(delayMs, Math.min(retryAfterMs, MAX_POLL_INTERVAL_MS));
        }
        await this.sleep(delayMs);
      }
    }

    return {
      status: {
        success: false,
        unreachable: true,
        error: `Status endpoint unreachable after ${maxAttempts} attempts: ${lastError}`,
      },
      changed: true,
    };
  }

  /** Keep a task's latest status and ETag, evicting the stalest task. */
  private rememberPoll(
    taskId: string,
    entry: { etag?: string; status: DeepResearchStatusResponse }
  ): void {
    this.pollCache.delete(taskId);
    this.pollCache.set(taskId, entry);
    while (this.pollCache.size > POLL_CACHE_SIZE) {
      const oldest = this.pollCache.keys().next().value;
      if (oldest === undefined) break;
      this.pollCache.delete(oldest);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Retry an axios-based call when it is rejected by a 429. A 429 means the
   * request was never accepted (and never billed), so retrying it is always
   * safe - unlike retrying after a timeout, where it's unknown whether the
   * request landed server-side.
   *
   * Honors the body's retry_after, falling back to the Retry-After header,
   * each wait capped at 60s. Once maxRateLimitRetries is exhausted (0 means
   * immediately), throws RateLimitError with the last 429's detail; the
   * caller's existing try/catch turns that into its usual
   * `{ success: false, error, rateLimit }` return rather than throwing out.
   */
  private async withRateLimitRetry<T>(fn: () => Promise<T>): Promise<T> {
    let attempt = 0;
    while (true) {
      try {
        return await fn();
      } catch (e: any) {
        const detail = rateLimitDetailFrom(e);
        if (!detail) throw e;
        if (attempt >= this.maxRateLimitRetries) {
          throw new RateLimitError(rateLimitErrorText(e?.response?.data, errorText(e)), detail);
        }
        attempt++;
        await this.sleep(Math.min(detail.retryAfter * 1000, MAX_RATE_LIMIT_RETRY_DELAY_MS));
      }
    }
  }

  /**
   * Same 429 retry semantics as withRateLimitRetry, for answer()'s raw
   * fetch() calls (axios isn't used there, and fetch doesn't throw on an
   * HTTP error status). Returns the first non-429 response, or throws
   * RateLimitError once maxRateLimitRetries is exhausted.
   */
  private async fetchWithRateLimitRetry(
    url: string,
    init: RequestInit
  ): Promise<Response> {
    let attempt = 0;
    while (true) {
      const response = await fetch(url, init);
      if (response.status !== 429) return response;

      const data = await response
        .clone()
        .json()
        .catch(() => ({}));
      const detail = rateLimitDetailFromFetchResponse(response, data);
      if (!detail) return response;
      if (attempt >= this.maxRateLimitRetries) {
        throw new RateLimitError(
          rateLimitErrorText(data, `HTTP Error: ${response.status}`),
          detail
        );
      }
      attempt++;
      await this.sleep(Math.min(detail.retryAfter * 1000, MAX_RATE_LIMIT_RETRY_DELAY_MS));
    }
  }

  /**
   * DeepResearch: Wait for task completion with polling
   *
   * Each HITL checkpoint is passed to onInteraction once. After answering
   * one, the next poll waits the usual interval.
   */
  private async _deepresearchWait(
    taskId: string,
    options: WaitOptions = {}
  ): Promise<DeepResearchStatusResponse> {
    const userInterval = options.pollInterval || undefined;
    const maxWaitTime = options.maxWaitTime || DEFAULT_MAX_WAIT_TIME_MS;
    const startTime = Date.now();
    // Checkpoints already passed to onInteraction. The status can still show
    // a checkpoint for a moment after it was answered, so each is offered once.
    const handledInteractions = new Set<string>();

    while (true) {
      const { status, changed, retryAfterMs } =
        await this._deepresearchPollStatus(taskId);

      if (!status.success) {
        // A transiently unreachable status endpoint is not a task failure -
        // keep polling within maxWaitTime, since the task may well be running
        // (or already completed) server-side.
        if (status.unreachable) {
          if (Date.now() - startTime > maxWaitTime) {
            throw new Error(
              `Status endpoint unreachable for ${maxWaitTime}ms: ${status.error}`
            );
          }
          await this.sleep(nextPollIntervalMs(userInterval, undefined));
          continue;
        }
        throw new Error(status.error);
      }

      // Notify progress callback
      if (options.onProgress && changed) {
        options.onProgress(status);
      }

      // HITL checkpoint handling
      const interaction = status.interaction;
      if (
        (status.status === "awaiting_input" || status.status === "paused") &&
        interaction &&
        options.onInteraction &&
        !handledInteractions.has(interaction.interaction_id)
      ) {
        handledInteractions.add(interaction.interaction_id);
        const response = await options.onInteraction(interaction);
        if (response) {
          const sent = await this._deepresearchRespond(
            taskId,
            interaction.interaction_id,
            response
          );
          // Offer the checkpoint again on a later poll if the answer did not land.
          if (!sent.success) handledInteractions.delete(interaction.interaction_id);
        }
      }

      // Terminal states
      if (
        status.status === "completed" ||
        status.status === "failed" ||
        status.status === "cancelled"
      ) {
        return status;
      }

      // Check timeout
      if (Date.now() - startTime > maxWaitTime) {
        throw new Error("Maximum wait time exceeded");
      }

      // Wait before next poll
      await this.sleep(nextPollIntervalMs(userInterval, retryAfterMs));
    }
  }

  /**
   * DeepResearch: Stream real-time updates
   *
   * Progress callbacks are not repeated for a poll the server answers 304 Not
   * Modified. The poll interval follows the server's Retry-After hint (clamped to 1-30 seconds),
   * else 5 seconds.
   * @param options.maxWaitTime - Give up with "Maximum wait time exceeded" via
   *   onError after this many milliseconds (default: 7200000, as for wait())
   */
  private async _deepresearchStream(
    taskId: string,
    callback: StreamCallback,
    options: StreamOptions = {}
  ): Promise<void> {
    const maxWaitTime = options.maxWaitTime || DEFAULT_MAX_WAIT_TIME_MS;
    const startTime = Date.now();
    let isComplete = false;
    let lastMessageCount = 0;

    while (!isComplete) {
      try {
        const { status, changed, retryAfterMs } =
          await this._deepresearchPollStatus(taskId);

        if (!status.success) {
          if (callback.onError) {
            callback.onError(new Error(status.error));
          }
          return;
        }

        // Progress updates
        if (changed && status.progress && callback.onProgress) {
          callback.onProgress(
            status.progress.current_step,
            status.progress.total_steps
          );
        }

        // New messages
        if (status.messages && callback.onMessage) {
          const newMessages = status.messages.slice(lastMessageCount);
          newMessages.forEach((msg) => callback.onMessage!(msg));
          lastMessageCount = status.messages.length;
        }

        // Terminal states
        if (status.status === "completed") {
          if (callback.onComplete) {
            callback.onComplete(status);
          }
          isComplete = true;
        } else if (
          status.status === "failed" ||
          status.status === "cancelled"
        ) {
          if (callback.onError) {
            callback.onError(
              new Error(status.error || `Task ${status.status}`)
            );
          }
          isComplete = true;
        }

        if (!isComplete) {
          if (Date.now() - startTime > maxWaitTime) {
            callback.onError?.(new Error("Maximum wait time exceeded"));
            return;
          }
          await this.sleep(nextPollIntervalMs(undefined, retryAfterMs));
        }
      } catch (error: any) {
        if (callback.onError) {
          callback.onError(error);
        }
        throw error;
      }
    }
  }

  /**
   * DeepResearch: List all tasks
   */
  private async _deepresearchList(
    options?: ListOptions
  ): Promise<DeepResearchListResponse> {
    try {
      const limit = options?.limit || 10;
      const response = await this.client.get(
        `${this.baseUrl}/deepresearch/list?limit=${limit}`,
        { headers: this.headers, timeout: this.timeout }
      );

      return { success: true, data: response.data };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /**
   * DeepResearch: Add follow-up instruction
   */
  private async _deepresearchUpdate(
    taskId: string,
    instruction: string
  ): Promise<DeepResearchUpdateResponse> {
    try {
      if (!instruction?.trim()) {
        return {
          success: false,
          error: "instruction is required and cannot be empty",
        };
      }

      const response = await this.client.post(
        `${this.baseUrl}/deepresearch/tasks/${taskId}/update`,
        { instruction },
        { headers: this.headers, timeout: this.timeout }
      );

      return { success: true, ...response.data };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /**
   * DeepResearch: Respond to a HITL checkpoint
   * @param taskId - The task ID to respond to
   * @param interactionId - The interaction_id from the task's interaction field
   * @param response - Response data matching the checkpoint type
   */
  private async _deepresearchRespond(
    taskId: string,
    interactionId: string,
    response: Record<string, any>
  ): Promise<DeepResearchRespondResponse> {
    try {
      const resp = await this.client.post(
        `${this.baseUrl}/deepresearch/tasks/${taskId}/respond`,
        {
          interaction_id: interactionId,
          response,
        },
        { headers: this.headers, timeout: this.timeout }
      );

      return { success: true, ...resp.data };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /**
   * DeepResearch: Respond to a planning_questions checkpoint
   */
  private async _deepresearchRespondPlanningQuestions(
    taskId: string,
    interactionId: string,
    answers: { question: string; answer: string }[]
  ): Promise<DeepResearchRespondResponse> {
    return this._deepresearchRespond(taskId, interactionId, {
      answers,
    });
  }

  /**
   * DeepResearch: Approve or request modifications to a plan_review checkpoint
   */
  private async _deepresearchApprovePlan(
    taskId: string,
    interactionId: string,
    modifications?: string
  ): Promise<DeepResearchRespondResponse> {
    const response: Record<string, any> = { approved: true };
    if (modifications) {
      response.approved = false;
      response.modifications = modifications;
    }
    return this._deepresearchRespond(taskId, interactionId, response);
  }

  /**
   * DeepResearch: Respond to a source_review checkpoint
   */
  private async _deepresearchRespondSourceReview(
    taskId: string,
    interactionId: string,
    options: {
      includedDomains?: string[];
      excludedDomains?: string[];
    } = {}
  ): Promise<DeepResearchRespondResponse> {
    return this._deepresearchRespond(taskId, interactionId, {
      included_domains: options.includedDomains || [],
      excluded_domains: options.excludedDomains || [],
    });
  }

  /**
   * DeepResearch: Approve or request modifications to an outline_review checkpoint
   */
  private async _deepresearchApproveOutline(
    taskId: string,
    interactionId: string,
    modifications?: string
  ): Promise<DeepResearchRespondResponse> {
    const response: Record<string, any> = { approved: true };
    if (modifications) {
      response.approved = false;
      response.modifications = modifications;
    }
    return this._deepresearchRespond(taskId, interactionId, response);
  }

  /**
   * DeepResearch: Edit a finished report or deliverable
   *
   * Make small, targeted edits to a finished DeepResearch report or deliverable
   * with a plain-language instruction. Untouched text stays exactly as it was,
   * citations stay consistent, and every edit creates a new version you can
   * restore.
   *
   * Returns the full edit record when it finishes within `waitSeconds`, else a
   * record with status "running" to pass to waitForEdit(). A declined edit is
   * a success response with status "declined" and a `decline` reason.
   */
  private async _deepresearchEdit(
    taskId: string,
    options: DeepResearchEditOptions
  ): Promise<DeepResearchEditResponse> {
    if (!options?.instruction?.trim()) {
      return {
        success: false,
        error: "instruction is required and cannot be empty",
      };
    }
    // The endpoint rejects unknown fields, so send only what the caller set.
    const body: Record<string, any> = { instruction: options.instruction };
    if (options.target) {
      body.target =
        options.target.kind === "deliverable"
          ? { kind: "deliverable", deliverable_id: options.target.deliverableId }
          : { kind: options.target.kind };
    }
    if (options.focus) {
      const focus: Record<string, any> = {};
      const keys: [keyof typeof options.focus, string][] = [
        ["startChar", "start_char"],
        ["endChar", "end_char"],
        ["text", "text"],
        ["prefix", "prefix"],
        ["suffix", "suffix"],
        ["section", "section"],
        ["scope", "scope"],
      ];
      for (const [from, to] of keys) {
        if (options.focus[from] !== undefined) focus[to] = options.focus[from];
      }
      body.focus = focus;
    }
    if (options.baseVersion !== undefined) body.base_version = options.baseVersion;
    if (options.citations !== undefined) body.citations = options.citations;
    if (options.waitSeconds !== undefined) body.wait_seconds = options.waitSeconds;

    const headers = options.idempotencyKey
      ? { ...this.headers, "Idempotency-Key": options.idempotencyKey }
      : this.headers;
    try {
      const response = await this.client.post(
        `${this.baseUrl}/deepresearch/tasks/${taskId}/edit`,
        body,
        // A server-side wait adds up to 20 seconds to the request.
        { headers, timeout: this.timeout && this.timeout + 20000 }
      );
      return { success: true, ...editRecord(response.data) };
    } catch (e: any) {
      return editErrorResponse(e);
    }
  }

  /**
   * DeepResearch: Get one edit of a task
   */
  private async _deepresearchGetEdit(
    taskId: string,
    editId: string
  ): Promise<DeepResearchEditResponse> {
    try {
      const response = await this.client.get(
        `${this.baseUrl}/deepresearch/tasks/${taskId}/edits/${editId}`,
        { headers: this.headers, timeout: this.timeout }
      );
      return { success: true, ...editRecord(response.data) };
    } catch (e: any) {
      return editErrorResponse(e);
    }
  }

  /**
   * DeepResearch: List the edits of a task
   */
  private async _deepresearchListEdits(
    taskId: string
  ): Promise<DeepResearchEditListResponse> {
    try {
      const response = await this.client.get(
        `${this.baseUrl}/deepresearch/tasks/${taskId}/edits`,
        { headers: this.headers, timeout: this.timeout }
      );
      const data = response.data ?? {};
      return {
        success: true,
        deepresearch_id: data.deepresearch_id,
        edits: Array.isArray(data.edits) ? data.edits.map(editRecord) : [],
      };
    } catch (e: any) {
      return editErrorResponse(e);
    }
  }

  /**
   * DeepResearch: Wait for an edit to finish
   *
   * Polls until the edit is applied, declined or failed, and returns that
   * record. Throws when the edit cannot be read (for example 404), or with
   * "Maximum wait time exceeded" after maxWaitTime. Network errors, 429 and
   * 5xx are retried until then.
   */
  private async _deepresearchWaitForEdit(
    taskId: string,
    editId: string,
    options: WaitForEditOptions = {}
  ): Promise<DeepResearchEditResponse & { success: true }> {
    const userInterval = options.pollInterval || undefined;
    const maxWaitTime = options.maxWaitTime || DEFAULT_EDIT_MAX_WAIT_TIME_MS;
    const startTime = Date.now();

    while (true) {
      const edit = await this._deepresearchGetEdit(taskId, editId);
      let retryAfterMs: number | undefined;
      if (edit.success) {
        if (edit.status !== "running") return edit;
        if (typeof edit.retry_after_seconds === "number") {
          retryAfterMs = edit.retry_after_seconds * 1000;
        }
      } else if (!isTransientEditError(edit)) {
        throw new Error(edit.error);
      }

      if (Date.now() - startTime > maxWaitTime) {
        throw new Error("Maximum wait time exceeded");
      }
      await this.sleep(nextPollIntervalMs(userInterval, retryAfterMs));
    }
  }

  /**
   * DeepResearch: List the versions of a task's report
   */
  private async _deepresearchListVersions(
    taskId: string
  ): Promise<DeepResearchVersionListResponse> {
    try {
      const response = await this.client.get(
        `${this.baseUrl}/deepresearch/tasks/${taskId}/versions`,
        { headers: this.headers, timeout: this.timeout }
      );
      const data = response.data ?? {};
      return {
        success: true,
        deepresearch_id: data.deepresearch_id,
        head: data.head,
        versions: Array.isArray(data.versions) ? data.versions.map(versionEntry) : [],
      };
    } catch (e: any) {
      return editErrorResponse(e);
    }
  }

  /**
   * DeepResearch: Restore an earlier version
   *
   * Creates a new head version equal to `version`. History is kept.
   */
  private async _deepresearchRestoreVersion(
    taskId: string,
    version: number
  ): Promise<DeepResearchRestoreVersionResponse> {
    try {
      const response = await this.client.post(
        `${this.baseUrl}/deepresearch/tasks/${taskId}/versions/${encodeURIComponent(version)}/restore`,
        {},
        { headers: this.headers, timeout: this.timeout }
      );
      return { success: true, ...response.data };
    } catch (e: any) {
      return editErrorResponse(e);
    }
  }

  /**
   * DeepResearch: Cancel task
   */
  private async _deepresearchCancel(
    taskId: string
  ): Promise<DeepResearchCancelResponse> {
    try {
      const response = await this.client.post(
        `${this.baseUrl}/deepresearch/tasks/${taskId}/cancel`,
        {},
        { headers: this.headers, timeout: this.timeout }
      );

      return { success: true, ...response.data };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /**
   * DeepResearch: Delete task
   */
  private async _deepresearchDelete(
    taskId: string
  ): Promise<DeepResearchDeleteResponse> {
    try {
      const response = await this.client.delete(
        `${this.baseUrl}/deepresearch/tasks/${taskId}/delete`,
        { headers: this.headers, timeout: this.timeout }
      );

      return { success: true, ...response.data };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /**
   * DeepResearch: Toggle public flag
   */
  private async _deepresearchTogglePublic(
    taskId: string,
    isPublic: boolean
  ): Promise<DeepResearchTogglePublicResponse> {
    try {
      const response = await this.client.post(
        `${this.baseUrl}/deepresearch/tasks/${taskId}/public`,
        { public: isPublic },
        { headers: this.headers, timeout: this.timeout }
      );

      return { success: true, ...response.data };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /**
   * DeepResearch: Get task assets (images, deliverables, PDFs)
   */
  private async _deepresearchGetAssets(
    taskId: string,
    assetId: string,
    options: DeepResearchGetAssetsOptions = {}
  ): Promise<DeepResearchGetAssetsResponse> {
    try {
      // Build query params
      const params = new URLSearchParams();
      if (options.token) {
        params.append("token", options.token);
      }

      // Build headers - use API key if no token provided, always include SDK metadata
      const headers: Record<string, string> = {
        "User-Agent": `valyu-js/${SDK_VERSION}`,
        "X-Valyu-SDK": "valyu-js",
        "X-Valyu-SDK-Version": SDK_VERSION,
      };
      if (!options.token) {
        headers["x-api-key"] = this.headers["x-api-key"];
      }

      const url = `${
        this.baseUrl
      }/deepresearch/tasks/${taskId}/assets/${assetId}${
        params.toString() ? `?${params.toString()}` : ""
      }`;

      const response = await this.client.get(url, {
        headers,
        responseType: "arraybuffer", // For binary data
        timeout: this.timeout,
      });

      return {
        success: true,
        data: Buffer.from(response.data),
        contentType: String(
          response.headers["content-type"] || "application/octet-stream"
        ),
      };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /**
   * Batch: Create a new batch
   * @param options - Batch configuration options
   * @param options.name - Optional name for the batch
   * @param options.mode - DeepResearch mode: "fast", "standard", "heavy" or "max" (default: "standard"). "instant" is not available for batches
   * @param options.outputFormats - Output formats for tasks (default: ["markdown"])
   * @param options.search - Search configuration for all tasks in batch
   * @param options.search.searchType - Type of search: "all", "web", or "proprietary" (default: "all")
   * @param options.search.includedSources - Array of source types to include (e.g., ["academic", "finance", "web"])
   * @param options.search.excludedSources - Array of source types to exclude (e.g., ["web", "patent"])
   * @param options.search.startDate - Start date filter in ISO format (YYYY-MM-DD)
   * @param options.search.endDate - End date filter in ISO format (YYYY-MM-DD)
   * @param options.search.historicalCache - When true and a date range is set, searches return the newest cached snapshot inside the range instead of the latest crawl
   * @param options.search.category - Category filter for search results
   * @param options.search.countryCode - Country code filter for search results
   * @param options.webhookUrl - Optional HTTPS URL for completion notification
   * @param options.metadata - Optional metadata key-value pairs
   * @returns Promise resolving to batch creation response with batch_id and webhook_secret
   */
  private async _batchCreate(
    options: CreateBatchOptions = {}
  ): Promise<CreateBatchResponse> {
    try {
      const payload: Record<string, any> = {};

      if (options.name) payload.name = options.name;
      // Accept both mode (preferred) and model (backward compatible)
      const mode = apiMode(options.mode ?? options.model);
      if (mode) payload.mode = mode;
      if (options.outputFormats) payload.output_formats = options.outputFormats;
      if (options.search) {
        payload.search = {};
        if (options.search.searchType) {
          payload.search.search_type = options.search.searchType;
        }
        if (options.search.includedSources) {
          payload.search.included_sources = options.search.includedSources;
        }
        if (options.search.excludedSources) {
          payload.search.excluded_sources = options.search.excludedSources;
        }
        if (options.search.sourceBiases) {
          payload.search.source_biases = options.search.sourceBiases;
        }
        if (options.search.startDate) {
          payload.search.start_date = options.search.startDate;
        }
        if (options.search.endDate) {
          payload.search.end_date = options.search.endDate;
        }
        if (options.search.referenceDate) {
          payload.search.reference_date = options.search.referenceDate;
        }
        if (options.search.historicalCache !== undefined) {
          payload.search.historical_cache = options.search.historicalCache;
        }
        if (options.search.historicalCacheStrict !== undefined) {
          payload.search.historical_cache_strict = options.search.historicalCacheStrict;
        }
        if (options.search.category) {
          payload.search.category = options.search.category;
        }
        if (options.search.countryCode !== undefined) {
          payload.search.country_code = options.search.countryCode;
        }
      }
      if (options.webhookUrl) payload.webhook_url = options.webhookUrl;
      if (options.metadata) payload.metadata = options.metadata;
      // Optional: when given, the batch is created with these tasks. Without it the server
      // opens an empty batch; add tasks with batch.addTasks().
      if (options.tasks && options.tasks.length > 0) {
        payload.tasks = options.tasks.map((task: any) => {
          const t: Record<string, any> = { ...task };
          if (task.researchStrategy !== undefined) {
            t.research_strategy = task.researchStrategy;
            delete t.researchStrategy;
          }
          if (task.reportFormat !== undefined) {
            t.report_format = task.reportFormat;
            delete t.reportFormat;
          }
          if (task.input !== undefined && task.query === undefined) t.query = task.input;
          return t;
        });
      }

      const response = await this.withRateLimitRetry(() =>
        this.client.post(
          `${this.baseUrl}/deepresearch/batches`,
          payload,
          { headers: this.headers, timeout: this.timeout }
        )
      );

      return { success: true, ...response.data };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
        rateLimit: rateLimitDetailFromCatch(e),
      };
    }
  }

  /**
   * Batch: Get batch status
   * @param batchId - The batch ID to query
   * @returns Promise resolving to batch status with counts and usage
   */
  private async _batchStatus(batchId: string): Promise<BatchStatusResponse> {
    try {
      const response = await this.client.get(
        `${this.baseUrl}/deepresearch/batches/${batchId}`,
        { headers: this.headers, timeout: this.timeout }
      );

      return { success: true, batch: response.data };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /**
   * Batch: Add tasks to a batch
   * @param batchId - The batch ID to add tasks to
   * @param options - Task configuration options
   * @param options.tasks - Array of task inputs (use 'query' field for each task)
   * @returns Promise resolving to response with added, tasks array, counts, and batch_id
   */
  private async _batchAddTasks(
    batchId: string,
    options: AddBatchTasksOptions
  ): Promise<AddBatchTasksResponse> {
    try {
      if (!options.tasks || !Array.isArray(options.tasks)) {
        return {
          success: false,
          error: "tasks must be an array",
        };
      }

      if (options.tasks.length === 0) {
        return {
          success: false,
          error: "tasks array cannot be empty",
        };
      }

      if (options.tasks.length > 100) {
        return {
          success: false,
          error: "Maximum 100 tasks allowed per request",
        };
      }

      // Validate that each task has a query
      for (const task of options.tasks) {
        if (!task.query && !task.input) {
          return {
            success: false,
            error: "Each task must have a 'query' field",
          };
        }
      }

      // Convert tasks to snake_case format for API
      // Note: Tasks can only include: id, query, strategy, urls, metadata
      // Tasks inherit model, output_formats, and search_params from batch
      const tasksPayload = options.tasks.map((task) => {
        const taskPayload: Record<string, any> = {};

        // Use query field (input is supported for backward compatibility)
        const queryValue = task.query ?? task.input;
        if (queryValue) {
          taskPayload.query = queryValue;
        }

        if (task.id) taskPayload.id = task.id;
        if (task.strategy) taskPayload.strategy = task.strategy;
        if (task.researchStrategy)
          taskPayload.research_strategy = task.researchStrategy;
        if (task.reportFormat)
          taskPayload.report_format = task.reportFormat;
        if (task.urls) taskPayload.urls = task.urls;
        if (task.metadata) taskPayload.metadata = task.metadata;

        return taskPayload;
      });

      const response = await this.withRateLimitRetry(() =>
        this.client.post(
          `${this.baseUrl}/deepresearch/batches/${batchId}/tasks`,
          { tasks: tasksPayload },
          { headers: this.headers, timeout: this.timeout }
        )
      );

      return { success: true, ...response.data };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
        rateLimit: rateLimitDetailFromCatch(e),
      };
    }
  }

  /**
   * Batch: List all tasks in a batch
   * @param batchId - The batch ID to query
   * @param options - Optional pagination and filtering options
   * @param options.status - Filter by status: "queued", "running", "completed", "failed", or "cancelled"
   * @param options.limit - Maximum number of tasks to return
   * @param options.lastKey - Pagination token from previous response
   * @returns Promise resolving to list of tasks with their status and pagination info
   */
  private async _batchListTasks(
    batchId: string,
    options: ListBatchTasksOptions = {}
  ): Promise<ListBatchTasksResponse> {
    try {
      // Build query params
      const params = new URLSearchParams();
      if (options.status) {
        params.append("status", options.status);
      }
      if (options.limit !== undefined) {
        params.append("limit", options.limit.toString());
      }
      if (options.lastKey) {
        params.append("last_key", options.lastKey);
      }
      if (options.includeOutput !== undefined) {
        params.append("include_output", options.includeOutput.toString());
      }

      const url = `${this.baseUrl}/deepresearch/batches/${batchId}/tasks${
        params.toString() ? `?${params.toString()}` : ""
      }`;
      const response = await this.client.get(url, { headers: this.headers, timeout: this.timeout });

      return { success: true, ...response.data };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /**
   * Batch: Cancel a batch and all its pending tasks
   * @param batchId - The batch ID to cancel
   * @returns Promise resolving to cancellation confirmation
   */
  private async _batchCancel(batchId: string): Promise<CancelBatchResponse> {
    try {
      const response = await this.client.post(
        `${this.baseUrl}/deepresearch/batches/${batchId}/cancel`,
        {},
        { headers: this.headers, timeout: this.timeout }
      );

      return { success: true, ...response.data };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /**
   * Batch: List all batches
   * @param options - Optional options
   * @param options.limit - Maximum number of batches to return
   * @returns Promise resolving to list of all batches
   */
  private async _batchList(
    options: ListBatchesOptions = {}
  ): Promise<ListBatchesResponse> {
    try {
      // Build query params
      const params = new URLSearchParams();
      if (options.limit !== undefined) {
        params.append("limit", options.limit.toString());
      }

      const url = `${this.baseUrl}/deepresearch/batches${
        params.toString() ? `?${params.toString()}` : ""
      }`;
      const response = await this.client.get(url, {
        headers: this.headers,
        timeout: this.timeout,
      });

      // The API answers a list; accept a `{ batches: [...] }` body too.
      const data = response.data;
      const batches = Array.isArray(data) ? data : Array.isArray(data?.batches) ? data.batches : [];
      return { success: true, batches };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /**
   * Batch: Wait for batch completion with polling
   * @param batchId - The batch ID to wait for
   * @param options - Wait configuration options
   * @param options.pollInterval - Polling interval in milliseconds (default: 10000)
   * @param options.maxWaitTime - Maximum wait time in milliseconds (default: 7200000)
   * @param options.onProgress - Callback for progress updates
   * @returns Promise resolving to final batch status
   */
  private async _batchWaitForCompletion(
    batchId: string,
    options: BatchWaitOptions = {}
  ): Promise<DeepResearchBatch> {
    const pollInterval = options.pollInterval || 10000; // 10 seconds default
    const maxWaitTime = options.maxWaitTime || 7200000; // 2 hours default
    const startTime = Date.now();

    while (true) {
      const statusResponse = await this._batchStatus(batchId);

      if (!statusResponse.success || !statusResponse.batch) {
        throw new Error(statusResponse.error || "Failed to get batch status");
      }

      const batch = statusResponse.batch;

      // Notify progress callback
      if (options.onProgress) {
        options.onProgress(batch);
      }

      // Terminal states
      if (
        batch.status === "completed" ||
        batch.status === "completed_with_errors" ||
        batch.status === "cancelled"
      ) {
        return batch;
      }

      // Check timeout
      if (Date.now() - startTime > maxWaitTime) {
        throw new Error("Maximum wait time exceeded");
      }

      // Wait before next poll
      await new Promise((resolve) => setTimeout(resolve, pollInterval));
    }
  }

  /**
   * Get AI-powered answers using the Valyu Answer API
   * @deprecated The Answer API stops working on 2026-12-17 (the endpoint then returns HTTP 410). Use DeepResearch with mode: 'instant' (valyu.deepresearch.create({ query, mode: 'instant' })) or search(). Migration guide: https://docs.valyu.ai/api-reference/endpoint/answer#migrate-from-answer
   * @param query - The question or query string
   * @param options - Answer configuration options
   * @param options.structuredOutput - JSON Schema object for structured responses
   * @param options.systemInstructions - Custom system-level instructions (max 2000 chars)
   * @param options.searchType - Type of search: "web", "proprietary", "all", or "news"
   * @param options.dataMaxPrice - Maximum spend (USD) for data retrieval
   * @param options.countryCode - Country code filter for search results
   * @param options.includedSources - List of specific sources to include
   * @param options.excludedSources - List of URLs/domains to exclude from search results
   * @param options.startDate - Start date filter (YYYY-MM-DD format)
   * @param options.endDate - End date filter (YYYY-MM-DD format)
   * @param options.fastMode - Fast mode for quicker but shorter results (default: false)
   * @param options.streaming - Enable streaming mode (default: false)
   * @returns Promise resolving to answer response, or AsyncGenerator for streaming
   */
  async answer(
    query: string,
    options: AnswerOptions = {}
  ): Promise<
    AnswerResponse | AsyncGenerator<AnswerStreamChunk, void, unknown>
  > {
    if (!answerDeprecationWarned) {
      answerDeprecationWarned = true;
      console.warn(ANSWER_DEPRECATION_MESSAGE);
    }

    // Validate inputs first
    const validationError = this.validateAnswerParams(query, options);
    if (validationError) {
      if (options.streaming) {
        return this.createErrorGenerator(validationError);
      }
      return { success: false, error: validationError };
    }

    const payload = this.buildAnswerPayload(query, options);

    if (options.streaming) {
      return this.streamAnswer(payload);
    } else {
      return this.fetchAnswer(payload);
    }
  }

  /**
   * Validate answer parameters
   */
  private validateAnswerParams(
    query: string,
    options: AnswerOptions
  ): string | null {
    // Validate query
    if (!query || typeof query !== "string" || query.trim().length === 0) {
      return "Query is required and must be a non-empty string";
    }

    // Validate searchType
    const providedSearchTypeString = options.searchType?.toLowerCase();
    if (
      providedSearchTypeString !== undefined &&
      providedSearchTypeString !== "web" &&
      providedSearchTypeString !== "proprietary" &&
      providedSearchTypeString !== "all" &&
      providedSearchTypeString !== "news"
    ) {
      return "Invalid searchType provided. Must be one of: all, web, proprietary, news";
    }

    // Validate systemInstructions
    if (options.systemInstructions !== undefined) {
      if (typeof options.systemInstructions !== "string") {
        return "systemInstructions must be a string";
      }
      const trimmed = options.systemInstructions.trim();
      if (trimmed.length === 0) {
        return "systemInstructions cannot be empty when provided";
      }
      if (trimmed.length > 2000) {
        return "systemInstructions must be 2000 characters or less";
      }
    }

    // Validate dataMaxPrice
    if (options.dataMaxPrice !== undefined) {
      if (
        typeof options.dataMaxPrice !== "number" ||
        options.dataMaxPrice <= 0
      ) {
        return "dataMaxPrice must be a positive number";
      }
    }

    // Validate date formats
    if (options.startDate && !this.validateDateFormat(options.startDate)) {
      return "Invalid startDate format. Must be YYYY-MM-DD or a full ISO-8601 datetime";
    }
    if (options.endDate && !this.validateDateFormat(options.endDate)) {
      return "Invalid endDate format. Must be YYYY-MM-DD or a full ISO-8601 datetime";
    }
    if (options.startDate && options.endDate) {
      const startDate = new Date(options.startDate);
      const endDate = new Date(options.endDate);
      if (startDate > endDate) {
        return "startDate must be before endDate";
      }
    }

    // Validate sources
    if (options.includedSources !== undefined) {
      if (!Array.isArray(options.includedSources)) {
        return "includedSources must be an array";
      }
      const validation = this.validateSources(options.includedSources);
      if (!validation.valid) {
        return `Invalid includedSources format. Invalid sources: ${validation.invalidSources.join(
          ", "
        )}.`;
      }
    }
    if (options.excludedSources !== undefined) {
      if (!Array.isArray(options.excludedSources)) {
        return "excludedSources must be an array";
      }
      const validation = this.validateSources(options.excludedSources);
      if (!validation.valid) {
        return `Invalid excludedSources format. Invalid sources: ${validation.invalidSources.join(
          ", "
        )}.`;
      }
    }

    return null;
  }

  /**
   * Build payload for answer API
   */
  private buildAnswerPayload(
    query: string,
    options: AnswerOptions
  ): Record<string, any> {
    const defaultSearchType: SearchType = "all";
    const providedSearchTypeString = options.searchType?.toLowerCase();
    let finalSearchType: SearchType = defaultSearchType;

    if (
      providedSearchTypeString === "web" ||
      providedSearchTypeString === "proprietary" ||
      providedSearchTypeString === "all" ||
      providedSearchTypeString === "news"
    ) {
      finalSearchType = providedSearchTypeString as SearchType;
    }

    const payload: Record<string, any> = {
      query: query.trim(),
      search_type: finalSearchType,
    };

    if (options.dataMaxPrice !== undefined)
      payload.data_max_price = options.dataMaxPrice;
    if (options.structuredOutput !== undefined)
      payload.structured_output = options.structuredOutput;
    if (options.systemInstructions !== undefined)
      payload.system_instructions = options.systemInstructions.trim();
    if (options.countryCode !== undefined)
      payload.country_code = options.countryCode;
    if (options.includedSources !== undefined)
      payload.included_sources = options.includedSources;
    if (options.excludedSources !== undefined)
      payload.excluded_sources = options.excludedSources;
    if (options.startDate !== undefined) payload.start_date = options.startDate;
    if (options.endDate !== undefined) payload.end_date = options.endDate;
    if (options.fastMode !== undefined) payload.fast_mode = options.fastMode;

    return payload;
  }

  /**
   * Fetch answer (non-streaming mode)
   */
  private async fetchAnswer(
    payload: Record<string, any>
  ): Promise<AnswerResponse> {
    try {
      const response = await this.fetchWithRateLimitRetry(`${this.baseUrl}/answer`, {
        method: "POST",
        headers: {
          ...this.headers,
          Accept: "text/event-stream",
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        return {
          success: false,
          error: bodyErrorText(errorData) || `HTTP Error: ${response.status}`,
        };
      }

      // Collect streamed data into final response
      let fullContent = "";
      let searchResults: SearchResult[] = [];
      let finalMetadata: any = {};

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const dataStr = line.slice(6);

            if (dataStr === "[DONE]") continue;

            try {
              const parsed = JSON.parse(dataStr);

              // Handle search results
              if (parsed.search_results && !parsed.success) {
                searchResults = [...searchResults, ...parsed.search_results];
              }
              // Handle content chunks
              else if (parsed.choices) {
                const content = parsed.choices[0]?.delta?.content || "";
                if (content) fullContent += content;
              }
              // Handle final metadata
              else if (parsed.success !== undefined) {
                finalMetadata = parsed;
              }
            } catch {
              continue;
            }
          }
        }
      }

      // Build final response
      if (finalMetadata.success) {
        const finalSearchResults =
          finalMetadata.search_results || searchResults;
        const response: AnswerSuccessResponse = {
          success: true,
          tx_id: finalMetadata.tx_id || "",
          original_query: finalMetadata.original_query || payload.query,
          contents: finalMetadata.contents || fullContent || "",
          search_results: finalSearchResults,
          search_metadata: finalMetadata.search_metadata || {
            tx_ids: [],
            number_of_results: 0,
            total_characters: 0,
          },
          ai_usage: finalMetadata.ai_usage || {
            input_tokens: 0,
            output_tokens: 0,
          },
          cost: finalMetadata.cost || {
            total_deduction_dollars: 0,
            search_deduction_dollars: 0,
            ai_deduction_dollars: 0,
          },
          warnings: normalizeWarnings(finalMetadata.warnings),
        };
        if (finalMetadata.extraction_metadata) {
          response.extraction_metadata = finalMetadata.extraction_metadata;
        }
        return response;
      }

      return {
        success: false,
        error: finalMetadata.error || "Unknown error occurred",
      };
    } catch (e: any) {
      return {
        success: false,
        error: e.message || "Request failed",
        rateLimit: rateLimitDetailFromCatch(e),
      };
    }
  }

  /**
   * Stream answer using SSE
   */
  private async *streamAnswer(
    payload: Record<string, any>
  ): AsyncGenerator<AnswerStreamChunk, void, unknown> {
    try {
      const response = await this.fetchWithRateLimitRetry(`${this.baseUrl}/answer`, {
        method: "POST",
        headers: {
          ...this.headers,
          Accept: "text/event-stream",
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        yield {
          type: "error",
          error: bodyErrorText(errorData) || `HTTP Error: ${response.status}`,
        };
        return;
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      if (!reader) {
        yield { type: "error", error: "No response body" };
        return;
      }

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const dataStr = line.slice(6);

          if (dataStr === "[DONE]") {
            yield { type: "done" };
            continue;
          }

          try {
            const parsed = JSON.parse(dataStr);

            // Handle search results
            if (parsed.search_results && parsed.success === undefined) {
              yield {
                type: "search_results",
                search_results: parsed.search_results,
              };
            }
            // Handle content chunks
            else if (parsed.choices) {
              const delta = parsed.choices[0]?.delta || {};
              const content = delta.content || "";
              const finishReason = parsed.choices[0]?.finish_reason;

              if (content || finishReason) {
                yield { type: "content", content, finish_reason: finishReason };
              }
            }
            // Handle final metadata
            else if (parsed.success !== undefined) {
              yield {
                type: "metadata",
                tx_id: parsed.tx_id,
                original_query: parsed.original_query,
                contents: parsed.contents,
                search_results: parsed.search_results,
                search_metadata: parsed.search_metadata,
                ai_usage: parsed.ai_usage,
                cost: parsed.cost,
                extraction_metadata: parsed.extraction_metadata,
                warnings: normalizeWarnings(parsed.warnings),
              };
            }
          } catch {
            continue;
          }
        }
      }
    } catch (e: any) {
      yield { type: "error", error: e.message || "Stream failed" };
    }
  }

  /**
   * Create an error generator for streaming errors
   */
  private async *createErrorGenerator(
    error: string
  ): AsyncGenerator<AnswerStreamChunk, void, unknown> {
    yield { type: "error", error };
  }

  /**
   * Datasources: List all available datasources
   * @param options - Optional filter options
   * @param options.category - Filter by category (e.g., "research", "markets", "healthcare")
   * @returns Promise resolving to list of datasources with their metadata
   */
  private async _datasourcesList(
    options: DatasourcesListOptions = {}
  ): Promise<DatasourcesListResponse> {
    try {
      // Build query params
      const params = new URLSearchParams();
      if (options.category) {
        params.append("category", options.category);
      }

      const url = `${this.baseUrl}/datasources${
        params.toString() ? `?${params.toString()}` : ""
      }`;
      const response = await this.client.get(url, { headers: this.headers });

      return {
        success: true,
        datasources: response.data.datasources,
        total_count: response.data.total_count,
      };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /**
   * Datasources: Semantic search over the datasource catalogue
   * @param query - Natural-language description of the data you want
   * @param options.limit - Maximum datasets to return (1-100, API default 20)
   * @returns Promise resolving to datasources ranked best-first
   */
  private async _datasourcesSearch(
    query: string,
    options: DatasourcesSearchOptions = {}
  ): Promise<DatasourcesSearchResponse> {
    try {
      if (!query || !query.trim()) {
        return { success: false, error: "query is required and cannot be empty" };
      }
      const params = new URLSearchParams({ q: query });
      if (options.limit !== undefined) {
        params.append("limit", String(options.limit));
      }
      const response = await this.client.get(
        `${this.baseUrl}/datasources/search?${params.toString()}`,
        { headers: this.headers }
      );
      return { ...response.data, success: response.data?.success ?? true };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /**
   * Datasources: Get all available categories
   * @returns Promise resolving to list of categories with their metadata
   */
  private async _datasourcesCategories(): Promise<DatasourcesCategoriesResponse> {
    try {
      const response = await this.client.get(`${this.baseUrl}/datasources/categories`, {
        headers: this.headers,
      });

      return { success: true, categories: response.data.categories };
    } catch (e: any) {
      return {
        success: false,
        error: errorText(e),
      };
    }
  }

  /** Extract the most descriptive error message from a Workflows API error. */
  private workflowError(e: any): string {
    return apiErrorMessage(e);
  }

  /**
   * Workflows: List workflows available to your org
   * @param options - Filters: vertical, scope ("valyu" | "org" | "all"), q, tags, limit, expand
   */
  private async _workflowsList(
    options: WorkflowsListOptions = {}
  ): Promise<WorkflowsListResponse> {
    try {
      const params = new URLSearchParams();
      if (options.vertical) params.append("vertical", options.vertical);
      if (options.scope) params.append("scope", options.scope);
      if (options.q) params.append("q", options.q);
      if (options.tags?.length) params.append("tags", options.tags.join(","));
      if (options.limit !== undefined) {
        params.append("limit", String(options.limit));
      }
      if (options.expand) params.append("expand", "true");

      const url = `${this.baseUrl}/workflows${
        params.toString() ? `?${params.toString()}` : ""
      }`;
      const response = await this.client.get(url, { headers: this.headers, timeout: this.timeout });

      return { success: true, ...response.data };
    } catch (e: any) {
      return { success: false, error: this.workflowError(e) };
    }
  }

  /**
   * Workflows: Get a workflow's full detail, including its template
   * @param slug - Workflow slug
   * @param version - Specific version to fetch (defaults to the current version)
   */
  private async _workflowsGet(
    slug: string,
    version?: number
  ): Promise<WorkflowResponse> {
    try {
      const url = `${this.baseUrl}/workflows/${encodeURIComponent(slug)}${
        version !== undefined ? `?version=${version}` : ""
      }`;
      const response = await this.client.get(url, { headers: this.headers, timeout: this.timeout });

      return { success: true, workflow: response.data };
    } catch (e: any) {
      return { success: false, error: this.workflowError(e) };
    }
  }

  /**
   * Workflows: List a workflow's version history
   * @param slug - Workflow slug
   */
  private async _workflowsVersions(
    slug: string
  ): Promise<WorkflowVersionsResponse> {
    try {
      const response = await this.client.get(
        `${this.baseUrl}/workflows/${encodeURIComponent(slug)}/versions`,
        { headers: this.headers, timeout: this.timeout }
      );

      return { success: true, ...response.data };
    } catch (e: any) {
      return { success: false, error: this.workflowError(e) };
    }
  }

  /**
   * Workflows: Resolve a workflow's template with params without creating a task
   * @param slug - Workflow slug
   * @param options - workflowParams (variable values) and optional workflowVersion
   */
  private async _workflowsPreview(
    slug: string,
    options: WorkflowPreviewOptions = {}
  ): Promise<WorkflowPreviewResponse> {
    try {
      const payload: Record<string, any> = {};
      if (options.workflowParams !== undefined) {
        payload.workflow_params = options.workflowParams;
      }
      if (options.workflowVersion !== undefined) {
        payload.workflow_version = options.workflowVersion;
      }

      const response = await this.client.post(
        `${this.baseUrl}/workflows/${encodeURIComponent(slug)}/preview`,
        payload,
        { headers: this.headers, timeout: this.timeout }
      );

      return { success: true, ...response.data };
    } catch (e: any) {
      return { success: false, error: this.workflowError(e) };
    }
  }

  /**
   * Workflows: Create a new workflow for your org
   * @param options - slug, title, version (template body), and optional metadata
   */
  private async _workflowsCreate(
    options: WorkflowCreateOptions
  ): Promise<WorkflowResponse> {
    try {
      const payload: Record<string, any> = {
        slug: options.slug,
        title: options.title,
        version: options.version,
      };
      if (options.subtitle !== undefined) payload.subtitle = options.subtitle;
      if (options.description !== undefined) {
        payload.description = options.description;
      }
      if (options.vertical !== undefined) payload.vertical = options.vertical;
      if (options.tags !== undefined) payload.tags = options.tags;
      if (options.icon !== undefined) payload.icon = options.icon;

      const response = await this.client.post(
        `${this.baseUrl}/workflows`,
        payload,
        { headers: this.headers, timeout: this.timeout }
      );

      return { success: true, workflow: response.data };
    } catch (e: any) {
      return { success: false, error: this.workflowError(e) };
    }
  }

  /**
   * Workflows: Update a workflow's metadata and/or publish a new template version.
   * Only workflows owned by your org can be updated; versions are append-only
   * (a version body requires a changelog).
   * @param slug - Workflow slug
   * @param options - Metadata fields and/or a new version body
   */
  private async _workflowsUpdate(
    slug: string,
    options: WorkflowUpdateOptions
  ): Promise<WorkflowResponse> {
    try {
      const payload: Record<string, any> = {};
      if (options.title !== undefined) payload.title = options.title;
      if (options.subtitle !== undefined) payload.subtitle = options.subtitle;
      if (options.description !== undefined) {
        payload.description = options.description;
      }
      if (options.vertical !== undefined) payload.vertical = options.vertical;
      if (options.tags !== undefined) payload.tags = options.tags;
      if (options.icon !== undefined) payload.icon = options.icon;
      if (options.version !== undefined) payload.version = options.version;
      if (options.setCurrent !== undefined) {
        payload.set_current = options.setCurrent;
      }

      const response = await this.client.patch(
        `${this.baseUrl}/workflows/${encodeURIComponent(slug)}`,
        payload,
        { headers: this.headers, timeout: this.timeout }
      );

      return { success: true, workflow: response.data };
    } catch (e: any) {
      return { success: false, error: this.workflowError(e) };
    }
  }

  /**
   * Workflows: Delete a workflow owned by your org (soft delete)
   * @param slug - Workflow slug
   */
  private async _workflowsDelete(
    slug: string
  ): Promise<WorkflowDeleteResponse> {
    try {
      const response = await this.client.delete(
        `${this.baseUrl}/workflows/${encodeURIComponent(slug)}`,
        { headers: this.headers, timeout: this.timeout }
      );

      return { success: true, ...response.data };
    } catch (e: any) {
      return { success: false, error: this.workflowError(e) };
    }
  }

  /**
   * One call of the graph workflow API. Failures keep the code, status, fields and details of the API error.
   * The result also carries, when the API sent the header: `idempotentReplayed` (`Idempotent-Replayed`),
   * `retryAfter` (`Retry-After`, in seconds) and `etag` (`ETag`).
   */
  private async _wf(
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    path: string,
    o: { query?: Record<string, any>; body?: any; idempotencyKey?: string; ifNoneMatch?: string; raw?: boolean } = {}
  ): Promise<any> {
    try {
      const params = new URLSearchParams();
      for (const [k, v] of Object.entries(o.query ?? {})) {
        if (v !== undefined && v !== null) params.append(k, String(v));
      }
      const url = `${this.baseUrl}${path}${params.toString() ? `?${params.toString()}` : ""}`;
      const extra: Record<string, string> = {};
      if (o.idempotencyKey) extra["Idempotency-Key"] = o.idempotencyKey;
      if (o.ifNoneMatch) extra["If-None-Match"] = o.ifNoneMatch;
      const headers = Object.keys(extra).length ? { ...this.headers, ...extra } : this.headers;
      const cfg: Record<string, any> = { headers, timeout: this.timeout };
      // A 304 answer to If-None-Match is not an error.
      if (o.ifNoneMatch) cfg.validateStatus = (status: number) => (status >= 200 && status < 300) || status === 304;
      let response: any;
      if (method === "GET") response = await this.client.get(url, cfg);
      else if (method === "DELETE") response = await this.client.delete(url, cfg);
      else if (method === "PUT") response = await this.client.put(url, o.body ?? {}, cfg);
      else if (method === "PATCH") response = await this.client.patch(url, o.body ?? {}, cfg);
      else response = await this.client.post(url, o.body ?? {}, cfg);
      const meta = workflowResponseMeta(response?.headers);
      if (response?.status === 304) return { success: true, notModified: true, ...meta };
      const data = response.data;
      if (data !== null && typeof data === "object" && !Array.isArray(data)) {
        return o.raw ? { success: true, data, ...meta } : { success: true, ...data, ...meta };
      }
      return { success: true, data, ...meta };
    } catch (e: any) {
      const data = e?.response?.data;
      const out: Record<string, any> = {
        success: false,
        error: workflowErrorMessage(e),
      };
      if (typeof data?.code === "string") out.code = data.code;
      if (e?.response?.status !== undefined) out.httpStatus = e.response.status;
      if (Array.isArray(data?.fields)) out.fields = data.fields;
      if (data?.details && typeof data.details === "object") out.details = data.details;
      const retryAfter = workflowResponseMeta(e?.response?.headers).retryAfter;
      if (retryAfter !== undefined) out.retryAfter = retryAfter;
      return out;
    }
  }

  /** The path of the activation routes of one activation id. */
  private _wfActivationPath(id: string, tail = ""): string {
    return `/workflows/activations/${encodeURIComponent(id)}${tail}`;
  }

  /** The body of a trigger preview: a definition, or a saved name and version. */
  private _wfTriggerPreviewBody(o: WorkflowTriggerPreviewOptions): Record<string, any> {
    return {
      ...(o.definition !== undefined ? { definition: o.definition } : {}),
      ...(o.name !== undefined ? { name: o.name } : {}),
      ...(o.version !== undefined ? { version: o.version } : {}),
    };
  }

  /** The body of a fork and of a fork preview. A field that you leave out is not sent. */
  private _wfForkBody(o: WorkflowForkRunOptions): Record<string, any> {
    const body = this._wfRunBody(o as WorkflowRunOptions);
    if (o.workflow === undefined) delete body.workflow;
    if (o.forceRerun !== undefined) body.force_rerun = o.forceRerun;
    if (o.review !== undefined) body.review = o.review;
    if (o.planDigest !== undefined) body.plan_digest = o.planDigest;
    return body;
  }

  /** The body of activation create and update. A field that you leave out is not sent. `dailyCap: null` and `webhookUrl: null` are sent as null. */
  private _wfActivationBody(o: WorkflowActivationCreateOptions | WorkflowActivationUpdateOptions): Record<string, any> {
    const body: Record<string, any> = {};
    if ("workflow" in o && o.workflow !== undefined) body.workflow = o.workflow;
    if ("ownerOrg" in o && o.ownerOrg !== undefined && "workflow" in o) body.owner_org = o.ownerOrg;
    if (o.version !== undefined) body.version = o.version;
    if ("enabled" in o && o.enabled !== undefined) body.enabled = o.enabled;
    if (o.dailyCap !== undefined) body.daily_cap = o.dailyCap;
    if (o.modules !== undefined) body.modules = o.modules;
    if (o.runName !== undefined) body.run_name = o.runName;
    if (o.allowPublish !== undefined) body.allow_publish = o.allowPublish;
    if (o.allowUltrasearch !== undefined) body.allow_ultrasearch = o.allowUltrasearch;
    if (o.webhookUrl !== undefined) body.webhook_url = o.webhookUrl;
    return body;
  }

  /** The body of run start and run estimate. */
  private _wfRunBody(o: WorkflowRunOptions): Record<string, any> {
    const body: Record<string, any> = { workflow: o.workflow };
    if (o.version !== undefined) body.version = o.version;
    if (o.ownerOrg !== undefined) body.owner_org = o.ownerOrg;
    if (o.inputs !== undefined) body.inputs = o.inputs;
    if (o.modules !== undefined) body.modules = o.modules;
    if (o.tier !== undefined && !workflowRunTierWarned) {
      workflowRunTierWarned = true;
      console.warn("tier is set on each verify step in the workflow; this argument is ignored");
    }
    if (o.name !== undefined) body.name = o.name;
    if (o.allowPublish !== undefined) body.allow_publish = o.allowPublish;
    if (o.allowUltrasearch !== undefined) body.allow_ultrasearch = o.allowUltrasearch;
    if (o.mcpCredentials !== undefined) body.mcp_credentials = o.mcpCredentials;
    if (o.webhookUrl !== undefined) body.webhook_url = o.webhookUrl;
    return body;
  }

  /** The body of a schedule create or update. Only the fields that are set. There is no `tier`. `webhookUrl: null` is sent as null. */
  private _wfScheduleBody(o: WorkflowScheduleCreateOptions | WorkflowScheduleUpdateOptions): Record<string, any> {
    const c = o as Partial<WorkflowScheduleCreateOptions> & WorkflowScheduleUpdateOptions;
    const body: Record<string, any> = {};
    if (c.workflow !== undefined) body.workflow = c.workflow;
    if (c.version !== undefined) body.version = c.version;
    if (c.ownerOrg !== undefined) body.owner_org = c.ownerOrg;
    if (c.name !== undefined) body.name = c.name;
    if (c.inputs !== undefined) body.inputs = c.inputs;
    if (c.trigger !== undefined) body.trigger = c.trigger;
    if (c.enabled !== undefined) body.enabled = c.enabled;
    if (c.webhookUrl !== undefined) body.webhook_url = c.webhookUrl; // null removes the URL
    if (c.modules !== undefined) body.modules = c.modules;
    if (c.runName !== undefined) body.run_name = c.runName;
    if (c.allowPublish !== undefined) body.allow_publish = c.allowPublish;
    if (c.allowUltrasearch !== undefined) body.allow_ultrasearch = c.allowUltrasearch;
    if (c.missedPolicy !== undefined) body.missed_policy = c.missedPolicy;
    return body;
  }

  /** The body of a checkpoint approval. */
  private _wfConfirmBody(o: WorkflowCheckpointApproveOptions): Record<string, any> {
    const body: Record<string, any> = { revision: o.revision };
    if (o.outputs) {
      body.outputs = o.outputs.map((x) => ({
        base: x.base,
        ...(x.reportMarkdown !== undefined ? { report_markdown: x.reportMarkdown } : {}),
        ...(x.uploadId !== undefined ? { upload_id: x.uploadId } : {}),
      }));
    }
    if (o.context) {
      body.context = o.context.map((x) => ({
        name: x.name,
        ...(x.text !== undefined ? { text: x.text } : {}),
        ...(x.uploadId !== undefined ? { upload_id: x.uploadId } : {}),
      }));
    }
    if (o.data) {
      body.data = o.data.map((x) => ({ base: x.base, version_ref: x.versionRef, rows: x.rows }));
    }
    if (o.items) {
      body.items = {
        ...(o.items.approveAll !== undefined ? { approve_all: o.items.approveAll } : {}),
        ...(o.items.decisions
          ? {
              decisions: o.items.decisions.map((x) => ({
                step: x.step,
                key: x.key,
                decision: x.decision,
                ...(x.base !== undefined ? { base: x.base } : {}),
                ...(x.reportMarkdown !== undefined ? { report_markdown: x.reportMarkdown } : {}),
                ...(x.data !== undefined ? { data: x.data } : {}),
              })),
            }
          : {}),
      };
    }
    if (o.note !== undefined) body.note = o.note;
    return body;
  }

  /** Download the file of an output step. */
  private async _wfDownload(path: string): Promise<any> {
    try {
      const response = await this.client.get(`${this.baseUrl}${path}`, {
        headers: this.headers,
        timeout: this.timeout,
        responseType: "arraybuffer",
      });
      const disposition: string | undefined = response.headers?.["content-disposition"];
      const match = disposition ? /filename="?([^";]+)"?/i.exec(disposition) : null;
      return {
        success: true,
        data: Buffer.from(response.data),
        contentType: response.headers?.["content-type"] ?? null,
        filename: match ? match[1] : null,
      };
    } catch (e: any) {
      const status = e?.response?.status;
      let data: any = e?.response?.data;
      if (data && typeof data === "object" && !Array.isArray(data) && typeof data.toString === "function" && (data instanceof ArrayBuffer || Buffer.isBuffer(data))) {
        try { data = JSON.parse(Buffer.from(data as any).toString("utf8")); } catch { data = undefined; }
      }
      const out: Record<string, any> = {
        success: false,
        error: workflowErrorMessage(e, data),
      };
      if (typeof data?.code === "string") out.code = data.code;
      if (status !== undefined) out.httpStatus = status;
      return out;
    }
  }

  /** Poll a run until it ends, or waits at a checkpoint. */
  private async _wfWait(runId: string, o: WorkflowWaitOptions): Promise<any> {
    const timeoutMs = o.timeoutMs ?? 3_600_000;
    const intervalMs = o.intervalMs ?? 5_000;
    const stopAtCheckpoint = o.stopAtCheckpoint ?? true;
    const deadline = Date.now() + timeoutMs;
    // Read with If-None-Match: a 304 answer means the run did not change, so the last read still stands.
    let last: any;
    let etag: string | undefined;
    let waitMs = intervalMs;
    for (;;) {
      const r = await this._wf("GET", `/workflows/runs/${encodeURIComponent(runId)}`, { ifNoneMatch: etag });
      if (!r.success) return r;
      if (r.notModified && last) {
        // The run is unchanged: keep the last read, with its status.
      } else {
        last = r;
      }
      if (r.etag) etag = r.etag;
      if (["completed", "failed", "cancelled"].includes(last.status) || (stopAtCheckpoint && last.status === "awaiting_input")) return last;
      // The API says when to read again while the run is not over. Never read faster than `intervalMs`.
      waitMs = Math.max(intervalMs, typeof r.retryAfter === "number" ? r.retryAfter * 1000 : 0);
      if (Date.now() + waitMs > deadline) return last;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }

  /** Sign an upload, then send the bytes to the signed URL. */
  private async _wfUpload(o: WorkflowUploadOptions): Promise<any> {
    const signed = await this._wf("POST", "/workflows/uploads", {
      body: { filename: o.filename, media_type: o.mediaType, size: o.data.byteLength },
    });
    if (!signed.success) return signed;
    try {
      // A plain request: the signed URL carries its own authorisation, so the API key stays out of it.
      await axios.put(signed.url, o.data, { headers: signed.headers ?? {}, timeout: this.timeout, maxBodyLength: Infinity });
      return { success: true, upload_id: signed.upload_id };
    } catch (e: any) {
      return { success: false, error: `Upload failed: ${e?.response?.status ?? e?.message}`, httpStatus: e?.response?.status };
    }
  }

  // -------------------------------------------------------------------------
  // Monitor
  // -------------------------------------------------------------------------

  /** A query string from the options that were set, URL-encoded (a `+` in a timestamp offset survives). */
  private monitorQuery(params: Record<string, string | number | undefined>): string {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) query.append(key, String(value));
    }
    const text = query.toString();
    return text ? `?${text}` : "";
  }

  /** The URL of a monitor, or of a path under it. */
  private monitorUrl(monitorId: string, suffix = ""): string {
    return `${this.baseUrl}/monitor/${encodeURIComponent(monitorId)}${suffix}`;
  }

  /** The URL of an alert, or of a path under it. */
  private monitorAlertUrl(alertId: string, suffix = ""): string {
    return `${this.baseUrl}/monitor/alerts/${encodeURIComponent(alertId)}${suffix}`;
  }

  /**
   * Monitor: Create a monitor, a standing query that new items are scored against.
   * The response carries `webhook_secret` when you set `webhookUrl`; it is shown once.
   * By default each match is delivered as it happens and no research runs. Set `digest` to batch
   * matches on a schedule, and `deepResearch` (`{}` for the defaults) to run DeepResearch on them.
   * Any API key can create one; its charges count against the creating key's spend cap. A 402 with
   * `code` `"spend_cap_reached"` or `"insufficient_credits"` means the key or the organisation cannot
   * pay today's charge: raise the key's spend cap or top up.
   * @param options - query, and optionally name, sources, active, webhookUrl, pauseAt, emailAlerts, emailRecipients, digest, deepResearch, extract
   */
  private async _monitorCreate(
    options: MonitorCreateOptions
  ): Promise<MonitorResponse> {
    const invalid = unknownMonitorPayloadOption(options);
    if (invalid) return invalid;
    try {
      const response = await this.withRateLimitRetry(() =>
        this.client.post(`${this.baseUrl}/monitor`, monitorPayload(options), {
          headers: this.headers,
          timeout: this.timeout,
        })
      );
      return { success: true, monitor: response.data };
    } catch (e: any) {
      return monitorFailure(e);
    }
  }

  /** Monitor: List your organization's monitors, newest first. */
  private async _monitorList(
    options: MonitorListOptions = {}
  ): Promise<MonitorListResponse> {
    const invalid = unknownMonitorOption(options, ["limit", "offset"]);
    if (invalid) return invalid;
    try {
      const query = this.monitorQuery({ limit: options.limit, offset: options.offset });
      const response = await this.client.get(`${this.baseUrl}/monitor${query}`, {
        headers: this.headers,
        timeout: this.timeout,
      });
      return { success: true, ...response.data };
    } catch (e: any) {
      return monitorFailure(e);
    }
  }

  /** Monitor: Read one monitor. It never includes `webhook_secret`. */
  private async _monitorGet(monitorId: string): Promise<MonitorResponse> {
    try {
      const response = await this.client.get(this.monitorUrl(monitorId), {
        headers: this.headers,
        timeout: this.timeout,
      });
      return { success: true, monitor: response.data };
    } catch (e: any) {
      return monitorFailure(e);
    }
  }

  /**
   * Monitor: Change a monitor. Only the fields you send change. `digest: null` delivers each
   * match as it happens and `deepResearch: null` turns research off. Inside an object only the
   * keys you send change, except `deepResearch.settings`, which is replaced whole.
   */
  private async _monitorUpdate(
    monitorId: string,
    options: MonitorUpdateOptions
  ): Promise<MonitorResponse> {
    const invalid = unknownMonitorPayloadOption(options);
    if (invalid) return invalid;
    try {
      const response = await this.client.patch(
        this.monitorUrl(monitorId),
        monitorPayload(options),
        { headers: this.headers, timeout: this.timeout }
      );
      return { success: true, monitor: response.data };
    } catch (e: any) {
      return monitorFailure(e);
    }
  }

  /** Monitor: Pause a monitor. New items are not scored against it until you resume it. */
  private async _monitorPause(monitorId: string): Promise<MonitorResponse> {
    return this._monitorUpdate(monitorId, { active: false });
  }

  /**
   * Monitor: Resume a paused monitor. A `pause_at` that has already passed is cleared, so it does not pause again at once.
   * Fails with HTTP 402 and `code` `"spend_cap_reached"` or `"insufficient_credits"` when the key that created the monitor
   * or the organisation cannot pay today's charge: raise the key's spend cap or top up, then resume again.
   */
  private async _monitorResume(monitorId: string): Promise<MonitorResponse> {
    return this._monitorUpdate(monitorId, { active: true });
  }

  /** Monitor: Delete a monitor. Its alerts stay listed, with `monitor_id` null. */
  private async _monitorDelete(monitorId: string): Promise<MonitorDeleteResponse> {
    try {
      const response = await this.client.delete(this.monitorUrl(monitorId), {
        headers: this.headers,
        timeout: this.timeout,
      });
      return { success: true, ...response.data };
    } catch (e: any) {
      return monitorFailure(e);
    }
  }

  /**
   * Monitor: Send one signed `monitor.test` event to the monitor's webhook now.
   * A receiver that fails is still `success: true`, with `delivered: false`.
   */
  private async _monitorTestWebhook(
    monitorId: string
  ): Promise<MonitorWebhookTestResponse> {
    try {
      const response = await this.client.post(
        this.monitorUrl(monitorId, "/webhook/test"),
        {},
        { headers: this.headers, timeout: this.timeout }
      );
      const { delivered, status_code, error } = response.data ?? {};
      return {
        success: true,
        delivered,
        receiver_status_code: status_code ?? null,
        receiver_error: error ?? null,
      };
    } catch (e: any) {
      return monitorFailure(e);
    }
  }

  /** Monitor: Replace the webhook signing secret. The old one stops working at once; the new one is in this response only. */
  private async _monitorRotateWebhookSecret(
    monitorId: string
  ): Promise<MonitorResponse> {
    try {
      const response = await this.client.post(
        this.monitorUrl(monitorId, "/webhook/rotate"),
        {},
        { headers: this.headers, timeout: this.timeout }
      );
      return { success: true, monitor: response.data };
    } catch (e: any) {
      return monitorFailure(e);
    }
  }

  /** Monitor alerts: List matched items, newest first. */
  private async _monitorAlertsList(
    options: MonitorAlertsListOptions = {}
  ): Promise<MonitorAlertsListResponse> {
    const invalid = unknownMonitorOption(options, ["monitorId", "status", "since", "until", "limit", "offset"]);
    if (invalid) return invalid;
    try {
      const query = this.monitorQuery({
        monitor_id: options.monitorId,
        status: options.status,
        since: options.since,
        until: options.until,
        limit: options.limit,
        offset: options.offset,
      });
      const response = await this.client.get(`${this.baseUrl}/monitor/alerts${query}`, {
        headers: this.headers,
        timeout: this.timeout,
      });
      return { success: true, ...response.data };
    } catch (e: any) {
      return monitorFailure(e);
    }
  }

  /** Monitor alerts: Read one alert. When its status is `started`, poll its `deepresearch_id` with the key that created the monitor. */
  private async _monitorAlertsGet(alertId: string): Promise<MonitorAlertResponse> {
    try {
      const response = await this.client.get(this.monitorAlertUrl(alertId), {
        headers: this.headers,
        timeout: this.timeout,
      });
      return { success: true, alert: response.data };
    } catch (e: any) {
      return monitorFailure(e);
    }
  }

  /** Monitor feedback: Say how a match did. One entry per alert; giving feedback again replaces it. */
  private async _monitorFeedbackSubmit(
    alertId: string,
    options: MonitorFeedbackOptions
  ): Promise<MonitorFeedbackResponse> {
    const invalid = unknownMonitorOption(options, ["isMatch", "feedback"]);
    if (invalid) return invalid;
    try {
      const body: Record<string, any> = { is_match: options.isMatch };
      if (options.feedback !== undefined) body.feedback = options.feedback;
      const response = await this.client.post(
        this.monitorAlertUrl(alertId, "/feedback"),
        body,
        { headers: this.headers, timeout: this.timeout }
      );
      return { success: true, feedback: response.data };
    } catch (e: any) {
      return monitorFailure(e);
    }
  }

  /** Monitor feedback: Read the feedback given for one alert. `feedback` is `null` when there is none. */
  private async _monitorFeedbackGet(
    alertId: string
  ): Promise<MonitorFeedbackResponse> {
    try {
      const response = await this.client.get(this.monitorAlertUrl(alertId, "/feedback"), {
        headers: this.headers,
        timeout: this.timeout,
      });
      return { success: true, feedback: response.data?.feedback ?? null };
    } catch (e: any) {
      return monitorFailure(e);
    }
  }

  /** Monitor feedback: Remove the feedback given for one alert. `deleted` is `false` when there was none. */
  private async _monitorFeedbackDelete(
    alertId: string
  ): Promise<MonitorFeedbackDeleteResponse> {
    try {
      const response = await this.client.delete(this.monitorAlertUrl(alertId, "/feedback"), {
        headers: this.headers,
        timeout: this.timeout,
      });
      return { success: true, ...response.data };
    } catch (e: any) {
      return monitorFailure(e);
    }
  }

  /** Monitor feedback: List a monitor's feedback, newest first. */
  private async _monitorFeedbackList(
    monitorId: string,
    options: MonitorFeedbackListOptions = {}
  ): Promise<MonitorFeedbackListResponse> {
    const invalid = unknownMonitorOption(options, ["limit"]);
    if (invalid) return invalid;
    try {
      const query = this.monitorQuery({ limit: options.limit });
      const response = await this.client.get(this.monitorUrl(monitorId, `/feedback${query}`), {
        headers: this.headers,
        timeout: this.timeout,
      });
      return { success: true, ...response.data };
    } catch (e: any) {
      return monitorFailure(e);
    }
  }
}

export type {
  DeliverableResult,
  DeliverableType,
  DeliverableStatus,
  Deliverable,
  ValyuOptions,
  RateLimitDetail,
  ResponseWarning,
  ScopePolicy,
  HlsCoverage,
  SourceScope,
  DeepResearchSourceLocation,
  SearchResponse,
  SearchType,
  SearchResult,
  FeedbackSentiment,
  FeedbackResponse,
  SearchOptions,
  CountryCode,
  ResponseLength,
  ContentsOptions,
  ContentsResponse,
  ContentsAsyncJobResponse,
  ContentsJobResponse,
  ContentsJobStatus,
  ContentsJobWaitOptions,
  ContentResult,
  ContentResultSuccess,
  ContentResultFailed,
  ExtractEffort,
  CacheState,
  ContentResponseLength,
  AnswerOptions,
  AnswerResponse,
  AnswerSuccessResponse,
  AnswerErrorResponse,
  AnswerStreamChunk,
  AnswerStreamChunkType,
  SearchMetadata,
  AIUsage,
  Cost,
  ExtractionMetadata,
  AlertEmailConfig,
  DeepResearchMode,
  DeepResearchBatchMode,
  DeepResearchStatus,
  DeepResearchOutputFormat,
  ImageType,
  ChartType,
  KnownChartType,
  ChartKind,
  KnownImageType,
  OpenString,
  DeepResearchModeValue,
  DeepResearchStatusValue,
  DeepResearchOutputFormatValue,
  KnownDeliverableType,
  KnownDeliverableStatus,
  DeepResearchCostDetail,
  DeepResearchCostDetailTool,
  DeepResearchCostDetailDataset,
  FileAttachment,
  CoverArt,
  MCPServerConfig,
  DeepResearchSearchConfig,
  DeepResearchCreateOptions,
  Progress,
  ChartDataPoint,
  ChartDataSeries,
  ImageMetadata,
  DeepResearchSource,
  DeepResearchUsage,
  DeepResearchCostBreakdown,
  ToolConfig,
  DeepResearchTools,
  DeepResearchCreateResponse,
  DeepResearchStatusResponse,
  DeepResearchTaskListItem,
  DeepResearchListResponse,
  DeepResearchUpdateResponse,
  DeepResearchCancelResponse,
  DeepResearchDeleteResponse,
  DeepResearchTogglePublicResponse,
  DeepResearchGetAssetsOptions,
  DeepResearchGetAssetsResponse,
  DeepResearchRespondResponse,
  DeepResearchStatusOptions,
  DeepResearchEditTarget,
  DeepResearchEditFocus,
  DeepResearchEditOptions,
  WaitForEditOptions,
  KnownDeepResearchEditStatus,
  DeepResearchEditStatus,
  KnownDeepResearchEditDeclineCode,
  DeepResearchEditDeclineCode,
  KnownDeepResearchEditErrorCode,
  DeepResearchEditErrorCode,
  DeepResearchEditTargetRecord,
  DeepResearchEditFocusRecord,
  DeepResearchEditDecline,
  DeepResearchEditFailure,
  DeepResearchEditStats,
  DeepResearchEditRecord,
  DeepResearchFocusCandidate,
  DeepResearchEditErrorResponse,
  DeepResearchEditResponse,
  DeepResearchEditListResponse,
  KnownDeepResearchVersionKind,
  DeepResearchVersion,
  DeepResearchVersionListResponse,
  DeepResearchRestoreVersionResponse,
  HitlConfig,
  InteractionType,
  Interaction,
  InteractionHistoryEntry,
  WaitOptions,
  StreamCallback,
  StreamOptions,
  ListOptions,
  BatchStatus,
  BatchCounts,
  DeepResearchBatch,
  CreateBatchOptions,
  BatchTaskInput,
  AddBatchTasksOptions,
  CreateBatchResponse,
  BatchStatusResponse,
  AddBatchTasksResponse,
  BatchTaskCreated,
  BatchTaskListItem,
  BatchPagination,
  ListBatchTasksOptions,
  ListBatchTasksResponse,
  CancelBatchResponse,
  ListBatchesOptions,
  ListBatchesResponse,
  BatchWaitOptions,
  DatasourceCategoryId,
  DatasourceModality,
  DatasourcePricing,
  DatasourceCoverage,
  Datasource,
  DatasourceCategory,
  DatasourcesListOptions,
  DatasourcesListResponse,
  DatasourcesCategoriesResponse,
  DatasourcesSearchOptions,
  DatasourcesSearchResponse,
  DatasourceSearchResult,
  WorkflowMode,
  WorkflowVariableType,
  WorkflowVariableValidation,
  WorkflowVariable,
  WorkflowDeliverable,
  WorkflowTools,
  Workflow,
  WorkflowVersionSummary,
  WorkflowRunInfo,
  ResolvedWorkflowTemplate,
  WorkflowVersionInput,
  WorkflowsListOptions,
  WorkflowCreateOptions,
  WorkflowUpdateOptions,
  WorkflowPreviewOptions,
  WorkflowsListResponse,
  WorkflowResponse,
  WorkflowVersionsResponse,
  WorkflowPreviewResponse,
  WorkflowDeleteResponse,
  MonitorSource,
  MonitorDigestEvery,
  MonitorPausedReason,
  MonitorAlertStatus,
  MonitorDigestOptions,
  MonitorDeepResearchOptions,
  MonitorExtract,
  MonitorPricing,
  MonitorCreateOptions,
  MonitorUpdateOptions,
  MonitorListOptions,
  MonitorAlertsListOptions,
  MonitorFeedbackOptions,
  MonitorFeedbackListOptions,
  MonitorDigest,
  MonitorDeepResearch,
  Monitor,
  MonitorAlertItem,
  MonitorClinicalTrial,
  MonitorClinicalTrialChange,
  MonitorPatent,
  MonitorFeedback,
  MonitorAlert,
  MonitorResponse,
  MonitorListResponse,
  MonitorDeleteResponse,
  MonitorWebhookTestResponse,
  MonitorAlertResponse,
  MonitorAlertsListResponse,
  MonitorFeedbackResponse,
  MonitorFeedbackListResponse,
  MonitorFeedbackDeleteResponse,
  MonitorErrorResponse,
  MonitorWebhookVerifyOptions,
  WebhookHeaderValue,
  MonitorErrorFields,
  WorkflowApiError,
  WorkflowApiResult,
  WorkflowBinding,
  WorkflowCheckpointApproveOptions,
  WorkflowCheckpointStep,
  WorkflowCustomAgent,
  WorkflowDefinition,
  WorkflowDefinitionGetOptions,
  WorkflowDefinitionListOptions,
  WorkflowDefinitionSaveOptions,
  WorkflowEstimate,
  WorkflowForEach,
  WorkflowLoop,
  WorkflowLoopCarry,
  WorkflowLoopUntil,
  WorkflowRunLoopView,
  WorkflowStepLoopMark,
  WorkflowForkOptions,
  WorkflowInputDef,
  WorkflowIssue,
  WorkflowTriggerBlock,
  WorkflowActivation,
  WorkflowActivationCreateOptions,
  WorkflowActivationEvent,
  WorkflowActivationEventsOptions,
  WorkflowActivationEventStatus,
  WorkflowActivationStatus,
  WorkflowActivationTestOptions,
  WorkflowActivationUpdateOptions,
  WorkflowBlockDiff,
  WorkflowTriggerPreviewOptions,
  WorkflowMcpCredential,
  WorkflowMcpServer,
  WorkflowOutputEntry,
  WorkflowOutputStep,
  WorkflowOutputType,
  WorkflowPublishStep,
  WorkflowQaGateStep,
  WorkflowResearchStep,
  WorkflowRetryOptions,
  WorkflowRun,
  WorkflowRunCost,
  WorkflowRunListOptions,
  WorkflowRunOptions,
  WorkflowRunStepView,
  WorkflowRunSummary,
  WorkflowRunTrigger,
  WorkflowRunWebhookPayload,
  WorkflowCheckpoint,
  WorkflowCheckpointItem,
  WorkflowCheckpointItemStep,
  WorkflowItemDecision,
  WorkflowPreviousRun,
  WorkflowListItem,
  WorkflowSchedule,
  WorkflowScheduleCreateOptions,
  WorkflowScheduleListOptions,
  WorkflowScheduleStatus,
  WorkflowScheduleTrigger,
  WorkflowScheduleUpdateOptions,
  WorkflowCadence,
  WorkflowMissedPolicy,
  WorkflowRunTier,
  WorkflowShareOptions,
  WorkflowStep,
  WorkflowStepMode,
  WorkflowStepSettings,
  WorkflowUploadOptions,
  WorkflowUploadSignOptions,
  WorkflowLayoutOptions,
  WorkflowWaitOptions,
  WorkflowRunStatus,
  WorkflowStepStatus,
  WorkflowVerifyStep,
  WorkflowVerifyTier,
} from "./types";
