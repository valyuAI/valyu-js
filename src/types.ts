export type SearchType = "web" | "proprietary" | "all" | "news";
export type FeedbackSentiment = "very good" | "good" | "bad" | "very bad";
export type DataType = "structured" | "unstructured";

export interface ValyuOptions {
  /**
   * Timeout in milliseconds for DeepResearch, batch and workflow requests
   * (default: 120000). A stalled connection fails instead of hanging, and
   * status polls retry it. Set 0 to disable.
   */
  timeout?: number;
  /**
   * How many times to automatically retry search(), contents(), answer(),
   * deepresearch.create(), batch.create() and batch.addTasks() when the API
   * responds 429 (default: 2). A 429 means the request was never accepted,
   * so retrying it is always safe. Each retry waits for the server's
   * retry_after/Retry-After, capped at 60 seconds. Set 0 to disable.
   */
  maxRateLimitRetries?: number;
}

/**
 * Structured detail from a 429 rate-limit response, carried on the
 * `rateLimit` field of a failed search/contents/answer/DeepResearch/batch
 * response, and on a thrown RateLimitError once retries are exhausted.
 *
 * `plan`, `limit`, `upgradeUrl` and `contactUrl` are only present on newer
 * API responses - an older server's generic 429 body leaves them undefined.
 */
export interface RateLimitDetail {
  /** Seconds to wait before retrying: the body's retry_after, else the Retry-After header. */
  retryAfter: number;
  /** The caller's current plan name. */
  plan?: string;
  limit?: {
    endpoint: string;
    requestsPerSecond: number;
  };
  /** Self-serve upgrade link, for a plan with a next tier to offer. */
  upgradeUrl?: string;
  /** Sales contact link, for a plan with no self-serve upgrade (e.g. enterprise). */
  contactUrl?: string;
}

/**
 * A non-fatal notice the API attaches to search, answer and DeepResearch
 * responses, e.g. datasets skipped because the plan doesn't include them.
 * `type` is an open set: new values can appear at any time.
 */
export interface ResponseWarning {
  type: string;
  message: string;
  detail?: Record<string, unknown> | null;
}

export type CountryCode =
  | "ALL"
  | "AR"
  | "AU"
  | "AT"
  | "BE"
  | "BR"
  | "CA"
  | "CL"
  | "DK"
  | "FI"
  | "FR"
  | "DE"
  | "HK"
  | "IN"
  | "ID"
  | "IT"
  | "JP"
  | "KR"
  | "MY"
  | "MX"
  | "NL"
  | "NZ"
  | "NO"
  | "CN"
  | "PL"
  | "PT"
  | "PH"
  | "RU"
  | "SA"
  | "ZA"
  | "ES"
  | "SE"
  | "CH"
  | "TW"
  | "TR"
  | "GB"
  | "US";

export type ResponseLength = "short" | "medium" | "large" | "max" | number;

// Per-request point-in-time strictness for a historicalCache (backtest) request.
export type HistoricalCacheStrict = "off" | "prefer" | "only";

export type ScopePolicy = "advisory" | "strict";
export type HlsCoverage = "hls" | "increased_coverage";

/** A passage from a DeepResearch source that supports a citation. */
export interface DeepResearchSourceLocation {
  excerpt: string; // The exact passage from the source
  page?: number; // Page number in the source document, when known
  piece?: number; // Which part of a long document the passage comes from, when it was read in parts
}

/**
 * Receipt for a `scopePolicy: "strict"` search. It shows which datasets were
 * dispatched and which returned rows. It does not certify full coverage.
 */
export interface SourceScope {
  policy: "strict";
  allowed_dataset_ids?: string[];
  selected_dataset_ids?: string[];
  completed_dataset_ids?: string[];
  returned_dataset_ids?: string[];
  omitted_dataset_ids?: string[];
  selection_basis?: string;
  coverage?: string;
  exhaustive?: boolean;
  errors?: { code?: string; [key: string]: any }[];
}

export interface SearchResult {
  title: string;
  url: string;
  content: string | object | any[]; // Can be string, object, or array for structured data
  description?: string;
  source: string;
  source_type?: string; // "website", "data", "forum"
  data_type?: DataType;
  date?: string;
  crawl_date?: string; // When the page was crawled (web results), ISO 8601
  length: number;
  price: number;
  relevance_score?: number;
  publication_date?: string;
  id?: string;
  image_url?: Record<string, string>;
  abstract?: string;
  doi?: string;
  citation?: string;
  citation_count?: number;
  authors?: string[];
  references?: string;
  metadata?: Record<string, any>;
}

export interface SearchOptions {
  searchType?: SearchType;
  maxNumResults?: number;
  maxPrice?: number;
  isToolCall?: boolean;
  relevanceThreshold?: number;
  includedSources?: string[];
  excludeSources?: string[];
  excludedSources?: string[]; // Alias of excludeSources, matching Answer and DeepResearch. excludeSources wins if both are set
  sourceBiases?: Record<string, number>;
  /** @deprecated Use `instructions` instead. The API falls back to this only when `instructions` is not set. */
  category?: string;
  scopePolicy?: ScopePolicy; // "advisory" (API default) guides source selection. "strict" searches exactly the datasets in includedSources
  hlsCoverage?: HlsCoverage; // Wiley Health & Life Sciences coverage. "hls" (API default) is licensed Wiley content only. "increased_coverage" blends it with open-access biomedical literature
  startDate?: string;
  endDate?: string;
  historicalCache?: boolean; // When true and a date range is set, return the newest cached snapshot inside the range instead of the latest crawl
  historicalCacheStrict?: HistoricalCacheStrict; // Point-in-time strictness for a historicalCache search. "only" serves ONLY content provably captured at or before endDate, dropping a result rather than falling back to a live crawl (use for strict backtests); "prefer" (API default) falls back to a live crawl so the query is never empty; "off" disables the guarantee. No-op without historicalCache=true
  includeAbstracts?: boolean; // Search PubMed's complete abstract corpus instead of full-text papers
  includeImageLinks?: boolean; // When false, image markdown ![alt](url) in result content becomes [Image: alt] (URL removed, alt text kept); images with no alt text are removed. Default true keeps image links. Sent only when false
  countryCode?: CountryCode;
  responseLength?: ResponseLength;
  fastMode?: boolean;
  urlOnly?: boolean;
  instructions?: string;
}

export interface SearchResponse {
  success: boolean;
  error?: string;
  /** Present when `error` was caused by a 429. */
  rateLimit?: RateLimitDetail;
  tx_id: string | null;
  query: string;
  results: SearchResult[];
  results_by_source: {
    web: number;
    proprietary: number;
  };
  total_deduction_dollars: number;
  total_characters: number;
  warnings?: ResponseWarning[];
  source_scope?: SourceScope; // Present only for scopePolicy "strict" requests
}

export interface FeedbackResponse {
  success: boolean;
  error?: string;
}

// Contents API Types
export type CacheState = "hit" | "miss" | "stale";
export type ExtractEffort = "normal" | "high" | "auto";
export type ContentResponseLength =
  | "short"
  | "medium"
  | "large"
  | "max"
  | number;

export interface ContentsOptions {
  summary?: boolean | string | object;
  extractEffort?: ExtractEffort;
  responseLength?: ContentResponseLength;
  maxPriceDollars?: number;
  screenshot?: boolean;
  async?: boolean;
  webhookUrl?: string;
  startDate?: string; // ISO date format (YYYY-MM-DD), inclusive
  endDate?: string; // ISO date format (YYYY-MM-DD), inclusive
  historicalCache?: boolean; // When true and a date range is set, return the newest cached snapshot inside the range instead of the latest crawl
  historicalCacheStrict?: HistoricalCacheStrict; // Point-in-time strictness for a historicalCache search. "only" serves ONLY content provably captured at or before endDate, dropping a result rather than falling back to a live crawl (use for strict backtests); "prefer" (API default) falls back to a live crawl so the query is never empty; "off" disables the guarantee. No-op without historicalCache=true
  includeImageLinks?: boolean; // When false, image markdown ![alt](url) in result content becomes [Image: alt] (URL removed, alt text kept); images with no alt text are removed. Default true keeps image links. Sent only when false
  maxAge?: number; // Oldest cached copy of a page, in seconds, that you accept. 0 forces a live crawl. Integer from 0 to 2592000 (30 days). Omit for the default cache policy. Cannot be combined with historicalCache. Also works with async jobs
}

// ContentResult - discriminated union (success | failed)
export interface ContentResultBase {
  url: string;
  status: "success" | "failed" | "not_found";
}

export interface ContentResultSuccess extends ContentResultBase {
  status: "success";
  title: string;
  content: string | number;
  length: number;
  source: string;
  price?: number;
  description?: string;
  summary?: string | object;
  summary_success?: boolean;
  data_type?: string;
  image_url?: Record<string, string>;
  screenshot_url?: string | null;
  source_type?: string;
  publication_date?: string;
  citation?: string;
  id?: string; // The URL for web pages, or the paper id / DOI for academic papers
  doi?: string; // Academic papers served from the processed index
  authors?: string[]; // Academic papers served from the processed index
  citation_count?: number; // Academic papers served from the processed index
  structured_metadata?: Record<string, any>; // Only present when data_type is "structured"
  cache_state?: CacheState; // "miss": crawled for this request. "hit": a fresh cached copy. "stale": a cached copy older than 5 minutes, served while it refreshes (only when maxAge is omitted)
  crawled_at?: string | null; // ISO 8601 capture time of the page copy. null when there is no page copy to date, for example a paper served from the index
  http_status?: number; // 404 when the page returned 404 but its body is a real page. Not set for a normal page
  final_url?: string; // The page the request ended on, when it redirected to a different page. Not set when there was no redirect
}

export interface ContentResultFailed extends ContentResultBase {
  status: "failed" | "not_found"; // "not_found": the page returned 404
  error: string;
}

export type ContentResult = ContentResultSuccess | ContentResultFailed;

export type ContentsJobStatus =
  | "pending"
  | "processing"
  | "completed"
  | "partial"
  | "failed";

export interface ContentsJobWaitOptions {
  pollInterval?: number;
  maxWaitTime?: number;
  onProgress?: (status: ContentsJobResponse) => void;
}

export interface ContentsJobResponse {
  success: boolean;
  jobId: string;
  status: ContentsJobStatus;
  urlsTotal: number;
  urlsProcessed: number;
  urlsFailed: number;
  createdAt: number;
  updatedAt: number;
  currentBatch?: number;
  totalBatches?: number;
  results?: ContentResult[];
  actualCostDollars?: number;
  error?: string;
  webhookSecret?: string;
}

export interface ContentsAsyncJobResponse {
  success: boolean;
  jobId: string;
  status: "pending";
  urlsTotal: number;
  pollUrl?: string;
  webhookSecret?: string;
  txId: string;
}

export interface ContentsResponse {
  success: boolean;
  error?: string | null;
  /** Present when `error` was caused by a 429. */
  rateLimit?: RateLimitDetail;
  tx_id?: string;
  urls_requested?: number;
  urls_processed?: number;
  urls_failed?: number;
  results?: ContentResult[];
  total_cost_dollars?: number;
  total_characters?: number;
  isProvisioning?: boolean;
}

// Answer API Types
/** @deprecated The Answer API stops working on 2026-12-17. Use DeepResearch with mode: 'instant' or search(). Migration guide: https://docs.valyu.ai/api-reference/endpoint/answer#migrate-from-answer */
export interface AnswerOptions {
  structuredOutput?: Record<string, any>;
  systemInstructions?: string;
  searchType?: SearchType;
  dataMaxPrice?: number;
  countryCode?: CountryCode;
  includedSources?: string[];
  excludedSources?: string[];
  startDate?: string;
  endDate?: string;
  fastMode?: boolean;
  streaming?: boolean; // Default: false - when true, returns AsyncGenerator
}

export interface SearchMetadata {
  tx_ids: string[];
  number_of_results: number;
  total_characters: number;
}

export interface AIUsage {
  input_tokens: number;
  output_tokens: number;
}

export interface Cost {
  total_deduction_dollars: number;
  search_deduction_dollars: number;
  contents_deduction_dollars?: number;
  ai_deduction_dollars: number;
}

export interface ExtractionMetadata {
  urls_requested: number;
  urls_processed: number;
  urls_failed: number;
  total_characters: number;
  response_length: string;
  extract_effort: string;
}

/** @deprecated The Answer API stops working on 2026-12-17. Use DeepResearch with mode: 'instant' or search(). Migration guide: https://docs.valyu.ai/api-reference/endpoint/answer#migrate-from-answer */
export interface AnswerSearchResult {
  title: string;
  url: string;
  content: string | object | any[];
  description?: string;
  source: string;
  source_type?: string;
  data_type?: DataType;
  date?: string;
  length: number;
  relevance_score?: number;
  image_url?: Record<string, string>;
  abstract?: string;
}

/** @deprecated The Answer API stops working on 2026-12-17. Use DeepResearch with mode: 'instant' or search(). Migration guide: https://docs.valyu.ai/api-reference/endpoint/answer#migrate-from-answer */
export interface AnswerSuccessResponse {
  success: true;
  tx_id: string;
  original_query: string;
  contents: string | Record<string, any>;
  search_results: AnswerSearchResult[];
  search_metadata: SearchMetadata;
  ai_usage: AIUsage;
  cost: Cost;
  extraction_metadata?: ExtractionMetadata;
  warnings?: ResponseWarning[];
}

/** @deprecated The Answer API stops working on 2026-12-17. Use DeepResearch with mode: 'instant' or search(). Migration guide: https://docs.valyu.ai/api-reference/endpoint/answer#migrate-from-answer */
export interface AnswerErrorResponse {
  success: false;
  error: string;
  /** Present when `error` was caused by a 429. */
  rateLimit?: RateLimitDetail;
}

/** @deprecated The Answer API stops working on 2026-12-17. Use DeepResearch with mode: 'instant' or search(). Migration guide: https://docs.valyu.ai/api-reference/endpoint/answer#migrate-from-answer */
export type AnswerResponse = AnswerSuccessResponse | AnswerErrorResponse;

// Streaming Types for Answer API
/** @deprecated The Answer API stops working on 2026-12-17. Use DeepResearch with mode: 'instant' or search(). Migration guide: https://docs.valyu.ai/api-reference/endpoint/answer#migrate-from-answer */
export type AnswerStreamChunkType =
  | "search_results"
  | "content"
  | "metadata"
  | "done"
  | "error";

/** @deprecated The Answer API stops working on 2026-12-17. Use DeepResearch with mode: 'instant' or search(). Migration guide: https://docs.valyu.ai/api-reference/endpoint/answer#migrate-from-answer */
export interface AnswerStreamChunk {
  type: AnswerStreamChunkType;

  // For type="search_results"
  search_results?: AnswerSearchResult[];

  // For type="content"
  content?: string;
  finish_reason?: string;

  // For type="metadata"
  tx_id?: string;
  original_query?: string;
  contents?: string | Record<string, any>;
  search_metadata?: SearchMetadata;
  ai_usage?: AIUsage;
  cost?: Cost;
  extraction_metadata?: ExtractionMetadata;
  warnings?: ResponseWarning[];

  // For type="error"
  error?: string;
}

// DeepResearch API Types
export interface AlertEmailConfig {
  email: string;
  custom_url?: string; // Must contain {id} placeholder, replaced with deepresearch task ID
}

/**
 * DeepResearch mode, from quickest to most thorough: "instant", "fast",
 * "standard", "heavy", "max".
 *
 * "instant" returns a short cited answer, typically in under 30 seconds. Human-in-the-loop
 * checkpoints (`hitl`) do not run in instant mode, and a batch cannot use it.
 */
export type DeepResearchMode =
  | "instant"
  | "fast"
  | "standard"
  /** @deprecated Use "standard" instead. The SDK sends "standard" in place of "lite". */
  | "lite"
  | "heavy"
  | "max";

/** Modes a batch accepts: every DeepResearch mode except "instant". */
export type DeepResearchBatchMode = Exclude<DeepResearchMode, "instant">;
export type DeepResearchStatus =
  | "queued"
  | "running"
  | "awaiting_input"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled";
export type DeepResearchOutputFormat =
  | "markdown"
  | "pdf"
  | "toon"
  | "structured_report"
  | Record<string, any>;
export type DeepResearchOutputType = "markdown" | "json" | "toon";

/**
 * A union of known string values that also accepts any other string, so a value
 * added by the API later never breaks type checks. Editor autocomplete still
 * lists the known values.
 */
export type OpenString<T extends string> = T | (string & {});

/** A mode as reported in a response. Known modes plus any string the API may add. */
export type DeepResearchModeValue = OpenString<DeepResearchMode>;
/** A task status as reported in a response. Known statuses plus any other string. */
export type DeepResearchStatusValue = OpenString<DeepResearchStatus>;
/** An output format as reported in a response: a name or a structured format object. */
export type DeepResearchOutputFormatValue = string | Record<string, unknown>;
export type KnownImageType = "chart" | "ai_generated" | "screenshot" | "attachment";
export type ImageType = OpenString<KnownImageType>;
export type KnownChartType =
  | "line"
  | "bar"
  | "area"
  | "pie"
  | "doughnut"
  | "radar"
  | "scatter"
  | "horizontalBar"
  | "heatmap"
  | "boxplot"
  | "stackedBar"
  | "stackedArea"
  | "histogram"
  | "waterfall"
  | "timeline"
  | "bubble";
export type ChartType = OpenString<KnownChartType>;
/** Chart kinds: the chart types plus "stacked" and "slope". Unknown strings are accepted. */
export type ChartKind = OpenString<KnownChartType | "stacked" | "slope">;

export interface FileAttachment {
  data: string;
  filename: string;
  mediaType: string;
  /** Context about the file (max 50,000 characters; 100,000 combined across all files). */
  context?: string;
}

/**
 * Cover art for one report. Replaces the brand kit's cover art on the report
 * PDF and PDF deliverable, and works without a kit. Send exactly one of `data`
 * or `url`. PNG or JPEG, at most 2 MB, 800 px or more on the short side. A
 * picture that cannot be used never fails the task: the kit's cover art (or the
 * standard cover) is used and the response `warnings` include `cover_art_not_used`.
 */
export interface CoverArt {
  /** "image" (photo or illustration, default) or "pattern" (brand graphic, shown more quietly). */
  kind?: "image" | "pattern";
  /** Base64 string or data URL of the picture. */
  data?: string;
  /** Public https URL of the picture, fetched when the report is rendered. */
  url?: string;
  filename?: string;
  /** "image/png" or "image/jpeg". */
  mediaType?: string;
}

export interface MCPServerConfig {
  url: string;
  name?: string;
  toolPrefix?: string;
  auth?: {
    type: "bearer" | "header" | "none";
    token?: string;
    headers?: Record<string, string>;
  };
  allowedTools?: string[];
}

export type KnownDeliverableType = "csv" | "xlsx" | "pptx" | "docx" | "pdf" | "html" | "json";
/** Deliverable file type. Unknown strings are accepted in responses. */
export type DeliverableType = OpenString<KnownDeliverableType>;
export type KnownDeliverableStatus = "completed" | "failed" | "pending";
/** Deliverable status. Unknown strings are accepted in responses. */
export type DeliverableStatus = OpenString<KnownDeliverableStatus>;

export interface Deliverable {
  type: KnownDeliverableType;
  description: string;
  columns?: string[];
  includeHeaders?: boolean;
  sheetName?: string;
  slides?: number;
  template?: string;
  /**
   * JSON Schema the produced file must validate against. Applies to
   * `type: "json"` only; the API ignores it (with a warning) on other types.
   * Draft 2020-12 by default, draft-07 when the schema has a `$schema` header.
   * Sent to the API unchanged, so keys such as `additionalProperties` and
   * `$defs` are not rewritten. The API returns 400 DELIVERABLE_SCHEMA_INVALID
   * for a schema that is not an object, is empty, is over 20,000 characters,
   * uses an external `$ref`, or has a regex `pattern` with lookahead or
   * backreferences.
   *
   * Without a schema, the file has this shape:
   * `{title, as_of, summary, key_findings: [{finding, citations}],
   * tables: [{title, columns, rows}], sources: [{n, title, url}]}`.
   */
  schema?: Record<string, unknown>;
}

export interface DeliverableResult {
  id: string;
  request: string;
  type: DeliverableType;
  status: DeliverableStatus;
  title: string;
  description?: string;
  url: string;
  row_count?: number;
  column_count?: number;
  error?: string;
  created_at?: number;
  // Additional fields, beside the ones above.
  filename?: string;
  bytes?: number;
  attempts?: number;
  summary?: Record<string, any>;
}

export interface DeepResearchSearchConfig {
  searchType?: "all" | "web" | "proprietary";
  includedSources?: string[];
  excludedSources?: string[];
  sourceBiases?: Record<string, number>;
  startDate?: string; // Inclusive start bound. Bare date (YYYY-MM-DD) or full ISO-8601 datetime; a datetime with any time component requires historicalCache=true, else HTTP 400
  endDate?: string; // Inclusive end bound. Bare date (YYYY-MM-DD) or full ISO-8601 datetime; a datetime with any time component requires historicalCache=true, else HTTP 400
  historicalCache?: boolean; // When true and a date range is set, searches return the newest cached snapshot inside the range (leak-safe as-of backtest) instead of the latest crawl. Also required to pass any sub-day timestamp on startDate/endDate. No-op without a date range. User-set only; locked for the whole research run (the agent cannot toggle it)
  historicalCacheStrict?: HistoricalCacheStrict; // Point-in-time strictness for a historicalCache search. "only" serves ONLY content provably captured at or before endDate, dropping a result rather than falling back to a live crawl (use for strict backtests); "prefer" (API default) falls back to a live crawl so the query is never empty; "off" disables the guarantee. No-op without historicalCache=true
  referenceDate?: string; // Pins the run to this date for backtests. Takes precedence over endDate. YYYY-MM-DD or ISO-8601 datetime; dates before 2026 return HTTP 400
  /** @deprecated Not part of the documented DeepResearch search config. */
  category?: string;
  countryCode?: CountryCode; // Country code for location-filtered searches
}

/**
 * Per-tool configuration with optional call limit.
 *
 * max_calls can only be lowered, not raised above the system default.
 * Setting max_calls to 0 effectively disables the tool.
 */
export interface ToolConfig {
  enabled?: boolean;
  max_calls?: number;
}

/** Spend cap for Ultrasearch, in US dollars. Must be a finite number above 0. */
export interface UltrasearchConfig {
  max_usd: number;
}

export interface DeepResearchTools {
  code_execution?: boolean | ToolConfig;
  screenshots?: boolean | ToolConfig;
  browser_use?: boolean | ToolConfig;
  /** Enable chart/graph generation embedded in the final report (free, unlimited) */
  charts?: boolean | ToolConfig;
  // Newer tool names, resolved beside the legacy names above. read/analyse succeed
  // urls/code_execution, browse succeeds browser_use, screenshot is the singular name for
  // screenshots.
  x_search?: boolean | ToolConfig;
  read?: boolean | ToolConfig;
  analyse?: boolean | ToolConfig;
  browse?: boolean | ToolConfig;
  screenshot?: boolean | ToolConfig;
  /**
   * Ultrasearch, available in "heavy" and "max" modes only. `true` enables it with the default
   * spend cap. `{ max_usd }` sets the cap in US dollars (a number above 0). `false` or omitted
   * leaves it off. Its charges appear as ordinary lines in `cost_breakdown.tools` and
   * `cost_breakdown.datasets`. Not available on a task with a historical date bound
   * (`search.historicalCache` with an end date).
   */
  ultrasearch?: boolean | UltrasearchConfig;
}

export interface DeepResearchCreateOptions {
  query?: string; // Research query or task description
  input?: string; // Deprecated: use query instead
  mode?: DeepResearchMode; // Preferred field name
  /** @deprecated Use `mode`. The SDK sends this value as `mode`. */
  model?: DeepResearchMode;
  outputFormats?: DeepResearchOutputFormat[];
  /** Skills to enable for this task, for example `["forecasting"]`. */
  skills?: string[];
  strategy?: string; // Deprecated: use researchStrategy instead
  researchStrategy?: string; // Natural language strategy to guide the research phase. Combined length of researchStrategy (or legacy strategy) and reportFormat must not exceed 15,000 characters.
  reportFormat?: string; // Natural language instructions for output format (highest priority). Combined length of researchStrategy (or legacy strategy) and reportFormat must not exceed 15,000 characters.
  search?: DeepResearchSearchConfig;
  urls?: string[];
  files?: FileAttachment[];
  deliverables?: (string | Deliverable)[];
  mcpServers?: MCPServerConfig[];
  /** @deprecated Use tools.code_execution instead */
  codeExecution?: boolean;
  tools?: DeepResearchTools;
  previousReports?: string[];
  webhookUrl?: string;
  alertEmail?: string | AlertEmailConfig; // Email or { email, custom_url } with {id} placeholder
  /** Brand collection (kit) ID. Pass "none" to opt out of your organization's default kit. */
  brandCollectionId?: string;
  /** Cover art for this report, replacing the brand kit's cover art on the report PDF and PDF deliverable. */
  coverArt?: CoverArt;
  metadata?: Record<string, string | number | boolean>;
  hitl?: HitlConfig; // Human-in-the-loop configuration (not available for batch or instant mode)
  // Workflow slug to run - the template supplies query/strategy/format. Mutually
  // exclusive with query/input/researchStrategy/reportFormat. Every other option
  // here still applies to a workflow run and overrides the template's value,
  // except tools, which is merged with it.
  workflowId?: string;
  // Values for the workflow's variables. Keys must match the workflow's declared
  // variables - read them from workflows.get(slug).workflow.variables, since they
  // differ per workflow.
  workflowParams?: Record<string, any>;
  workflowVersion?: number; // Specific workflow version to run (defaults to current)
}

// Human-in-the-Loop (HITL) Types
export interface HitlConfig {
  planningQuestions?: boolean; // Pause before research to ask clarifying questions
  planReview?: boolean; // Pause after planning for user to review the research plan
  sourceReview?: boolean; // Pause after research for user to filter sources by domain
  outlineReview?: boolean; // Pause after source review for user to review the report outline
}

export type InteractionType =
  | "planning_questions"
  | "plan_review"
  | "source_review"
  | "outline_review";

export interface Interaction {
  interaction_id: string; // Use this when responding
  type: InteractionType;
  data: Record<string, any>; // Checkpoint-specific data
  created_at: number; // Unix timestamp (ms)
  timeout_ms: number; // Timeout duration in ms
  expected_response?: Record<string, any>; // Schema hint for the response shape
}

export interface InteractionHistoryEntry {
  interaction_id: string;
  type: InteractionType;
  created_at: number; // When the checkpoint fired (ms)
  responded_at?: number; // When the user responded (ms) - absent if timed out
  auto_continued: boolean; // true = timed out, false = user responded
  response?: Record<string, any>; // The user's response - absent if timed out
}

export interface Progress {
  current_step: number;
  total_steps: number;
}

export interface ChartDataPoint {
  x: string | number;
  y: number;
  y2?: number;
  z?: number;
  values?: number[];
}

export interface ChartDataSeries {
  name: string;
  data: ChartDataPoint[];
  line_style?: "solid" | "dashed" | "dotted";
}

export interface ImageMetadata {
  image_id: string;
  image_type: ImageType;
  title?: string;
  description?: string;
  image_url: string;
  created_at?: number; // Epoch milliseconds
  chart_type?: ChartType;
  /** The API's own chart kind, kept beside chart_type even when chart_type holds the value
   * mapped onto one of the 16 legacy types (e.g. "stacked" -> "stackedBar"). */
  chart_kind?: ChartKind;
  x_axis_label?: string;
  y_axis_label?: string;
  data_series?: ChartDataSeries[];
  // Screenshot-only fields
  source_url?: string;
  captured_at?: number;
}

export interface DeepResearchSource {
  title: string;
  url: string;
  snippet?: string;
  description?: string;
  source?: string;
  price?: number;
  id?: string;
  doi?: string;
  category?: string;
  word_count?: number;
  fragment?: string;
  // Dates and tier: additional fields.
  crawl_date?: string;
  updated_date?: string;
  tier?: number;
  tier_label?: string;
  locations?: DeepResearchSourceLocation[]; // Passages that support the citation. Present only when the source has them
}

export interface DeepResearchUsage {
  search_cost: number;
  contents_cost: number;
  ai_cost: number;
  compute_cost: number;
  total_cost: number;
}

/**
 * Itemized cost. The API can also send the v2 form: `base_usd`, `tools` (lines),
 * `datasets` as a list of lines instead of a number, `total_usd`, `base_credits`
 * and `total_credits`.
 */
export interface DeepResearchCostBreakdown {
  task: number;
  screenshots?: number;
  code_execution?: number;
  deliverables?: number;
  datasets?: number | Record<string, unknown>[];
  base_usd?: number;
  tools?: Record<string, unknown>[];
  total_usd?: number;
  base_credits?: number;
  total_credits?: number;
  x_search?: number;
  browse?: number;
  ocr?: number;
  urls?: number;
  other_tools?: number;
  /** Other cost lines the API may add. */
  [key: string]: number | Record<string, unknown>[] | undefined;
}

export interface DeepResearchCostDetailTool {
  item: string;
  label?: string;
  pricing?: string;
  unit?: string;
  units?: number;
  free_units?: number;
  billed_units?: number;
  unit_price_usd?: number;
  usd: number;
  credits?: number;
}

export interface DeepResearchCostDetailDataset {
  source: string;
  rows: number;
  usd: number;
  credits?: number;
}

/** Line-by-line cost detail for a task. */
export interface DeepResearchCostDetail {
  base_usd: number | null;
  tools: DeepResearchCostDetailTool[];
  datasets: DeepResearchCostDetailDataset[];
  total_usd: number | null;
  base_credits?: number;
  total_credits?: number;
}

/** One node of a structured_report's section tree. heading is null for the lead: the text
 * between the report's title and its first heading. */
export interface StructuredSection {
  heading: string | null;
  level: number;
  markdown: string;
  citations: number[];
  children?: StructuredSection[];
}

export interface StructuredTable {
  id: string;
  caption: string | null;
  columns: string[];
  rows: any[][];
  citations: number[];
}

export interface StructuredChart {
  title: string;
  image_url: string;
  data_table_ref: string | null;
}

export interface StructuredSourceRef {
  n: number;
  title: string;
  url: string | null;
}

/** output_formats: ["structured_report"]'s typed JSON tree. */
export interface StructuredReport {
  title: string | null;
  summary: string | null;
  sections: StructuredSection[];
  tables: StructuredTable[];
  charts: StructuredChart[];
  sources: StructuredSourceRef[];
  warnings: string[];
}

export interface DeepResearchCreateResponse {
  success: boolean;
  deepresearch_id?: string;
  status?: DeepResearchStatusValue;
  mode?: DeepResearchModeValue; // Filled from research_mode when the API omits it (instant tasks)
  model?: DeepResearchModeValue; // Deprecated: kept for backward compatibility
  research_mode?: DeepResearchModeValue; // Mode as reported by the API; set for instant tasks
  query?: string;
  title?: string;
  output_formats?: DeepResearchOutputFormatValue[];
  research_output_formats?: DeepResearchOutputFormatValue[];
  created_at?: string;
  metadata?: Record<string, string | number | boolean>;
  public?: boolean;
  webhook_secret?: string;
  message?: string;
  workflow?: WorkflowRunInfo; // Present when the task was created from a workflow
  warnings?: ResponseWarning[];
  ignored_fields?: string[];
  error?: string;
  error_message?: string;
  error_code?: string;
  /** Present when `error` was caused by a 429. */
  rateLimit?: RateLimitDetail;
}

export interface DeepResearchStatusResponse {
  success: boolean;
  deepresearch_id?: string;
  status?: DeepResearchStatusValue;
  query?: string;
  mode?: DeepResearchModeValue; // Filled from research_mode when the API omits it (instant tasks)
  research_mode?: DeepResearchModeValue; // Mode as reported by the API; set for instant tasks
  output_formats?: DeepResearchOutputFormatValue[];
  research_output_formats?: DeepResearchOutputFormatValue[]; // Output formats as reported by the API
  created_at?: string; // ISO 8601 timestamp string
  public?: boolean;
  progress?: Progress;
  messages?: any[];
  completed_at?: string; // ISO 8601 timestamp string
  output?: string | Record<string, any>;
  output_type?: DeepResearchOutputType;
  /** The markdown rendering beside a structured/json output (e.g. structured_report, which
   * answers output_type: "json" with output the typed tree below). */
  markdown?: string;
  /** The typed JSON tree for output_formats: ["structured_report"]. */
  structured_report?: StructuredReport;
  title?: string; // Auto-generated report title
  total_word_count?: number; // Total word count of the synthesised report
  pdf_url?: string;
  images?: ImageMetadata[];
  deliverables?: DeliverableResult[];
  pending_deliverables?: DeliverableResult[]; // Deliverables not finished yet (status "pending")
  sources?: DeepResearchSource[];
  cost?: number; // Total cost in dollars (preferred)
  cost_credits?: number; // The same amount in platform credits
  usage?: DeepResearchUsage; // Detailed cost breakdown (backward compatible)
  cost_breakdown?: DeepResearchCostBreakdown;  // Itemized cost breakdown
  cost_breakdown_credits?: DeepResearchCostBreakdown; // Same shape as cost_breakdown, in credits
  cost_detail?: DeepResearchCostDetail; // Line-by-line cost detail
  tools?: DeepResearchTools;  // Resolved tools configuration
  batch_id?: string; // Batch ID if task belongs to a batch
  batch_task_id?: string; // Batch task ID if task belongs to a batch
  /** The task's harness id (e.g. "default", "people", "forecasting"). */
  harness?: string;
  ignored_fields?: string[]; // Top-level request fields the server ignored
  hitl_config?: Record<string, boolean>; // HITL configuration (mirrors request hitl param)
  interaction?: Interaction; // Current HITL checkpoint (present when awaiting_input or paused)
  hitl_history?: InteractionHistoryEntry[]; // History of completed HITL checkpoints
  warnings?: ResponseWarning[];
  error?: string;
  error_message?: string; // User-facing sentence for error_code
  error_code?: string; // Machine-readable code for `error`
  // Report editing (completed tasks)
  editable?: boolean; // Whether report editing is available for this task
  version?: number; // Head version, or the version requested with status(taskId, { version })
  version_count?: number; // Number of versions the task has
  revised_at?: string | null; // ISO 8601 time of the latest applied edit or restore
  active_edit?: DeepResearchEditRecord | null; // The edit running on this task, if any
  is_latest?: boolean; // Set when a version was requested: whether it is the head
  // True when success=false because the status endpoint could not be reached
  // after retries (transient gateway/network failure). Retryable and distinct
  // from a failed task - the report may still be available.
  unreachable?: boolean;
}

/** The mode the server actually resolved to: research_mode when mode/model had to be left out
 * for an SDK that cannot type it (e.g. "instant"), else mode or model. */
export function effectiveMode(r: {
  research_mode?: DeepResearchModeValue;
  mode?: DeepResearchModeValue;
  model?: DeepResearchModeValue;
}): DeepResearchModeValue | undefined {
  return r.research_mode ?? r.mode ?? r.model;
}

/** The output formats the server actually resolved to, mirroring effectiveMode(). */
export function effectiveOutputFormats(r: {
  research_output_formats?: DeepResearchOutputFormatValue[];
  output_formats?: DeepResearchOutputFormatValue[];
}): DeepResearchOutputFormatValue[] | undefined {
  return r.research_output_formats ?? r.output_formats;
}

/**
 * The itemized bill, wherever it was sent: the separate cost_detail field, or
 * cost_breakdown itself when that field already holds the itemized bill (base_usd/tools/
 * total_usd set, with no separate cost_detail).
 */
export function effectiveCostDetail(r: {
  cost_detail?: DeepResearchCostDetail;
  cost_breakdown?: DeepResearchCostBreakdown;
}): DeepResearchCostDetail | undefined {
  if (r.cost_detail) return r.cost_detail;
  const cb = r.cost_breakdown;
  if (!cb || cb.base_usd === undefined) return undefined;
  return {
    base_usd: cb.base_usd,
    tools: (cb.tools ?? []) as unknown as DeepResearchCostDetail["tools"],
    datasets: (Array.isArray(cb.datasets) ? cb.datasets : []) as unknown as DeepResearchCostDetail["datasets"],
    total_usd: cb.total_usd ?? null,
    base_credits: cb.base_credits,
    total_credits: cb.total_credits,
  };
}

export interface DeepResearchTaskListItem {
  deepresearch_id: string;
  query: string; // Research query
  input?: string; // Deprecated: use query instead
  title?: string; // Auto-generated report title
  status: DeepResearchStatus;
  created_at: number;
  public?: boolean;
}

export interface DeepResearchListResponse {
  success: boolean;
  data?: DeepResearchTaskListItem[];
  error?: string;
}

export interface DeepResearchUpdateResponse {
  success: boolean;
  message?: string;
  deepresearch_id?: string;
  error?: string;
  error_message?: string;
  error_code?: string;
}

export interface DeepResearchCancelResponse {
  success: boolean;
  message?: string;
  deepresearch_id?: string;
  error?: string;
  error_message?: string;
  error_code?: string;
}

export interface DeepResearchDeleteResponse {
  success: boolean;
  message?: string;
  deepresearch_id?: string;
  error?: string;
  error_message?: string;
  error_code?: string;
}

export interface DeepResearchTogglePublicResponse {
  success: boolean;
  message?: string;
  deepresearch_id?: string;
  public?: boolean;
  error?: string;
}

export interface DeepResearchGetAssetsOptions {
  token?: string; // Asset access token (alternative to API key)
}

export interface DeepResearchGetAssetsResponse {
  success: boolean;
  data?: Buffer; // Binary asset data
  contentType?: string; // MIME type of the asset
  error?: string;
}

export interface DeepResearchRespondResponse {
  success: boolean;
  status?: string;
  deepresearch_id?: string;
  error?: string;
  error_message?: string;
  error_code?: string;
}

// DeepResearch report editing

export interface DeepResearchStatusOptions {
  /** Read this version of the report instead of the head (owner only). */
  version?: number;
}

/** What an edit changes: the written report (default) or one deliverable file. */
export type DeepResearchEditTarget =
  | { kind: "report" }
  | {
      kind: "deliverable";
      /** The deliverable's `id` from the task's `deliverables`, for example `"f_01"`. */
      deliverableId: string;
    };

/** Points an edit at a highlighted passage or a section of the report. */
export interface DeepResearchEditFocus {
  /** UTF-16 start offset into `output` of the base version. Give it with `endChar`. */
  startChar?: number;
  /** UTF-16 end offset, greater than `startChar`. */
  endChar?: number;
  /** The highlighted text (up to 20,000 characters). */
  text?: string;
  /** Text just before the passage, to tell repeated phrases apart (up to 2,000 characters). */
  prefix?: string;
  /** Text just after the passage (up to 2,000 characters). */
  suffix?: string;
  /** A section heading. On its own it focuses that whole section. */
  section?: string;
  /** `"prefer"` (default) guides the edit to the focus; `"strict"` rejects changes outside it. */
  scope?: "prefer" | "strict";
}

export interface DeepResearchEditOptions {
  /** The change to make, in plain language (1 to 4,000 characters). */
  instruction: string;
  target?: DeepResearchEditTarget;
  focus?: DeepResearchEditFocus;
  /** The version you read. A moved head returns 409 `edit.revision_conflict`. */
  baseVersion?: number;
  /** `"stable"` (default) keeps citation numbers; `"compact"` renumbers by first use. */
  citations?: "stable" | "compact";
  /**
   * Seconds (0 to 20) the API waits for the edit to finish before answering.
   * A finished edit comes back in full; otherwise `status` is `"running"`.
   */
  waitSeconds?: number;
  /** Sent as the `Idempotency-Key` header: a retry with the same key returns the same edit. */
  idempotencyKey?: string;
}

export interface WaitForEditOptions {
  /**
   * Milliseconds between polls. When not set, the edit's
   * `retry_after_seconds` is used (clamped to 1-30 seconds), else 5000.
   */
  pollInterval?: number;
  /** Milliseconds to wait before throwing "Maximum wait time exceeded" (default: 600000). */
  maxWaitTime?: number;
}

export type KnownDeepResearchEditStatus = "running" | "applied" | "declined" | "failed";
export type DeepResearchEditStatus = OpenString<KnownDeepResearchEditStatus>;

export type KnownDeepResearchEditDeclineCode =
  | "edit.rewrite_requested"
  | "edit.out_of_evidence"
  | "edit.contradictory"
  | "edit.unsafe_instruction"
  | "edit.not_applicable"
  | "edit.no_change";
export type DeepResearchEditDeclineCode = OpenString<KnownDeepResearchEditDeclineCode>;

export type KnownDeepResearchEditErrorCode =
  | "edit.invalid_request"
  | "edit.task_not_completed"
  | "edit.in_progress"
  | "edit.revision_conflict"
  | "edit.unsupported_task"
  | "focus.not_found"
  | "focus.ambiguous"
  | "edit.busy";
export type DeepResearchEditErrorCode = OpenString<KnownDeepResearchEditErrorCode>;

/** An edit target as the API reports it. */
export type DeepResearchEditTargetRecord =
  | { kind: "report" }
  | { kind: "deliverable"; deliverable_id: string };

/** An edit focus as the API reports it. */
export interface DeepResearchEditFocusRecord {
  start_char?: number;
  end_char?: number;
  text?: string;
  prefix?: string;
  suffix?: string;
  section?: string;
  scope?: "prefer" | "strict";
}

/** Why an edit finished with status `"declined"`. */
export interface DeepResearchEditDecline {
  code: DeepResearchEditDeclineCode;
  message: string;
  suggestion?: string | null;
}

/** Why an edit finished with status `"failed"`. */
export interface DeepResearchEditFailure {
  code?: string; // e.g. "edit.interrupted"
  message?: string;
  retryable?: boolean; // Whether submitting the edit again may succeed
}

export interface DeepResearchEditStats {
  replacements?: number;
  chars_changed?: number;
  citations_added?: number;
  [key: string]: unknown;
}

/** One edit of a DeepResearch report or deliverable, as the API reports it. */
export interface DeepResearchEditRecord {
  edit_id: string;
  deepresearch_id: string;
  status: DeepResearchEditStatus;
  target: DeepResearchEditTargetRecord;
  instruction?: string;
  base_version: number;
  version?: number | null; // The new version, when status is "applied"
  focus?: DeepResearchEditFocusRecord | null;
  created_at: string;
  completed_at?: string | null;
  retry_after_seconds?: number | null; // Suggested poll delay while running
  progress?: { step?: string } | null; // Current step while running
  summary?: string | null;
  changes?: Record<string, any>[];
  unapplied?: (string | Record<string, any>)[]; // Parts of the instruction not applied
  stats?: DeepResearchEditStats | null;
  warnings?: ResponseWarning[]; // e.g. deliverables_stale after a report edit
  decline?: DeepResearchEditDecline | null;
  error?: DeepResearchEditFailure | null;
  citations?: OpenString<"stable" | "compact"> | null;
  mode?: string | null;
  pdf_url?: string | null; // Re-rendered PDF for the new version
}

/** A candidate passage returned with 422 `focus.ambiguous`. */
export interface DeepResearchFocusCandidate {
  start_char: number;
  end_char: number;
  section?: string | null;
  prefix?: string;
  suffix?: string;
  [key: string]: unknown;
}

/** A failed edit, edits, versions or restore request. Nothing was changed. */
export interface DeepResearchEditErrorResponse {
  success: false;
  error: string;
  code?: DeepResearchEditErrorCode;
  httpStatus?: number;
  candidates?: DeepResearchFocusCandidate[]; // With focus.ambiguous
  active_edit_id?: string; // With edit.in_progress
  retry_after_seconds?: number; // With edit.busy
}

export type DeepResearchEditResponse =
  | ({ success: true } & DeepResearchEditRecord)
  | DeepResearchEditErrorResponse;

export type DeepResearchEditListResponse =
  | { success: true; deepresearch_id: string; edits: DeepResearchEditRecord[] }
  | DeepResearchEditErrorResponse;

export type KnownDeepResearchVersionKind = "original" | "edit" | "restore";

export interface DeepResearchVersion {
  version: number;
  kind: OpenString<KnownDeepResearchVersionKind>;
  target?: DeepResearchEditTargetRecord | null;
  created_at: string;
  edit_id?: string | null;
  instruction?: string | null;
  summary?: string | null;
  stats?: DeepResearchEditStats | null;
  is_head: boolean;
  pdf_url?: string | null;
  restored_from?: number | null; // The version a "restore" copied
}

export type DeepResearchVersionListResponse =
  | { success: true; deepresearch_id: string; head: number; versions: DeepResearchVersion[] }
  | DeepResearchEditErrorResponse;

export type DeepResearchRestoreVersionResponse =
  | { success: true; deepresearch_id?: string; version: number; restored_from: number }
  | DeepResearchEditErrorResponse;

export interface WaitOptions {
  /**
   * Milliseconds between polls. When not set, the server's Retry-After hint
   * is used (clamped to 1-30 seconds), else 5000.
   */
  pollInterval?: number;
  maxWaitTime?: number;
  /** Not called again for a poll the server answers 304 Not Modified. */
  onProgress?: (status: DeepResearchStatusResponse) => void;
  /**
   * Called once per HITL checkpoint. Return a response to answer it, or
   * null/undefined to leave it unanswered. A checkpoint is only offered again
   * if sending the response failed.
   */
  onInteraction?: (interaction: Interaction) => Promise<Record<string, any> | null | undefined> | Record<string, any> | null | undefined;
}

export interface StreamOptions {
  /**
   * Milliseconds to stream before giving up with "Maximum wait time
   * exceeded" via onError (default: 7200000, as for wait()).
   */
  maxWaitTime?: number;
}

export interface StreamCallback {
  onMessage?: (message: any) => void;
  onProgress?: (current: number, total: number) => void;
  onComplete?: (result: DeepResearchStatusResponse) => void;
  onError?: (error: Error) => void;
}

export interface ListOptions {
  limit?: number;
}

// Batch API Types
export type BatchStatus =
  | "open"
  | "processing"
  | "completed"
  | "completed_with_errors"
  | "cancelled";

export interface BatchCounts {
  total: number;
  queued: number;
  running: number;
  completed: number;
  failed: number;
  cancelled: number;
}

// BatchUsage interface removed - replaced by 'cost' field in DeepResearchBatch

export interface DeepResearchBatch {
  batch_id: string;
  status: BatchStatus;
  mode: DeepResearchMode; // Renamed from 'model' in responses
  /** See DeepResearchStatusResponse's research_mode: a batch made in a mode this field cannot
   * carry has the true value here. */
  research_mode?: DeepResearchMode;
  name?: string;
  output_formats?: DeepResearchOutputFormat[];
  research_output_formats?: DeepResearchOutputFormat[];
  search_params?: {
    search_type?: "all" | "web" | "proprietary";
    included_sources?: string[];
    excluded_sources?: string[];
    start_date?: string; // ISO date format (YYYY-MM-DD)
    end_date?: string; // ISO date format (YYYY-MM-DD)
    category?: string;
    country_code?: CountryCode; // Country code for location-filtered searches
  };
  created_at: string; // ISO 8601 date-time string
  completed_at?: string; // ISO 8601 date-time string
  counts: BatchCounts;
  cost: number; // Replaces 'usage' object
  webhook_secret?: string; // Only returned on batch creation
  metadata?: Record<string, string | number | boolean>;
  warnings?: (string | ResponseWarning)[];
  // Additional fields.
  results_ready?: boolean;
  tasks?: BatchTaskCreated[];
  // Removed: updated_at, usage
}

export interface CreateBatchOptions {
  name?: string;
  mode?: DeepResearchBatchMode; // "instant" is not available for batches
  /** @deprecated Use `mode`. The SDK sends this value as `mode`. */
  model?: DeepResearchBatchMode;
  outputFormats?: DeepResearchOutputFormat[];
  search?: DeepResearchSearchConfig;
  webhookUrl?: string;
  metadata?: Record<string, string | number | boolean>;
  /** Tasks to create the batch with. Optional: without it the server opens an empty batch, and
   * you add tasks with batch.addTasks(). */
  tasks?: BatchTaskInput[];
}

export interface BatchTaskInput {
  id?: string; // Custom task identifier (for tracking)
  query?: string; // Research query or task description
  input?: string; // Deprecated: use query instead
  strategy?: string; // Deprecated: use researchStrategy instead
  researchStrategy?: string; // Natural language strategy to guide the research phase
  reportFormat?: string; // Natural language instructions for output format (highest priority)
  urls?: string[]; // Array of URLs to extract content from
  metadata?: Record<string, string | number | boolean>; // Custom metadata
  // Note: Tasks inherit model, output_formats, and search_params from batch
  // Tasks cannot override: model, output_formats, search_params
  // Tasks cannot use: deliverables, files, mcp_servers, code_execution, previous_reports, brand_collection_id, alert_email
}

export interface AddBatchTasksOptions {
  tasks: BatchTaskInput[];
}

export interface CreateBatchResponse {
  success: boolean;
  batch_id?: string;
  status?: BatchStatus;
  mode?: DeepResearchMode; // Renamed from 'model' in responses
  name?: string;
  output_formats?: DeepResearchOutputFormat[];
  search_params?: {
    search_type?: "all" | "web" | "proprietary";
    included_sources?: string[];
    excluded_sources?: string[];
    start_date?: string; // ISO date format (YYYY-MM-DD)
    end_date?: string; // ISO date format (YYYY-MM-DD)
    category?: string;
    country_code?: CountryCode; // Country code for location-filtered searches
  };
  created_at?: string; // ISO 8601 date-time string
  completed_at?: string; // ISO 8601 date-time string
  counts?: BatchCounts;
  cost?: number; // Replaces 'usage' object
  webhook_secret?: string; // Only returned on batch creation
  message?: string; // e.g. a DeepResearch concurrency-queue notice
  error?: string;
  /** Present when `error` was caused by a 429. */
  rateLimit?: RateLimitDetail;
}

export interface BatchStatusResponse {
  success: boolean;
  batch?: DeepResearchBatch;
  error?: string;
}

export interface BatchTaskCreated {
  task_id?: string;
  deepresearch_id: string;
  status: string;
}

export interface AddBatchTasksResponse {
  success: boolean;
  batch_id?: string;
  added?: number; // Number of tasks added
  tasks?: BatchTaskCreated[]; // Array of created tasks
  counts?: BatchCounts; // Updated batch counts
  message?: string; // e.g. a DeepResearch concurrency-queue notice
  error?: string;
  /** Present when `error` was caused by a 429. */
  rateLimit?: RateLimitDetail;
}

export interface BatchTaskListItem {
  deepresearch_id: string;
  task_id?: string;
  query: string; // Always use query in responses
  status: DeepResearchStatus;
  created_at: string; // ISO string
  completed_at?: string; // ISO string (optional)
  // Included when include_output=true
  output_type?: string;
  output?: string | Record<string, any>;
  sources?: any[];
  images?: any[];
  pdf_url?: string;
  deliverables?: any;
  error?: string;
  cost?: number;
}

export interface BatchPagination {
  count: number;
  last_key?: string;
  has_more: boolean;
}

export interface ListBatchTasksOptions {
  status?: DeepResearchStatus; // Filter by status
  limit?: number; // Maximum number of tasks to return
  lastKey?: string; // Pagination token from previous response
  includeOutput?: boolean; // Include full output and sources (default: false)
}

export interface ListBatchTasksResponse {
  success: boolean;
  batch_id?: string;
  tasks?: BatchTaskListItem[];
  pagination?: BatchPagination;
  error?: string;
}

export interface CancelBatchResponse {
  success: boolean;
  batch_id?: string;
  status?: BatchStatus; // Always "cancelled" when successful
  cancelled_count?: number; // Number of tasks cancelled
  message?: string; // Optional status message
  error?: string;
}

export interface ListBatchesOptions {
  limit?: number; // Maximum number of batches to return
}

export interface ListBatchesResponse {
  success: boolean;
  batches?: DeepResearchBatch[];
  error?: string;
}

export interface BatchWaitOptions {
  pollInterval?: number;
  maxWaitTime?: number;
  onProgress?: (batch: DeepResearchBatch) => void;
}

// Datasources API Types
export type DatasourceCategoryId =
  | "research"
  | "healthcare"
  | "patents"
  | "markets"
  | "company"
  | "economic"
  | "predictions"
  | "transportation"
  | "legal"
  | "politics";

export type DatasourceModality = "text" | "images" | "tabular";

export interface DatasourcePricing {
  cpm: number; // Cost per million tokens
}

export interface DatasourceCoverage {
  start_date?: string | null; // ISO 8601 date-time string
  end_date?: string | null; // ISO 8601 date-time string
}

export interface Datasource {
  id: string; // e.g., "valyu/valyu-arxiv"
  name: string;
  description: string;
  category: DatasourceCategoryId;
  type: string; // e.g., "paper", "dataset"
  modality: DatasourceModality[];
  topics: string[];
  languages?: string[];
  source?: string;
  example_queries: string[];
  pricing: DatasourcePricing;
  response_schema?: Record<string, any>; // JSON schema for parsing responses
  update_frequency?: string; // e.g., "Monthly", "Quarterly", "Realtime"
  size?: number; // Number of records/documents
  coverage?: DatasourceCoverage;
  required_plan?: { id: string; name: string; price: string } | null; // Cheapest plan that includes this dataset. null when licensed separately
  access_modes?: ("search" | "answer" | "deepresearch")[]; // Products this datasource can be used in
  geography?: Record<string, any>;
  capabilities?: Record<string, any>;
  data_source?: { provider?: string; license?: string };
}

export interface DatasourceCategory {
  id: string;
  name: string;
  description: string;
  dataset_count: number;
}

export interface DatasourcesListOptions {
  category?: DatasourceCategoryId;
}

export interface DatasourcesListResponse {
  success: boolean;
  datasources?: Datasource[];
  total_count?: number;
  error?: string;
}

export interface DatasourcesSearchOptions {
  limit?: number; // 1-100 (API default 20)
}

export interface DatasourceSearchResult extends Datasource {
  relevance_score?: number; // 0-1, best first
}

export interface DatasourcesSearchResponse {
  success: boolean;
  query?: string;
  search_mode?: "semantic" | "lexical";
  total_count?: number;
  results?: DatasourceSearchResult[];
  error?: string;
}

export interface DatasourcesCategoriesResponse {
  success: boolean;
  categories?: DatasourceCategory[];
  error?: string;
}

// Workflows API Types
// Workflows are templated DeepResearch starting points with typed {variable}
// placeholders and version history. Run one by passing workflowId to
// deepresearch.create().

export type WorkflowMode = "fast" | "standard" | "heavy" | "max";

export type WorkflowVariableType =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "enum";

export interface WorkflowVariableValidation {
  min_length?: number;
  max_length?: number;
  pattern?: string;
  enum?: string[];
}

export interface WorkflowVariable {
  key: string;
  label?: string;
  type?: WorkflowVariableType;
  required?: boolean;
  placeholder?: string;
  help?: string;
  examples?: string[];
  validation?: WorkflowVariableValidation;
}

export interface WorkflowDeliverable {
  type: string;
  description?: string;
}

export interface WorkflowTools {
  code_execution?: boolean;
  screenshots?: boolean;
  browser_use?: boolean;
  charts?: boolean;
}

export interface Workflow {
  slug: string;
  version?: number;
  vertical?: string | null;
  tags?: string[];
  title?: string;
  subtitle?: string | null;
  description?: string | null;
  popular?: boolean;
  recommended_mode?: WorkflowMode;
  estimated_time?: string | null;
  is_valyu?: boolean;
  owner_org_id?: string | null;
  variables?: WorkflowVariable[];
  deliverables?: WorkflowDeliverable[];
  created_at?: string;
  updated_at?: string;
  // Template fields - present on detail responses and list with expand=true
  prompt?: string;
  strategy?: string;
  report_format?: string;
  tools?: WorkflowTools;
  changelog?: string | null;
}

export interface WorkflowVersionSummary {
  version: number;
  recommended_mode?: WorkflowMode;
  estimated_time?: string | null;
  changelog?: string | null;
  created_at?: string;
  is_current?: boolean;
}

export interface WorkflowRunInfo {
  slug?: string;
  version?: number;
}

export interface ResolvedWorkflowTemplate {
  input?: string;
  research_strategy?: string;
  report_format?: string;
  deliverables?: WorkflowDeliverable[];
  mode?: WorkflowMode;
  tools?: WorkflowTools;
}

/** Template body for creating a workflow or publishing a new version. */
export interface WorkflowVersionInput {
  prompt: string;
  strategy: string;
  report_format: string;
  variables?: WorkflowVariable[];
  deliverables?: WorkflowDeliverable[];
  tools?: WorkflowTools;
  recommended_mode?: WorkflowMode;
  estimated_time?: string;
  changelog?: string;
}

export interface WorkflowsListOptions {
  vertical?: string;
  scope?: "valyu" | "org" | "all";
  q?: string;
  tags?: string[];
  limit?: number;
  expand?: boolean;
}

export interface WorkflowCreateOptions {
  slug: string;
  title: string;
  version: WorkflowVersionInput;
  subtitle?: string;
  description?: string;
  vertical?: string;
  tags?: string[];
  icon?: string;
}

export interface WorkflowUpdateOptions {
  title?: string;
  subtitle?: string;
  description?: string;
  vertical?: string;
  tags?: string[];
  icon?: string;
  version?: WorkflowVersionInput;
  setCurrent?: boolean;
}

export interface WorkflowPreviewOptions {
  workflowParams?: Record<string, any>;
  workflowVersion?: number;
}

export interface WorkflowsListResponse {
  success: boolean;
  workflows?: Workflow[];
  total?: number;
  next_cursor?: string | null;
  verticals?: string[];
  error?: string;
}

export interface WorkflowResponse {
  success: boolean;
  workflow?: Workflow;
  error?: string;
}

export interface WorkflowVersionsResponse {
  success: boolean;
  slug?: string;
  versions?: WorkflowVersionSummary[];
  error?: string;
}

export interface WorkflowPreviewResponse {
  success: boolean;
  workflow?: WorkflowRunInfo;
  resolved?: ResolvedWorkflowTemplate;
  estimated_credits?: number | null;
  error?: string;
}

export interface WorkflowDeleteResponse {
  success: boolean;
  slug?: string;
  deleted_at?: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// Workflow graph API Types (definitions and runs)
// A definition is a graph of steps. Save it, then start runs of it.
// Definition objects use the wire names of the API (snake_case), as written
// in the API reference, and the SDK sends them as you give them.
// ---------------------------------------------------------------------------

export type WorkflowStepMode = "fast" | "standard" | "heavy" | "max";
export type WorkflowVerifyTier = "fast" | "standard" | "heavy";
export type WorkflowRunTier = "fast" | "standard" | "heavy";
export type WorkflowRunStatus =
  | "queued"
  | "running"
  | "awaiting_input"
  | "completed"
  | "failed"
  | "cancelled";
export type WorkflowStepStatus =
  | "pending"
  | "ready"
  | "dispatching"
  | "running"
  | "qa"
  | "done"
  | "failed"
  | "blocked"
  | "awaiting_input"
  | "skipped";
export type WorkflowOutputType =
  | "xlsx"
  | "csv"
  | "docx"
  | "pptx"
  | "html"
  | "json"
  | "md"
  | "pdf";

/** The type of one item of a `list` input. A text or enum item is its own key; an object item has 1 to 10 fields. */
export type WorkflowListItem =
  | { type: "string"; max_length: number }
  | { type: "enum"; values: string[] }
  | { type: "object"; fields: Record<string, { type: "string"; max_length: number } | { type: "number" }> };

/**
 * An input of a definition. A `string` input needs `max_length`. A `list` input needs `item` and `max_items` (at most 100):
 * a for-each step reads it with `for_each.from` set to `inputs.<name>`. `ui` holds hints for an editor.
 */
export type WorkflowInputDef =
  | { type: "string"; max_length: number; required?: boolean; description?: string; ui?: Record<string, any> }
  | { type: "number"; min?: number; max?: number; required?: boolean; description?: string; ui?: Record<string, any> }
  | { type: "date"; required?: boolean; description?: string; ui?: Record<string, any> }
  | { type: "enum"; values: string[]; default?: string; required?: boolean; description?: string; ui?: Record<string, any> }
  | { type: "list"; item: WorkflowListItem; max_items: number; required?: boolean; description?: string; ui?: Record<string, any> }
  | { type: "file"; accept?: string[]; required?: boolean; description?: string; ui?: Record<string, any> };

/**
 * A binding of a research step. `from` is `<step>.report`, `<step>.output_data`,
 * `<step>.file`, `<step>.research_data`, or `<gate>.<origin>.report|file`.
 */
export interface WorkflowBinding {
  from: string;
  as?: "previous_report" | "attachment" | "data" | "research_data";
  carry?: "cited" | "all" | "none";
  max_sources?: number;
  /** Only on a `.research_data` binding: `"all"` or table names. */
  tables?: "all" | string[];
  optional?: boolean;
}

/**
 * An entry of `previous_run` on a research step: an output of the latest completed run of the same definition
 * (same organisation), resolved when the run starts. With no earlier run the step runs and its brief says so,
 * unless `required` is true (then the run does not start).
 */
export interface WorkflowPreviousRun {
  /** A research step of this definition. */
  step: string;
  /** `report` (the default) or `output_data` (the step needs an `output_schema`). */
  output?: "report" | "output_data";
  carry?: "cited" | "all" | "none";
  max_sources?: number;
  required?: boolean;
}

export interface WorkflowForEach {
  /** `<step>.output_data` of a research step that has an `output_schema`, or `inputs.<name>` for a `list` input. */
  from: string;
  /** Property names joined with `.` that lead to the list. The list needs `maxItems`. Required for a step source; leave it out for `inputs.<name>`. */
  path?: string;
  key?: string;
  on_item_failure?: "continue" | "fail_step";
}

/** Run a step on a custom agent. Give exactly one of `name`, `id` or `slug`. */
export interface WorkflowCustomAgent {
  name?: string;
  id?: string;
  slug?: string;
  version?: number | string;
}

export interface WorkflowMcpServer {
  url: string;
  name?: string;
  tool_prefix?: string;
  transport?: "http" | "sse";
  allowed_tools?: string[];
  /** Says only that the server needs credentials. Send them in `mcpCredentials` at run start. */
  auth?: { type: "bearer" | "header" };
}

export interface WorkflowStepSettings {
  search_params?: {
    search_type?: "all" | "web" | "proprietary";
    included_sources?: string[];
    excluded_sources?: string[];
    start_date?: string;
    end_date?: string;
    country_code?: string;
  };
  tools?: Record<string, any>;
  hitl?: Record<string, boolean>;
  report_length?: number;
  urls?: string[];
  previous_reports?: string[];
  mcp_servers?: WorkflowMcpServer[];
  custom_agent?: WorkflowCustomAgent;
}

interface WorkflowStepCommon {
  /** `modules.<name>`: the step runs only when that module is on. */
  when?: string;
  after?: string[];
  description?: string;
}

export interface WorkflowResearchStep extends WorkflowStepCommon {
  kind: "research";
  query: string;
  research_strategy?: string;
  report_format?: string;
  mode?: WorkflowStepMode;
  owns?: string[];
  mentions?: string[];
  inputs?: WorkflowBinding[];
  outline_pins?: string[];
  settings?: WorkflowStepSettings;
  attach_inputs?: string[];
  /** Only in a workflow with exactly one step. */
  output_formats?: any[];
  /** Only in a workflow with exactly one step. */
  deliverables?: Array<{ type: string; description: string }>;
  deliverables_template?: boolean;
  /** A JSON-schema object. It gives the step a second output, `<step>.output_data`. */
  output_schema?: Record<string, any>;
  list_check?: boolean | { name_field: string; evidence_field?: string };
  for_each?: WorkflowForEach;
  /** Outputs of the latest completed run of this definition (1 to 10 entries). */
  previous_run?: WorkflowPreviousRun[];
}

export interface WorkflowVerifyStep extends WorkflowStepCommon {
  kind: "verify";
  inputs?: string[];
  tier?: WorkflowVerifyTier;
  readthrough?: boolean;
}

export interface WorkflowOutputStep extends WorkflowStepCommon {
  kind: "output";
  type: WorkflowOutputType;
  /** `fixed:<name>@<version>` or `agent`. */
  program: string;
  inputs?: string[];
  /** Required for the `agent` program, except for type `pdf` (optional: a request for a summary gives a short PDF). */
  instructions?: string;
  /** Program `agent` only. For a `<step>.research_data` input: `"all"` or table names. Keyed by the ref. */
  tables?: Record<string, "all" | string[]>;
  brand_collection_id?: string;
}

export interface WorkflowQaGateStep extends WorkflowStepCommon {
  kind: "qa_gate";
  inputs?: string[];
  checks?: string[];
}

export interface WorkflowCheckpointStep extends WorkflowStepCommon {
  kind: "checkpoint";
  reviews: string[];
}

export interface WorkflowPublishStep extends WorkflowStepCommon {
  kind: "publish";
  inputs?: string[];
  visibility?: string;
}

export type WorkflowStep =
  | WorkflowResearchStep
  | WorkflowVerifyStep
  | WorkflowOutputStep
  | WorkflowQaGateStep
  | WorkflowCheckpointStep
  | WorkflowPublishStep;

export type WorkflowOutputEntry =
  | string
  | { ref: string; visibility?: "public" | "private" | string };

/** Stop condition of a loop: a data test (`ref`, `path` and exactly one of `count_gte`, `count_lte`, `exists`, `equals`) or `verify`. `outputs` works with both. */
export interface WorkflowLoopUntil {
  /** Data test: `<step>.output_data` of a body step that has an `output_schema`. */
  ref?: string;
  /** Data test: property names joined with `.`. */
  path?: string;
  count_gte?: number;
  count_lte?: number;
  exists?: boolean;
  equals?: string | number | boolean;
  /** Verify test: a verify step checks the report of one body step in each round. */
  verify?: { ref: string; tier?: WorkflowVerifyTier; readthrough?: boolean };
  /** Outputs of the last round that ran. */
  outputs?: Array<{ ref: string; visibility?: "public" | "private" | string }>;
}

/**
 * Gives a body step, in rounds 2 and later, what the round before made. Round 1 gets nothing.
 * `previous` is one ref, or a list of 1 to 3 refs with no repeat. A ref is `<step>.output_data`
 * (data, a JSON file), `<step>.report` (the report of a research body step) or
 * `<verify step>.findings` (what a verify step found, a JSON file with `corrections` and
 * `open_questions`). The verify step can be your own or the one that `until.verify` adds: `<loop>_until.findings`.
 */
export interface WorkflowLoopCarry {
  previous: string | string[];
}

/** A group of 1 to 5 steps that repeats up to `max_rounds` times (2 to 5) and stops early when `until` holds. */
export interface WorkflowLoop {
  steps: string[];
  max_rounds: number;
  until?: WorkflowLoopUntil;
  /** Keyed by body step id. */
  carry?: Record<string, WorkflowLoopCarry>;
  /** What happens when the last round ends and `until` does not hold. The default is `warn`. */
  on_max_rounds?: "warn" | "fail";
  description?: string;
}

/** An entry of `loops` in a run read. `stop` is null while the loop runs. `value` is what the condition measured on the last round that ran. */
export interface WorkflowRunLoopView {
  id: string;
  steps: string[];
  max_rounds: number;
  rounds_run: number;
  stop: "condition_met" | "max_rounds" | null;
  value: number | string | boolean | null;
  until?: { step: string; path?: string; count_gte?: number; count_lte?: number; exists?: boolean; equals?: string | number | boolean; verify?: true };
}

/** `loop` on a run step that is a copy of a loop body step. */
export interface WorkflowStepLoopMark {
  id: string;
  step: string;
  round: number;
  of: number;
}

/** A graph workflow definition. */
export interface WorkflowDefinition {
  name: string;
  /** The server sets the version on save. */
  version?: number;
  description?: string;
  inputs?: Record<string, WorkflowInputDef>;
  modules?: Record<string, { description?: string; default?: boolean }>;
  steps: Record<string, WorkflowStep>;
  /** Bounded loops. Steps after a loop read the last round that ran as `<loop>.<step>.<output>`. */
  loops?: Record<string, WorkflowLoop>;
  /** Monitor trigger blocks (1 to 5): a match of the monitor starts a run. Turn them on with `workflows.activations`. */
  triggers?: Record<string, WorkflowTriggerBlock>;
  outputs: WorkflowOutputEntry[];
  catalogue?: Record<string, any>;
  /** Your own JSON object. The server keeps it and returns it as it is. */
  client_data?: Record<string, any>;
}

/**
 * One compile issue. It is an item of `errors` and `warnings` of `definitions.validate()`,
 * and of `details.errors` of a refused save (422 `workflow_definition.invalid`).
 * `path` is for example `["steps", "R1", "query"]`.
 */
export interface WorkflowIssue {
  severity?: "error" | "warning";
  code: string;
  message: string;
  step?: string;
  path?: Array<string | number>;
  field?: string;
}

/** The fields every graph workflow call adds when it fails. */
export interface WorkflowApiError {
  success: false;
  /** `Retry-After` in seconds, when the API sent it (every 429 has it). */
  retryAfter?: number;
  error: string;
  /** For example `workflow_definition.version_conflict`. */
  code?: string;
  httpStatus?: number;
  fields?: Array<{ field: string; message: string; code?: string }>;
  /** Extra data. A refused save has `errors` and `warnings`. A version conflict has `latest_version`. */
  details?: {
    errors?: WorkflowIssue[];
    warnings?: WorkflowIssue[];
    latest_version?: number | null;
    [key: string]: any;
  };
}

/**
 * What a graph workflow call passes on from the response headers. Each field is set only when the API sent the header.
 */
export interface WorkflowResponseMeta {
  /** `Idempotent-Replayed: true`. The API found the `Idempotency-Key` again and answered the first result, so nothing new started. */
  idempotentReplayed?: boolean;
  /** `Retry-After`, in seconds. Sent on every 429, and on a run read or run delete that is not over. */
  retryAfter?: number;
  /** `ETag` of a run read. Send it back as `ifNoneMatch`. */
  etag?: string;
}

export type WorkflowApiResult<T> =
  | ({ success: true } & T & WorkflowResponseMeta)
  | WorkflowApiError;

export interface WorkflowDefinitionListOptions {
  /** `graph` (the default) or `template`. The API returns only the older template list when `kind` is missing, so the SDK sends `graph` unless you pass another value. */
  kind?: "template" | "graph";
  scope?: "valyu" | "org" | "all";
  q?: string;
  /** Cuts the template list only. With `kind: "graph"`, the API returns all graph rows and `next_cursor` is always null. */
  limit?: number;
  cursor?: string;
}

/** Options of `workflows.definitions.listPage`. */
export interface WorkflowDefinitionListPageOptions {
  /** Matches the name and the description. */
  q?: string;
  /** `all` (the default), `org` (yours) or `valyu` (shipped). */
  scope?: "all" | "org" | "valyu";
  /** An organisation id or slug, or `valyu`. */
  ownerOrg?: string;
  /** 1 to 100. The default is 25. */
  limit?: number;
  /** The `next_cursor` of the page before. */
  cursor?: string;
}

/** One row of `workflows.definitions.listPage`. The API can add fields. */
export interface WorkflowDefinitionListItem {
  /** The same as `name`. */
  id: string;
  name: string;
  [key: string]: any;
}

export interface WorkflowDefinitionVersionsPageOptions {
  ownerOrg?: string;
  /** 1 to 100. Without it, every version. */
  limit?: number;
  cursor?: string;
}

/** Options of `workflows.definitions.forkFrom`. The source name is the first argument. */
export interface WorkflowDefinitionForkFromOptions {
  /** The owner of the source. The default is `valyu`. */
  ownerOrg?: string;
  /** The default is the newest version. */
  version?: number;
  /** The name of the copy. The default is the source name (`<name>-copy` for a shipped one). */
  newName?: string;
}

/** The answer of the trigger preview. */
export interface WorkflowTriggerPreview {
  ok: boolean;
  errors: WorkflowIssue[];
  warnings: WorkflowIssue[];
  [key: string]: any;
}

export interface WorkflowDefinitionGetOptions {
  version?: number;
  /** An organisation id, an organisation slug, or `valyu` for a shipped definition. */
  ownerOrg?: string;
}

export interface WorkflowDefinitionSaveOptions {
  /** Fails with 409 `workflow_definition.version_conflict` when it is not the latest version. */
  baseVersion?: number;
  /** Editor positions: `{ stepId: { x, y } }`. */
  layout?: Record<string, { x: number; y: number }>;
}

export interface WorkflowForkOptions {
  ownerOrg: string;
  name: string;
  version: number;
  /** The name of the copy. The default is the source name (or `<name>-copy` for a shipped one). */
  newName?: string;
}

export interface WorkflowShareOptions {
  orgs: string[];
  forkable?: boolean;
}

export interface WorkflowMcpCredential {
  type: "bearer" | "header";
  token?: string;
  headers?: Record<string, string>;
  /** Needed for a shared definition: it must match the address in the definition. */
  url?: string;
}

export interface WorkflowRunOptions {
  /** The name of the definition. It can be `<owner>/<name>`. */
  workflow: string;
  version?: number;
  ownerOrg?: string;
  /**
   * Input values by name. A file input takes `{ filename, mediaType, data, context? }`
   * (base64 data URL) or `{ upload_id, context? }` from `workflows.uploads.sign()`.
   */
  inputs?: Record<string, any>;
  modules?: Record<string, boolean>;
  /**
   * @deprecated The tier is set on each verify step in the workflow. This option is
   * ignored (a warning is logged once) and is not sent.
   */
  tier?: WorkflowRunTier;
  /** The label of the run. */
  name?: string;
  /** Needed when a shared definition can make reports public. */
  allowPublish?: boolean;
  /** Needed when a step uses paid Ultrasearch. */
  allowUltrasearch?: boolean;
  /** Credentials by MCP server id. */
  mcpCredentials?: Record<string, WorkflowMcpCredential>;
  webhookUrl?: string;
  /** Sent as the `Idempotency-Key` header. */
  idempotencyKey?: string;
}

/** Options of `workflows.runs.get`. */
export interface WorkflowRunGetOptions {
  /** The `etag` of an earlier read. If the run did not change, the answer is `{ success: true, notModified: true, etag }` and has no run fields. */
  ifNoneMatch?: string;
}

/**
 * Options of `workflows.runs.fork` and `workflows.runs.forkPreview`. They are the options of `runs.start`
 * (`workflow` is optional here) and the fork fields.
 */
export interface WorkflowForkRunOptions extends Partial<Omit<WorkflowRunOptions, "idempotencyKey">> {
  /** Step ids to run again, even when the step finished in the source run. */
  forceRerun?: string[];
  /** `reuse` or `ask`. */
  review?: "reuse" | "ask";
  /** The `plan_digest` of a fork preview. The fork fails with `fork_plan_changed` when the plan is not the same any more. */
  planDigest?: string;
  /** Sent as the `Idempotency-Key` header. `runs.fork` only. */
  idempotencyKey?: string;
}

/** The answer of `workflows.runs.forkPreview`. The API can add fields. */
export interface WorkflowForkPreview {
  from_run: Record<string, any>;
  target: Record<string, any>;
  source_inputs: Record<string, any>;
  changed_inputs: string[];
  as_of: string;
  plan_digest: string;
  create_available: boolean;
  create_blocked: any;
  counts: Record<string, number>;
  steps: any[];
  removed: any[];
  consents_needed: string[];
  [key: string]: any;
}

/** The answer of `workflows.runs.delete`. 202 has `pending: true` and `retry_after`. */
export interface WorkflowRunDeleteResult {
  id: string;
  run_id: string;
  deleted: boolean;
  deleted_at?: string;
  cleanup?: any;
  pending?: boolean;
  /** Seconds. */
  retry_after?: number;
}

/** The answer of `workflows.runs.findTask`. It points at a run and has no `id`. */
export interface WorkflowTaskLocation {
  task_id: string;
  run_id: string;
  step_id: string;
  item?: string | null;
  version?: number | null;
  report_url?: string | null;
}

/** The public link state of a run. */
export interface WorkflowRunShare {
  run_id: string;
  public: boolean;
  token: string | null;
  url: string | null;
  shared_at: string | null;
}

export interface WorkflowRunListOptions {
  /** Only runs that have ended. */
  terminal?: boolean;
  limit?: number;
  cursor?: string;
  status?: WorkflowRunStatus;
  /** Only runs of this definition name. */
  workflow?: string;
  /** Search in run names. */
  q?: string;
}

export interface WorkflowRetryOptions {
  /** Sent as the `Idempotency-Key` header. */
  idempotencyKey?: string;
  steps?: string[];
  /** Per for-each step: the keys of the failed items to run again. */
  items?: Record<string, string[]>;
}

export interface WorkflowCheckpointApproveOptions {
  /** The `revision` from the checkpoint read. */
  revision: number;
  outputs?: Array<{ base: string; reportMarkdown?: string; uploadId?: string }>;
  context?: Array<{ name: string; text?: string; uploadId?: string }>;
  /** Edited lists of data outputs. `base` is `<step>.output_data`, or the `ref` of the checkpoint read, unchanged. `versionRef` comes from the checkpoint read. */
  data?: Array<{ base: string; versionRef: string; rows: any[] }>;
  /**
   * Per-item review, only for a checkpoint that reviews a for-each step (`getCheckpoint` has `item_steps`).
   * `approveAll` approves every done item that has no decision of its own in `decisions`.
   */
  items?: { approveAll?: boolean; decisions?: WorkflowItemDecision[] };
  note?: string;
}

export interface WorkflowLayoutOptions {
  /** Editor positions: `{ stepId: { x, y } }`. */
  layout: Record<string, { x: number; y: number }>;
  /** The version to change. The default is the latest. */
  version?: number;
}

/** One item of a for-each step in a checkpoint read. */
export interface WorkflowCheckpointItem {
  key: string;
  status: string;
  reviewable: boolean;
  version_ref: string | null;
  report_url: string | null;
  data_url: string | null;
  output_data: any;
  /** What the reviewer decided at this checkpoint (after confirm). */
  decision: "approved" | "edited" | "dropped" | null;
  error: any;
}

/** A for-each step that a checkpoint reviews: decide its items one by one with `approveCheckpoint({ items })`. */
export interface WorkflowCheckpointItemStep {
  step: string;
  counts: { total: number; done: number; running: number; failed: number; skipped: number };
  items: WorkflowCheckpointItem[];
}

/** The answer of `runs.getCheckpoint`. */
export interface WorkflowCheckpoint {
  id: string;
  status: string;
  /** Send it back in `approveCheckpoint`. */
  revision: number;
  warnings: any[];
  reviewed: any[];
  data: any[];
  /** Only when the checkpoint reviews a for-each step. */
  item_steps?: WorkflowCheckpointItemStep[];
  [key: string]: any;
}

/** One decision about one item of a for-each step. For `edit`, `base` is the `version_ref` of the item that you read. */
export interface WorkflowItemDecision {
  step: string;
  key: string;
  decision: "approve" | "drop" | "edit";
  base?: string;
  reportMarkdown?: string;
  /** The whole new data object of the item. */
  data?: any;
}

export interface WorkflowWaitOptions {
  /** The wait ends after this time and returns the last response. Default 3600000 (one hour). */
  timeoutMs?: number;
  /** Time between two reads. Default 5000. */
  intervalMs?: number;
  /** Stop when the run waits at a checkpoint. Default true. */
  stopAtCheckpoint?: boolean;
}

export interface WorkflowUploadOptions {
  data: Buffer | Uint8Array;
  filename: string;
  mediaType: string;
}

export interface WorkflowUploadSignOptions {
  filename: string;
  mediaType: string;
  size: number;
}

/** The cost view of a run. It gives USD and credits (the credit fields are absent on an older server). */
export interface WorkflowRunCost {
  children_usd: number;
  workflow_charge: { label: string; usd: number; credits?: number; provisional?: boolean };
  edits?: { label: string; usd: number };
  total_usd: number;
  children_credits?: number;
  total_credits?: number;
}

export interface WorkflowRunStepView {
  id: string;
  kind: string | null;
  status: WorkflowStepStatus;
  task_id: string | null;
  version: number | null;
  attempts: number;
  cost_usd?: number;
  cost_credits?: number;
  items?: { total: number; done: number; running: number; failed: number; skipped: number };
  /** Set on a copy of a loop body step. */
  loop?: WorkflowStepLoopMark;
  /** For example `loop_condition_met` on a loop round that did not run. */
  skip_reason?: string;
  warnings: any[];
  error?: { code: string; message: string };
  /** On a fork: the step reused this finished step of the source run. */
  reused_from?: string | Record<string, any>;
  /** A report that a check stopped before it ended. */
  has_partial_report?: boolean;
  report_version?: number;
  report_removed?: boolean;
  /** A verify step: where to read what it found (see `runs.findings`). */
  findings_url?: string;
  corrections?: number;
  open_questions?: number;
  /** A verify check that stopped at its spend limit. */
  partial?: Record<string, any>;
  [key: string]: any;
}

/** The answer of `workflows.runs.findings`. `partial` is present only for a check that stopped at its spend limit. */
export interface WorkflowStepFindings {
  /** The verify step id. */
  step: string;
  status: string;
  tier?: string;
  reports: Array<{ step: string; ref: string; from_version: number; to_version: number; changed: boolean; report_url?: string }>;
  corrections: Array<{ report: string; topic: string; claim: string; issue: string; correction: string; sources: Array<{ quote?: string; origin?: string; as_of?: string; report?: string }> }>;
  open_questions: Array<{ reports: string[]; topic: string; question: string }>;
  partial?: { reason: string; checked_units: number; total_units: number; not_checked?: any; held_edits?: any };
}

/** The `trigger` of a run. A scheduled run has `schedule_id` and, unless it came from run-now, `slot` (the planned fire time). */
export interface WorkflowRunTrigger {
  kind: "manual" | "schedule";
  schedule_id?: string;
  slot?: string;
}

/**
 * The body of a run webhook. `event` is `workflow_run.awaiting_input`, `.completed`, `.failed` or `.cancelled`.
 * `schedule_id` is set only for a run that a schedule started. The request is signed in the `X-Webhook-Signature`
 * header (over `{timestamp}.{body}`, with `X-Webhook-Timestamp`) with the `webhook_secret` of the run,
 * or of the schedule for a scheduled run.
 */
export interface WorkflowRunWebhookPayload {
  event: string;
  run_id: string;
  workflow: { name: string; version: number; owner_org?: string };
  status: WorkflowRunStatus;
  reason: string | null;
  as_of?: any;
  created_at: string;
  updated_at: string;
  cost: WorkflowRunCost;
  schedule_id?: string;
  /** `workflow_run.awaiting_input` */
  checkpoints?: any[];
  /** `workflow_run.failed`: the `step`, `code` and `message` of each failed step. */
  errors?: Array<{ step: string; code: string; message: string }>;
}

export type WorkflowScheduleStatus = "active" | "paused" | "paused_failures" | "paused_credits" | "paused_definition";
export type WorkflowMissedPolicy = "skip" | "run_once";

/** Weekday names of a weekly cadence. */
export type WorkflowWeekday = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";

/** When a schedule fires, in the time zone of its trigger. At least 1 hour between two fires. */
export type WorkflowCadence =
  | { every: "day"; at: string }
  | { every: "week"; at: string; weekday: WorkflowWeekday }
  | { every: "month" | "quarter"; at: string; day_of_month: number }
  | { cron: string };

/** What starts a run: a cadence in an IANA time zone, or `manual` (run-now only). */
export type WorkflowScheduleTrigger =
  | { kind: "schedule"; cadence: WorkflowCadence; timezone: string }
  | { kind: "manual" };

/**
 * Options of `workflows.schedules.create`. A schedule takes no `tier`
 * and no upload in `inputs`.
 */
export interface WorkflowScheduleCreateOptions {
  /** Sent as the `Idempotency-Key` header. The same key and request answers the schedule again. */
  idempotencyKey?: string;
  /** The name of a saved definition. It can be `<owner>/<name>`. */
  workflow: string;
  trigger: WorkflowScheduleTrigger;
  /** Pin a version. Without it, the schedule pins the latest. */
  version?: number;
  ownerOrg?: string;
  name?: string;
  /** Fixed input values for each run. At most 10,000 bytes. */
  inputs?: Record<string, any>;
  modules?: Record<string, boolean>;
  /** The name of each run. `{date}` becomes the date of the slot. */
  runName?: string;
  /** Needed when a shared definition can make reports public. */
  allowPublish?: boolean;
  /** Needed when a step uses paid Ultrasearch. */
  allowUltrasearch?: boolean;
  /** `skip` (the default) drops a fire that is more than 1 hour late; `run_once` runs it. */
  missedPolicy?: WorkflowMissedPolicy;
  /** `false` creates the schedule paused. */
  enabled?: boolean;
  /**
   * An HTTPS URL (at most 2000 characters) for the run webhooks of each run that the schedule starts.
   * The answer has `webhook_secret` once. Each webhook is signed with that secret.
   */
  webhookUrl?: string;
}

/** Options of `workflows.schedules.update`. Only the fields that you give change. */
export interface WorkflowScheduleUpdateOptions {
  name?: string;
  version?: number;
  inputs?: Record<string, any>;
  trigger?: WorkflowScheduleTrigger;
  modules?: Record<string, boolean>;
  runName?: string;
  allowPublish?: boolean;
  allowUltrasearch?: boolean;
  missedPolicy?: WorkflowMissedPolicy;
  /**
   * A new URL: the answer has a new `webhook_secret` once (runs that start later use it; a run that
   * already started keeps its old secret). The same URL again changes nothing and gives no secret.
   * `null` removes the URL. Leave it out to keep it.
   */
  webhookUrl?: string | null;
}

export interface WorkflowScheduleListOptions {
  status?: WorkflowScheduleStatus;
  workflow?: string;
  limit?: number;
  cursor?: string;
}

/** A schedule, as the API returns it. */
export interface WorkflowSchedule {
  id: string;
  created_by_key_id?: string;
  name?: string;
  workflow: { name: string; version: number; owner_org: string | null };
  inputs: Record<string, any>;
  options: Record<string, any>;
  trigger: WorkflowScheduleTrigger;
  status: WorkflowScheduleStatus;
  /** Why the schedule is not active. */
  pause_reason?: string;
  missed_policy: WorkflowMissedPolicy;
  next_run_at: string | null;
  last_fire_at: string | null;
  last_outcome: string | null;
  last_error: string | null;
  /** The 5 newest runs. `source` is `schedule` or `manual` (run-now). */
  last_runs: { run_id: string; slot: string; source: "schedule" | "manual" }[];
  consecutive_failures: number;
  consecutive_skips: number;
  needs_allow_publish: boolean;
  needs_allow_ultrasearch: boolean;
  /** The next 5 fire times (create, get, update, pause and resume). */
  next_fires?: string[];
  /** Only in the answer of a create, or of an update with a new `webhookUrl`. Shown once: keep it. A read or a list never has it. */
  webhook_secret?: string;
  created_at: string;
  updated_at: string;
  [key: string]: any;
}

export interface WorkflowRunSummary {
  /** On a fork: the run it was forked from. */
  forked_from?: Record<string, any> | string;
  /** On a fork: what was reused and what ran again. */
  fork?: Record<string, any>;
  as_of_source?: string;
  /** The same as `run_id`. */
  id?: string;
  run_id: string;
  name: string;
  workflow: { name: string; version: number; owner_org?: string; owner_org_slug?: string };
  status: WorkflowRunStatus;
  reason: string | null;
  /** @deprecated No longer returned; the tier is set on each verify step. */
  tier?: string;
  /** What started the run: a person or an API call (`manual`), or a schedule. */
  trigger?: WorkflowRunTrigger;
  created_at: string;
  updated_at: string;
  cost: WorkflowRunCost;
}

export interface WorkflowRun extends WorkflowRunSummary {
  /** The run that a `previous_run` binding read, when the definition uses one. */
  previous_run_id?: string;
  modules: Record<string, boolean>;
  steps: WorkflowRunStepView[];
  /** One entry for each loop of the definition. */
  loops?: WorkflowRunLoopView[];
  /** Each checkpoint that waits for you. Read it with `getCheckpoint`, then send `approveCheckpoint` with its `revision`. */
  pending_checkpoints: Array<{ id: string; revision: number }>;
  confirmed_checkpoints: Array<Record<string, any>>;
  /** Present when the run is `completed`. */
  outputs?: Array<Record<string, any>>;
  [key: string]: any;
}

/** The estimate gives credits (`min`, `max`) and USD (`usd.min`, `usd.max`; absent on an older server). */
export interface WorkflowEstimate {
  currency: string;
  min: number;
  max: number;
  usd?: { min: number; max: number };
  /** True while the prices are provisional. */
  stub: boolean;
  note: string;
  /** One row for each for-each step. `min` counts one item and `max` counts all `max_items`. */
  for_each?: Array<{ step: string; mode: string; max_children: number; min: number; max: number; usd?: { min: number; max: number }; note: string }>;
  /** One row for each loop. With `until`, `min` is round 1 only and `max` is every round. */
  loops?: Array<{ id: string; max_rounds: number; steps: string[]; min: number; max: number; usd?: { min: number; max: number }; note: string }>;
}

// ---------------------------------------------------------------------------
// Monitor API
// ---------------------------------------------------------------------------

/**
 * A source a monitor can be pinned to. The API may offer more than these over
 * time, so any string is accepted; `null` (or leaving `sources` out) means
 * every source available to you.
 */
export type MonitorSource =
  | "arxiv"
  | "pubmed"
  | "biorxiv"
  | "medrxiv"
  | "chemrxiv"
  | "clinicaltrials"
  | "patents_us"
  | "patents_eu"
  | "patents"
  | (string & {});

/** How often a digest runs. */
export type MonitorDigestEvery = "day" | "week" | "month";

/** Where an alert is. `started` means DeepResearch accepted the task, not that the report is ready. */
export type MonitorAlertStatus =
  | "alert_only"
  | "scheduled"
  | "starting"
  | "started"
  | "failed"
  | "skipped"
  | (string & {});

/**
 * Batch matches into a digest delivered on a schedule. Sent to the API as
 * `digest`. Leave it out (or `null`) and each match is delivered as it
 * happens; `{}` is a daily digest at 09:00 UTC.
 */
export interface MonitorDigestOptions {
  /** `day` (default), `week` or `month`. */
  every?: MonitorDigestEvery;
  /** A whole hour, `HH:00` (24-hour), on the clock of `timezone`. Default `09:00`. */
  at?: string;
  /** An IANA timezone name such as `Europe/London`. Default `UTC`. */
  timezone?: string;
  /**
   * The days it runs on. With `every: "week"`: 1 (Monday) to 7 (Sunday). With
   * `"month"`: 1 to 28. Default `[1]`. Leave out (or `null`) for `"day"`.
   */
  days?: number[] | null;
}

/**
 * Run DeepResearch on matches. Sent to the API as `deep_research`. Leave it
 * out (or `null`) and no research runs: each match is recorded as an alert
 * only. `{}` turns research on with the defaults. With a `digest`, one task
 * runs per digest; without one, one task per match.
 */
export interface MonitorDeepResearchOptions {
  /** `instant`, `fast`, `standard` (default), `heavy` or `max`. Sets the price of each run. */
  mode?: "instant" | "fast" | "standard" | "heavy" | "max";
  /** Your own research brief, up to 10,000 characters. `null` uses the built-in brief. */
  query?: string | null;
  /**
   * Any other field of a DeepResearch task, passed through as sent (so use the
   * API's own snake_case names, for example `output_formats`). At most 16 KB
   * as JSON. `query`, `input`, `mode`, `urls`, `files`, `webhook_url`,
   * `webhook_events` and `metadata` are set by the monitor and refused here.
   */
  settings?: Record<string, any>;
}

/** A monitor's daily charge for the sources it watches. */
export interface MonitorPricing {
  daily_credits: number;
}

/** JSON output extraction config for a monitor (`extract`). */
export interface MonitorExtract {
  /** A JSON Schema with `"type": "object"` or `"array"` at the top (at most 5,000 characters). */
  schema: Record<string, any>;
}

export interface MonitorCreateOptions {
  /**
   * What to watch for, in plain language, 1-2,000 characters. The same query
   * can back several monitors when their other settings differ; an identical
   * monitor is refused with `monitor_exists`.
   */
  query: string;
  /** An optional label of 1-120 characters. It does not affect matching. */
  name?: string | null;
  /** Pin the monitor to these sources. `null` or omitted: every source available to you. */
  sources?: MonitorSource[] | null;
  /** `false` creates the monitor paused. Default `true`. */
  active?: boolean;
  /** Where alerts are POSTed, signed with the monitor's `webhook_secret`. `https` only, a public host. */
  webhookUrl?: string | null;
  /** When the monitor pauses itself: an ISO 8601 time with a time zone, in the future and at most 366 days ahead. */
  pauseAt?: string | null;
  /** Email every match as it happens, or one digest email per run with a `digest` and research off. Refused on a research digest. */
  emailAlerts?: boolean;
  /**
   * Account emails of organization members who receive alert emails (at most 20).
   * `null` sends to the monitor owner only. Replaces the owner when set.
   */
  emailRecipients?: string[] | null;
  /** `null` or omitted: each match is delivered as it happens. An object: matches are batched into a digest. */
  digest?: MonitorDigestOptions | null;
  /** `null` or omitted: no research. An object (`{}` for the defaults): DeepResearch runs on matches. */
  deepResearch?: MonitorDeepResearchOptions | null;
  /**
   * Return structured JSON for each match instead of running DeepResearch (`extracted` on the alert).
   * Cannot be combined with `deepResearch` or `digest`. Billed per match.
   */
  extract?: MonitorExtract | null;
}

/**
 * Only the fields you send change. `digest: null` and `deepResearch: null` turn
 * that feature off. Inside an object, only the keys you send change, except
 * `deepResearch.settings`, which is replaced whole.
 */
export interface MonitorUpdateOptions {
  query?: string;
  name?: string | null;
  sources?: MonitorSource[] | null;
  active?: boolean;
  /** A different URL returns a new `webhook_secret`; `null` removes the webhook and its secret. */
  webhookUrl?: string | null;
  pauseAt?: string | null;
  /** Email every match as it happens, or one digest email per run with a `digest` and research off. Refused on a research digest. */
  emailAlerts?: boolean;
  /** Account emails of organization members (at most 20). `null` or `[]` reverts to the monitor owner only. */
  emailRecipients?: string[] | null;
  /** An object turns the digest on or changes its schedule; `null` delivers each match as it happens. */
  digest?: MonitorDigestOptions | null;
  /** An object turns research on or changes it; `null` turns it off (the stored mode, query and settings come back when it is on again). */
  deepResearch?: MonitorDeepResearchOptions | null;
  /** Set or update JSON output extraction schema, or `null` to remove it. */
  extract?: MonitorExtract | null;
}

export interface MonitorListOptions {
  /** 1-100. Default 50. */
  limit?: number;
  /** 0-10,000. Default 0. */
  offset?: number;
}

export interface MonitorAlertsListOptions {
  /** Only alerts of this monitor. */
  monitorId?: string;
  /** Only alerts with this status. */
  status?: MonitorAlertStatus;
  /** Inclusive, on `matched_at`. An ISO 8601 date or date-time; a date-time without an offset is UTC. */
  since?: string;
  /** Exclusive, and after `since`. */
  until?: string;
  /** 1-100. Default 50. */
  limit?: number;
  /** 0-100,000. Default 0. */
  offset?: number;
}

export interface MonitorFeedbackOptions {
  /** `true`: a good match. `false`: it should not have matched. */
  isMatch: boolean;
  /** Why, in a sentence. Up to 1,000 characters. */
  feedback?: string | null;
}

export interface MonitorFeedbackListOptions {
  /** 1-1,000. Default 100. */
  limit?: number;
}

/** The `digest` object of a monitor, as the API returns it. */
export interface MonitorDigest {
  every: MonitorDigestEvery | (string & {});
  /** `HH:00` on the clock of `timezone`. */
  at: string;
  timezone: string;
  /** Weekdays (1-7) or days of the month (1-28); `null` for a daily digest. */
  days: number[] | null;
  /** When the next digest runs (UTC), or `null` while the monitor is paused. */
  next_run_at: string | null;
}

/** The `deep_research` object of a monitor, as the API returns it. */
export interface MonitorDeepResearch {
  mode: string;
  query: string | null;
  settings: Record<string, any>;
}

/**
 * Why the system paused a monitor: the creating key's spend cap or the organisation's
 * balance cannot pay its charges, or (from 1 January 2027) the organisation has no subscription
 * plan. Open, so a reason the API adds later still type checks.
 */
export type MonitorPausedReason = OpenString<"spend_cap_reached" | "insufficient_credits" | "subscription_required">;

export interface Monitor {
  id: string;
  name: string | null;
  query: string;
  /** `null` means every source. */
  sources?: string[] | null;
  active: boolean;
  webhook_url: string | null;
  pause_at?: string | null;
  /**
   * Set only when the system paused the monitor because the key that created it hit its
   * spend cap (`"spend_cap_reached"`) or the organisation ran out of credits
   * (`"insufficient_credits"`), or, from 1 January 2027, the organisation has no subscription plan
   * (`"subscription_required"`). `null` while active and when you paused it yourself.
   */
  paused_reason?: MonitorPausedReason | null;
  email_alerts?: boolean;
  /** Active member emails receiving alert emails, or `null` for the monitor owner only. */
  email_recipients?: string[] | null;
  /** `null`: each match is delivered as it happens. An object: matches are batched into a digest on this schedule. */
  digest: MonitorDigest | null;
  /** `null`: no research. An object: DeepResearch runs on matches (one task per match, or per digest run). */
  deep_research: MonitorDeepResearch | null;
  /** JSON output extraction schema, or `null` when not configured. */
  extract?: MonitorExtract | null;
  /** What the monitor is charged per UTC day while active. JSON output is charged on top, per match. */
  pricing?: MonitorPricing;
  /** Only in the response that generated it: create with a `webhookUrl`, a change of `webhookUrl`, and rotate. Store it then. */
  webhook_secret?: string;
  created_at: string;
  updated_at: string;
}

/** One tracked field that changed since the trial's previous registry revision. */
export interface MonitorClinicalTrialChange {
  field: string;
  from: unknown;
  to: unknown;
}

/**
 * Structured facts of a `clinicaltrials` alert. One alert is one registry
 * revision (a new registration or an update), so a study can alert more than once.
 */
export interface MonitorClinicalTrial {
  nct_id: string | null;
  /** `true` for a new registration, `false` for an update. */
  is_new: boolean | null;
  overall_status: string | null;
  /** `[]` when unknown. */
  phases: string[];
  study_type: string | null;
  enrollment: number | null;
  sponsor: string | null;
  first_post_date: string | null;
  primary_completion_date: string | null;
  completion_date: string | null;
  results_first_post_date: string | null;
  has_results: boolean | null;
  /** What changed since the previous revision: `[]` for a new registration or routine edit, `null` when no earlier revision was stored yet. */
  changes: MonitorClinicalTrialChange[] | null;
}

/** Structured facts of a `patents_us` / `patents_eu` alert. */
export interface MonitorPatent {
  /** `US:<number>` or `EP:<number>`. */
  patent_uid: string | null;
  patent_number: string | null;
  /** B1/B2 a grant, A1/A2 an application. */
  kind_code: string | null;
  assignee: string | null;
  filing_date: string | null;
  /** IPC classification. */
  ipc: string | null;
}

export interface MonitorAlertItem {
  title: string | null;
  /** `null` for a source with no public link per item. */
  url: string | null;
  authors: string[];
  published_at: string | null;
  doi: string | null;
  source: string | null;
  categories: string[];
  journal: string | null;
}

export interface MonitorFeedback {
  alert_id: string;
  item_title: string | null;
  is_match: boolean;
  feedback: string;
  created_at: string;
}

export interface MonitorAlert {
  id: string;
  /** `null` once the monitor is deleted. */
  monitor_id: string | null;
  monitor_name: string | null;
  query: string;
  /**
   * The same for every version of one story from a source that revises its
   * items, so you can fold those alerts together. `null` for other sources.
   */
  story_id?: string | null;
  item: MonitorAlertItem;
  /** How well the item matched the query, from 0 to 1. `null` when no score was recorded. */
  score: number | null;
  status: MonitorAlertStatus;
  status_reason: string | null;
  /** Set once research has started. Poll it with the key that created the monitor. */
  deepresearch_id: string | null;
  /** For JSON output monitors: the item extracted into the monitor's schema (`null` until read). */
  extracted?: any;
  /** `clinicaltrials` alerts only: the trial's structured facts. */
  clinical_trial?: MonitorClinicalTrial;
  /** `patents_us` / `patents_eu` alerts only: the patent's structured facts. */
  patent?: MonitorPatent;
  matched_at: string;
  started_at: string | null;
  feedback?: MonitorFeedback | null;
}

/**
 * The fields of a failed Monitor call. `error` is one readable string; the
 * rest are set when the API sent them (an RFC 9457 problem), so you can
 * branch on `code`.
 */
export interface MonitorErrorFields {
  error?: string;
  /** A stable error code, such as `monitor_exists` or `subscription_required`. */
  code?: string;
  /** The HTTP status of the failed call. Not set when no response arrived. */
  httpStatus?: number;
  hint?: string;
  retryable?: boolean;
  requestId?: string;
  fieldErrors?: { field: string; error: string }[];
  recovery?: Record<string, any>;
  rateLimit?: RateLimitDetail;
}

/** What every Monitor method returns when the call fails. */
export interface MonitorErrorResponse extends MonitorErrorFields {
  success: false;
  error: string;
}

export interface MonitorResponse extends MonitorErrorFields {
  success: boolean;
  monitor?: Monitor;
}

export interface MonitorListResponse extends Omit<MonitorResponse, "monitor"> {
  monitors?: Monitor[];
  has_more?: boolean;
}

export interface MonitorDeleteResponse extends Omit<MonitorResponse, "monitor"> {
  id?: string;
  deleted?: boolean;
}

export interface MonitorWebhookTestResponse extends Omit<MonitorResponse, "monitor"> {
  /** `true` when your receiver answered with a 2xx. */
  delivered?: boolean;
  /** Your receiver's HTTP status, or `null` when it could not be reached. */
  receiver_status_code?: number | null;
  /** Why delivery failed (for example `http 500`), or `null`. Named apart from `error`, which means the call itself failed. */
  receiver_error?: string | null;
}

export interface MonitorAlertResponse extends Omit<MonitorResponse, "monitor"> {
  alert?: MonitorAlert;
}

export interface MonitorAlertsListResponse extends Omit<MonitorResponse, "monitor"> {
  alerts?: MonitorAlert[];
  has_more?: boolean;
}

export interface MonitorFeedbackResponse extends Omit<MonitorResponse, "monitor"> {
  /** The saved entry (submit) or the entry for the alert, `null` when none was given (get). */
  feedback?: MonitorFeedback | null;
}

export interface MonitorFeedbackListResponse extends Omit<MonitorResponse, "monitor"> {
  feedback?: MonitorFeedback[];
  has_more?: boolean;
}

export interface MonitorFeedbackDeleteResponse extends Omit<MonitorResponse, "monitor"> {
  alert_id?: string;
  deleted?: boolean;
}

/** A header value as Node, Express or Next.js hands it over: one string, a list, or nothing. */
export type WebhookHeaderValue = string | string[] | null | undefined;

export interface MonitorWebhookVerifyOptions {
  /** The `webhook-id` header. Set it to verify the Standard Webhooks `webhook-signature`; leave it out to verify `X-Valyu-Signature`. */
  webhookId?: WebhookHeaderValue;
  /** How far the timestamp may be from now, in seconds. Default 300. `null` skips the check. */
  toleranceSeconds?: number | null;
  /** The current time in seconds since the epoch, for tests. */
  now?: number;
}

// ---------------------------------------------------------------------------
// Workflow monitor triggers (activations)
// ---------------------------------------------------------------------------

/** A monitor trigger block of a definition. It says what a monitor watches for. The API builds the extract schema from the workflow inputs. */
export interface WorkflowTriggerBlock {
  kind: "monitor";
  /** Display only. */
  label?: string;
  /** 1 to 2,000 characters of fixed text. */
  query: string;
  /** For example `arxiv`, `pubmed`, `biorxiv`, `ap`, `clinicaltrials`. Without it, every source the organisation can use. */
  sources?: string[];
}

/** `paused` is a pause by the owner (`pause_reason` says so); the `paused_*` states are automatic. */
export type WorkflowActivationStatus =
  | "off"
  | "active"
  /** The owner paused it (`activations.pause`). */
  | "paused"
  | "paused_failures"
  | "paused_credits"
  | "paused_definition"
  | "paused_conflict";

export type WorkflowActivationEventStatus =
  | "started"
  | "failed_missing_input"
  | "capped"
  | "held"
  | "dropped"
  | "duplicate"
  | "failed_to_start"
  | "skipped_credits"
  | "skipped_off";

/** The monitor trigger of one workflow. */
export interface WorkflowActivation {
  id: string;
  consecutive_failures?: number;
  created_by_key_id?: string;
  workflow: { name: string; version: number; owner_org: string | null };
  /** True only when `status` is `active`. */
  enabled: boolean;
  status: WorkflowActivationStatus;
  pause_reason?: string;
  daily_cap: number | null;
  options: Record<string, any>;
  blocks: { id: string; label?: string; query?: string; sources?: string[] | null }[];
  /** Counts for the current UTC day. */
  today: { day: string; events: number; started: number; failed_missing_input: number; capped: number; runs_counted_by_cap: number };
  last_runs: { run_id: string; alert_id: string; at: string }[];
  warnings: { code: string; message: string }[];
  needs_allow_publish?: boolean;
  needs_allow_ultrasearch?: boolean;
  /** Create only: the provisional price range of one run. */
  estimate?: Record<string, any>;
  /** After a version move: the blocks that were added, removed, changed or kept. */
  diff?: WorkflowBlockDiff;
  monitor_warnings?: { code: string; block: string; message: string }[];
  /** Shown once, when `webhook_url` is set or changed. */
  webhook_secret?: string;
  created_at: string;
  updated_at: string;
}

export interface WorkflowBlockDiff {
  from_version: number;
  to_version: number;
  unchanged: string[];
  changed: { id: string; changes: ("query" | "sources" | "schema")[] }[];
  added: string[];
  removed: string[];
  schema_changed: boolean;
}

/** One match of a monitor and what the trigger did with it. */
export interface WorkflowActivationEvent {
  alert_id: string;
  block_id: string;
  status: WorkflowActivationEventStatus;
  /** The run, when one started. */
  run_id: string | null;
  /** For `duplicate`: the run of the block that matched the item first. */
  merged_into: string | null;
  missing_inputs: string[];
  reason: string | null;
  /** The matched item. It has no text. */
  item: { title?: string; url?: string; source?: string; published_at?: string };
  test: boolean;
  created_at: string;
  updated_at: string;
}

export interface WorkflowActivationListOptions {
  /** Only the activation of this workflow name. */
  workflow?: string;
  /** For example `active`, `off`, `paused` or a `paused_*` state. */
  status?: string;
  limit?: number;
  cursor?: string;
}

export interface WorkflowActivationCreateOptions {
  /** The name of the saved workflow. One activation for each workflow. */
  workflow: string;
  /** The owner of the workflow, when it is not your organisation. */
  ownerOrg?: string;
  /** Sent as the `Idempotency-Key` header. The same key and request answers the activation again. */
  idempotencyKey?: string;
  /** The version to pin. Without it, the newest. */
  version?: number;
  /** `false` saves the trigger off. The default is `true`. */
  enabled?: boolean;
  /** The most runs for each UTC day (1 to 10,000). Without it, no cap. */
  dailyCap?: number;
  modules?: Record<string, boolean>;
  /** The name of each run. Use `{date}` (YYYY-MM-DD), `{time}` (HH:MM) and `{title}` (the matched item). All times are UTC. */
  runName?: string;
  allowPublish?: boolean;
  allowUltrasearch?: boolean;
  /** An HTTPS URL for the run webhooks. The answer then has `webhook_secret`, shown once. */
  webhookUrl?: string;
}

export interface WorkflowActivationUpdateOptions {
  /** Move to this version. */
  version?: number;
  /** A number sets the cap. `null` clears it. */
  dailyCap?: number | null;
  modules?: Record<string, boolean>;
  runName?: string;
  allowPublish?: boolean;
  allowUltrasearch?: boolean;
  /** `null` removes the URL. */
  webhookUrl?: string | null;
  /** The owner of the workflow, when it is not your organisation. */
  ownerOrg?: string;
}

export interface WorkflowActivationEventsOptions {
  status?: WorkflowActivationEventStatus;
  limit?: number;
  cursor?: string;
  ownerOrg?: string;
}

export interface WorkflowActivationTestOptions {
  /** Must be `true`. A test run is a real, paid run. The API refuses the call without it. */
  confirm: true;
  /** One value for each input, as a monitor would read them from a match. */
  sample: Record<string, any>;
  /** A trigger block id. Without it, the first block. */
  block?: string;
  /** 8 to 128 printable characters. A repeat with the same key returns the same run. */
  idempotencyKey?: string;
  ownerOrg?: string;
}

export interface WorkflowTriggerPreviewOptions {
  definition?: WorkflowDefinition;
  /** A saved definition. */
  name?: string;
  version?: number;
}
