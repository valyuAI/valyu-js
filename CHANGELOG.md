# Changelog

## 2.13.2

- Security: the `axios` dependency is now `^1.22.0` (was `^1.18.1`). This removes the known axios advisories from what the SDK installs.
- `runs.approveCheckpoint()` takes `items` for per-item review of a for-each step: `{ approveAll, decisions }` (approve, drop or edit each item). `runs.getCheckpoint()` has a type, `WorkflowCheckpoint`, with `item_steps`: each item has `key`, `status` and `decision`.
- Types: the `list` input type (`WorkflowListItem`, with `item` and `max_items`) and `ui` on inputs; `WorkflowForEach.path` is optional, and `from` can be `inputs.<name>`; `previous_run` on a research step (`WorkflowPreviousRun`); `WorkflowRun.previous_run_id`; `cost_credits` on a run step; `usd` in the rows of `WorkflowEstimate.for_each`.
- New `workflows.schedules`: `create`, `list`, `get`, `update`, `delete`, `pause`, `resume`, `runNow` and `preview`. A schedule runs a saved workflow version with fixed inputs on a cadence (a fixed form or cron) in a time zone. A schedule takes no `tier`, no upload in `inputs`. New exported types `WorkflowSchedule`, `WorkflowScheduleCreateOptions`, `WorkflowScheduleUpdateOptions`, `WorkflowScheduleListOptions`, `WorkflowScheduleTrigger`, `WorkflowCadence`, `WorkflowScheduleStatus`, `WorkflowMissedPolicy` and `WorkflowRunTrigger`. `WorkflowRunSummary` has the optional `trigger`.
- Workflow schedules: `workflows.schedules.create()` and `update()` take `webhookUrl`. Each run that the schedule starts sends its webhooks to that URL, signed with the secret of the schedule. The create, and an update with a new URL, return `webhook_secret` once. `webhookUrl: null` on update removes the URL; leaving it out keeps it. A read or a list never shows the secret. New type `WorkflowRunWebhookPayload`; the payload of a scheduled run has `schedule_id`.
- Workflow loops: a definition can have `loops`. A loop repeats 1 to 5 steps, 2 to 5 rounds, and stops early on `until` (a test on `output_data`, or a verify step). `carry` passes the data of the round before. New types `WorkflowLoop`, `WorkflowLoopUntil`, `WorkflowLoopCarry`, `WorkflowRunLoopView` and `WorkflowStepLoopMark`. A run read has `loops`, each run step can have `loop` and `skip_reason`, and `WorkflowEstimate` has `loops`.
- Workflow loops: `carry[step].previous` is one ref or a list of 1 to 3 refs with no repeat. A ref is `<step>.output_data`, `<step>.report` (the report of a research body step) or `<verify step>.findings` (what a verify step found, as a JSON file with `corrections` and `open_questions`). For a verify loop, carry `["<step>.report", "<loop>_until.findings"]`. `WorkflowLoopCarry.previous` is `string | string[]`.
- Workflow output steps: `WorkflowOutputType` has `"pdf"`. A `pdf` output step (`program: "agent"`) lays out the bound reports as a PDF and needs at least one report input. `instructions` is optional for it. Read the file with the ref `<step>.file`.
- Workflows: the verify tier is set on each verify step in the workflow, not per run. The `tier` option of `workflows.runs.start` and `workflows.runs.estimate` is deprecated. It is still accepted, the SDK logs a warning once and does not send it.
- Monitor triggers for graph workflows: `workflows.activations` (every call after `create` takes the activation `id`). A workflow with `triggers` blocks starts one run for each match of its monitors. Methods: `create`, `get`, `update`, `delete`, `on`, `off`, `diff`, `events`, `test`, `list` and `previewTriggers`. `test()` starts a real, paid run, so its `confirm` option must be `true`. `update()` clears the daily cap with `dailyCap: null`.
- New exported types: `WorkflowTriggerBlock`, `WorkflowActivation`, `WorkflowActivationEvent`, `WorkflowActivationStatus`, `WorkflowActivationEventStatus`, `WorkflowBlockDiff` and the option types of each method. `WorkflowDefinition` has an optional `triggers` field.
- New canonical-path methods. `workflows.definitions.listPage()` (`GET /workflows/definitions`, `{ definitions, next_cursor }`), `versionsPage()` (`.../{name}/versions`, paged), `forkFrom(name, { ownerOrg, version, newName })` (`.../{name}/fork`) and `validateTriggers()` (`.../validate/triggers`). The old `definitions` methods are unchanged and call the same paths as before. `definitions.canonical` has every definition operation (`list`, `get`, `versions`, `save`, `validate`, `validateTriggers`, `setLayout`, `share`, `delete`, `fork`) on the canonical paths, with the same names as the Python SDK.
- New run methods: `runs.forkPreview(runId, options)` (`POST /runs/{id}/fork-preview`, free), `runs.fork(runId, options)` (`POST /runs/{id}/fork`; options are the `runs.start` options plus `forceRerun`, `review`, `planDigest`), `runs.delete(runId)` (`DELETE /runs/{id}`; a 202 answer has `pending` and `retry_after`), `runs.findings(runId, stepId)`, `runs.findTask(taskId)` (`GET /tasks/{id}`), `runs.getShare(runId)` and `runs.setShare(runId, { public })`. `runs.list()` takes `terminal: true`.
- `workflows.activations` is keyed by the activation `id`: `create({ workflow, ... })`, `get(id)`, `update(id, ...)`, `delete(id)`, `on(id)`, `off(id)`, `diff(id, version)`, `events(id)`, `test(id, ...)`. New: `pause(id)` and `resume(id)`. `list()` takes `workflow` and `status`, and answers `monitors_used` and `monitors_limit`. `previewTriggers()` calls `/definitions/validate/triggers`. `WorkflowActivationStatus` has `paused`.
- `idempotencyKey` (the `Idempotency-Key` header) on `runs.fork`, `runs.retry`, `schedules.create` and `activations.create`, as on `runs.start` and `schedules.runNow`.
- Response headers on a workflow result, only when the API sent them: `idempotentReplayed` (`Idempotent-Replayed`), `retryAfter` (`Retry-After`, in seconds; a failed call also has it, so a 429 says how long to wait) and `etag`. Existing fields are unchanged.
- `runs.get(runId, { ifNoneMatch })` sends `If-None-Match`. On a 304 the result is `{ success: true, notModified: true, etag }`. `runs.wait()` now reads with the ETag and waits at least the `Retry-After` time that the API sends.
- Types: `id` on `WorkflowRunSummary` (the same as `run_id`), `next_cursor` can be `null` on lists, and new `WorkflowResponseMeta`, `WorkflowDefinitionListPageOptions`, `WorkflowDefinitionListItem`, `WorkflowDefinitionVersionsPageOptions`, `WorkflowDefinitionForkFromOptions`, `WorkflowTriggerPreview`, `WorkflowForkRunOptions`, `WorkflowForkPreview`, `WorkflowRunDeleteResult`, `WorkflowTaskLocation`, `WorkflowRunShare`, `WorkflowRunGetOptions`, `WorkflowActivationListOptions`, `WorkflowStepFindings` (the answer of `runs.findings`). Run, step and activation types list the fields that the API documents (for example `forked_from`, `fork`, `reused_from`, `findings_url`, `consecutive_failures`).

## 2.13.1

- Monitors work with every API key, including budget-capped keys. A monitor's charges count against the spend cap of the key that created it, so a capped key is the simplest way to bound what a monitor can spend.
- `monitor.create` and `monitor.resume` can fail with HTTP 402 and `code` `"spend_cap_reached"` (raise the creating key's spend cap) or `"insufficient_credits"` (top up) when today's charge cannot be paid; `error` ends with the API's hint on what to do.
- `Monitor.paused_reason` and `MonitorPausedReason` document `"spend_cap_reached"` and `"insufficient_credits"` alongside `"subscription_required"`: the system pauses a running monitor when the creating key's cap or the organisation's balance cannot pay, and emails the owner once. `paused_reason` is `null` while active and when you paused it yourself.
- Monitor webhooks can carry `monitor.paused` (`{ type, monitor_id, paused_reason, paused_at }`), sent once per pause.

## 2.13.0

- New `valyu.monitor` namespace for the Monitor API: standing queries that new papers, preprints, clinical trials and patents are scored against. `monitor.create`, `list`, `get`, `update`, `delete`, `pause`, `resume`, `testWebhook` and `rotateWebhookSecret`; `monitor.alerts.list` and `get`; `monitor.feedback.submit`, `get`, `delete` and `list`. `pause(id)` and `resume(id)` are shorthands for `update(id, { active: false })` and `update(id, { active: true })`. Options are camelCase and are sent as the API's snake_case; responses keep the API's field names.
- A monitor's features are independent and each is `null` when off: `digest` (`{ every, at, timezone, days }`) batches matches on a schedule instead of delivering each as it happens, and `deepResearch` (`{ mode, query, settings }`) runs DeepResearch on matches. `{}` turns either on with its defaults; on `update`, `null` turns it off and is sent as JSON `null`. Responses carry `digest` (with `next_run_at`) and `deep_research`, each an object or `null`.
- Monitor failures return `success: false` with a readable `error` and, when the API sent them, `code`, `httpStatus`, `hint`, `retryable`, `requestId`, `fieldErrors` and `recovery`. `httpStatus` matches the workflows and edit errors. A 429 on `monitor.create()` is retried like the other create calls. When the API sends a `hint`, `error` ends with it. An option key the SDK does not know (such as `monitor_id` or `webhook_url`) returns `success: false` naming the camelCase key, without sending a request. `testWebhook` returns `{ success, delivered, receiver_status_code, receiver_error }`.
- New `verifyMonitorWebhookSignature(payload, signature, timestamp, secret, options?)`. It checks either signature a Monitor webhook carries: the Standard Webhooks `webhook-signature` (pass the `webhook-id` header as `options.webhookId`; one or more space-separated `v1,<base64>` values, keyed by the base64-decoded `webhook_secret`, with or without `whsec_`) or the `X-Valyu-Signature` (`sha256=` plus a hex HMAC of `<timestamp>.<body>`). It rejects a timestamp more than 5 minutes from now unless you set `toleranceSeconds`. Header values can be passed straight from `req.headers` (`string | string[] | undefined`) or `headers.get()`. It returns `false`, and never throws, for a missing, repeated or malformed header, non-ASCII input, a secret that is not base64 or an invalid timestamp.
- `verifyContentsWebhookSignature` returns `false` instead of throwing for a missing or non-ASCII signature.
- Alert types: `score` is `number | null`, and `story_id` (the same for every version of one revised story) is optional.
- Monitor is available on every plan until 1 January 2027, billed in credits; from then it needs a subscription plan. From 1 January 2027 every Monitor call (`create` and `resume` included) returns HTTP 403 `subscription_required` with `recovery.upgrade_url` for an organisation without one, and its monitors pause with `paused_reason: "subscription_required"`.
- Creating a monitor, or turning research or JSON output on, needs an API key without a spend cap. `Monitor` has an optional `paused_reason`, the reason the system paused it (such as `"subscription_required"`, or another string the API adds later); it is `null` while active or when you paused it.
- New exported types: `Monitor`, `MonitorAlert`, `MonitorFeedback`, `MonitorCreateOptions`, `MonitorUpdateOptions`, `MonitorDigest`, `MonitorDigestOptions`, `MonitorDigestEvery`, `MonitorPausedReason`, `MonitorDeepResearch`, `MonitorDeepResearchOptions`, `MonitorErrorResponse`, `MonitorWebhookVerifyOptions`, `WebhookHeaderValue` and the response types.

## 2.12.3

- New graph workflows API. `workflows.definitions` has `list`, `get`, `versions`, `validate`, `save`, `setLayout`, `fork`, `share`, `delete` and `programs`. `workflows.runs` has `start`, `estimate`, `get`, `wait` (poll until the run ends or waits at a checkpoint), `list`, `cancel`, `retry`, `stepData`, `stepReport`, `stepItems`, `getCheckpoint`, `approveCheckpoint` and `downloadOutput`. `workflows.uploads.sign` signs an upload URL for a large file input, and `workflows.uploads.upload` signs and sends the bytes. A failed call returns `{ success: false, error, code, httpStatus, fields, details }`. The `error` text holds the error code and each issue with its code, step and path, for example `ref_old_form (step F1, path steps.F1.inputs.0)`.
- New exported types for definitions, steps, bindings, `for_each`, custom agent settings and runs.
- `WorkflowDefinition` has an optional `client_data` object. The SDK sends and returns it as it is.
- The task template methods (`workflows.list`, `get`, `versions`, `preview`, `create`, `update`, `delete`) are marked `@deprecated`. They keep working. Use the new methods.

## 2.12.2

- DeepResearch: new `tools.ultrasearch` option on `deepresearch.create()`. Pass `true` for the default spend cap, or `{ max_usd: number }` for your own cap in US dollars (above 0). `false` or omitted leaves it off. Ultrasearch works in `heavy` and `max` modes only, and the API refuses it on a task with a historical date bound. The SDK rejects a `max_usd` that is not a finite number above 0. Its charges appear as ordinary lines in `cost_breakdown.tools` and `cost_breakdown.datasets`. The response `tools` field can echo `ultrasearch`. New exported `UltrasearchConfig` type.
- DeepResearch: new response fields in the types: `structured_report`, `sources[].locations`, `ignored_fields` and `error_message`. The image type also accepts `attachment`. New helpers `effectiveMode()`, `effectiveOutputFormats()` and `effectiveCostDetail()`.
- Response types no longer expose internal fields. `DeliverableResult.s3_key`, `DeepResearchSource.org_id`, `doc_id` and `source_id`, and `DeepResearchBatch.organisation_id`, `api_key_id` and `credit_id` are removed. The SDK also drops these keys if a DeepResearch response still carries them.
- DeepResearch: `batch.create()` accepts an optional `tasks` array to create a batch with its tasks.
- **Behavior change:** `deepresearch.create()` now sends `mode: "standard"` when you pass no `mode` (or `model`). It sent `"fast"` before. `standard` is the API default (100 credits; `fast` is 25). To keep the old behavior, pass `mode: "fast"`.
- `search()`: new `scopePolicy` option (`"advisory"` or `"strict"`) and `SearchResponse.source_scope` receipt. New `hlsCoverage` option (`"hls"` or `"increased_coverage"`). New `excludedSources` option, an alias of `excludeSources`.
- `SearchResult` gains `crawl_date`. `ContentResultSuccess` gains `id`, `doi`, `authors`, `citation_count` and `structured_metadata`.
- DeepResearch: new `search.referenceDate` (sent as `reference_date`) for `create()` and `batch.create()`. `DeepResearchSource` gains `locations` (passage-level citations).
- New `datasources.search(query, { limit })` for semantic datasource search. `Datasource` gains `required_plan`, `access_modes`, `geography`, `capabilities` and `data_source`. `datasources.list()` returns `total_count`.
- The `"lite"` DeepResearch mode stays in the `DeepResearchMode` type but is marked `@deprecated`. Use `"standard"`.
- The `model` option of `deepresearch.create()` and `batch.create()` is marked `@deprecated`. Use `mode`. The SDK sends its value as `mode`.
- `category` is marked deprecated (use `instructions`). Docs: corrected `maxPrice`, `maxNumResults` and `searchType` descriptions and the DeepResearch method table.

## 2.12.1

- Edit records from `deepresearch.edit()`, `getEdit()`, `listEdits()` and `waitForEdit()`, the `active_edit` on status responses, and `listVersions()` entries now contain only their documented fields. `progress` carries `step`. `DeepResearchEditRecord` types `instruction`, `progress`, `citations` and `mode`; `DeepResearchVersion` types `restored_from`.

## 2.12.0

- DeepResearch report editing. Make small, targeted edits to a finished DeepResearch report or deliverable with a plain-language instruction. Untouched text stays exactly as it was, citations stay consistent, and every edit creates a new version you can restore.
- New `deepresearch.edit(taskId, { instruction, target, focus, baseVersion, citations, waitSeconds, idempotencyKey })`. The SDK sends only the options you set; `idempotencyKey` goes in the `Idempotency-Key` header. With `waitSeconds` (0 to 20) a quick edit returns its finished record; otherwise `status` is `"running"`.
- New `deepresearch.getEdit()`, `listEdits()` and `waitForEdit(taskId, editId, { pollInterval, maxWaitTime })`. `waitForEdit()` returns the edit once it is `applied`, `declined` or `failed`, follows `retry_after_seconds`, and retries network errors, 429 and 5xx (default limit 10 minutes).
- New `deepresearch.listVersions()` and `restoreVersion(taskId, version)`. `status(taskId, { version })` reads one version of the report.
- Failed edit, versions and restore requests return `{ success: false, error, code, httpStatus }`, plus `candidates` for `focus.ambiguous`, `active_edit_id` for `edit.in_progress` and `retry_after_seconds` for `edit.busy`.
- Status responses gain optional `editable`, `version`, `version_count`, `revised_at`, `active_edit` and `is_latest`.
- New exported types: `DeepResearchEditOptions`, `DeepResearchEditTarget`, `DeepResearchEditFocus`, `DeepResearchEditRecord`, `DeepResearchEditResponse`, `DeepResearchEditErrorResponse`, `DeepResearchEditDecline`, `DeepResearchEditFailure`, `DeepResearchFocusCandidate`, `DeepResearchVersion`, `DeepResearchVersionListResponse`, `DeepResearchRestoreVersionResponse`, `DeepResearchStatusOptions`, `WaitForEditOptions` and related code types.

## 2.11.9

- DeepResearch deliverables accept two new types: `"html"` and `"json"`.
- New optional `schema` field on a `json` deliverable: a JSON Schema (draft 2020-12 by default, draft-07 with a `$schema` header) that the produced file must validate against. The SDK sends it unchanged. The API ignores it on other types, and returns 400 `DELIVERABLE_SCHEMA_INVALID` for an invalid schema. Without a schema, the file has the default shape `{title, as_of, summary, key_findings, tables, sources}`.

## 2.11.8

- Deprecation: the Answer API stops working on 2026-12-17, when the endpoint returns HTTP 410. `answer()` still works as before, but now logs a one-time `console.warn` per process. The `Answer*` types are marked `@deprecated`. Use DeepResearch with `mode: "instant"`, or `search()` plus your own LLM. Migration guide: https://docs.valyu.ai/api-reference/endpoint/answer#migrate-from-answer

## 2.11.7

- DeepResearch status responses gain optional fields: `cost_credits`, `cost_breakdown_credits`, `cost_detail` (line-by-line tool and dataset costs), `pending_deliverables`, `research_output_formats` and `error_code`. `research_mode` is also typed on the status response.
- `DeepResearchCostBreakdown` gains optional `datasets`, `x_search`, `browse`, `ocr`, `urls` and `other_tools`, and accepts other numeric keys. New exported `DeepResearchCostDetail` types.
- `ImageMetadata` gains optional `chart_kind` (including `"stacked"` and `"slope"`). `title` and `created_at` are now optional on images, and `created_at` is optional on deliverables.
- Response enums accept unknown strings, so a new value from the API does not break your types: `status`, `mode`, `output_formats`, `image_type`, `chart_type`, and deliverable `type` and `status` (which now includes `"pending"`). New exported helper types `OpenString` and `Known*` types for the closed lists.
- New `skills` option on `deepresearch.create()`, for example `["forecasting"]`. The SDK sends it only when you set it.
- `mode: "lite"` (the old name of `standard`) is sent as `"standard"`, as the Python SDK does.
- `batch.list()` accepts a `{ batches: [...] }` body as well as a list.
- `DeepResearchCostBreakdown` types the v2 form: `datasets` as a list of lines, plus `base_usd`, `tools`, `total_usd`, `base_credits` and `total_credits`. `DeepResearchOutputFormat` includes `structured_report`.

## 2.11.6

- Successful `contents()` results gain `final_url`: the page the request ended on, when the URL redirected to a different page (for example a closed job posting that redirects to the careers page). It is not set when there was no redirect. A change of scheme, host case, `www.`, trailing slash or fragment is not a different page.

## 2.11.5

- DeepResearch: new `coverArt` option on `deepresearch.create()`, a cover picture for one report. It replaces the brand kit's cover art on the report PDF and PDF deliverable, and works without a kit. Pass `{ kind?, data | url, filename?, mediaType? }` (`kind` is `"image"` or `"pattern"`). PNG or JPEG, at most 2 MB, 800 px or more on the short side. A picture that cannot be used does not fail the task; the response `warnings` include `cover_art_not_used`. New exported `CoverArt` type.
- DeepResearch: `brandCollectionId` accepts `"none"` to opt a task out of your organization's default kit.

## 2.11.4

- Successful `contents()` results gain `http_status`. It is `404` when the page returned 404 but its body is a real page (`status` is `"success"` and the page is billed). It is not set for a normal page.

## 2.11.3

- New `maxAge` option for `contents()`: the oldest cached copy of a page, in seconds, that you accept. `0` forces a live crawl. Use an integer from 0 to 2592000 (30 days). Omit it for the default cache policy. The SDK sends `max_age` only when you set it. It also works with async jobs.
- Successful `contents()` results gain `cache_state` (`"hit"`, `"miss"` or `"stale"`) and `crawled_at` (ISO 8601 capture time, or `null`). New exported `CacheState` type.
- `ContentResultFailed.status` now includes `"not_found"`, the status of a page that returns 404 (`error` is `"Page not found (404)"`).

## 2.11.2

- New `warnings?: ResponseWarning[]` on `SearchResponse`, `AnswerSuccessResponse`, `AnswerStreamChunk` (metadata chunk), `DeepResearchCreateResponse` and `DeepResearchStatusResponse`. Each warning has `type`, `message` and optional `detail`; `type` is an open string, not a closed union. New exported `ResponseWarning` type. Older responses that send plain-string warnings are normalised to `{ type: "warning", message }`, and malformed entries are dropped instead of breaking the response.

## 2.11.1

- `search()`, `contents()`, `answer()`, `deepresearch.create()`, `batch.create()` and `batch.addTasks()` now automatically retry a 429 response. A 429 means the request was never accepted, so retrying it is always safe. Retries honor the server's `retry_after`/`Retry-After`, capped at 60 seconds per attempt; configure the count with `new Valyu(apiKey, baseUrl, { maxRateLimitRetries })` (default 2, `0` disables it).
- A failed `search()`, `contents()`, `answer()`, `deepresearch.create()`, `batch.create()` or `batch.addTasks()` response now carries a `rateLimit` field (`retryAfter`, `plan`, `limit`, `upgradeUrl`/`contactUrl`) when the failure was a 429, once retries are exhausted. New exported `RateLimitError` (thrown by the retry logic once exhausted) and `RateLimitDetail` type.
- `CreateBatchResponse` and `AddBatchTasksResponse` gain `message?: string`, matching the raw response data they already passed through at runtime (e.g. a DeepResearch concurrency-queue notice).
- New `includeImageLinks` option for `search()` and `contents()`. Set it to `false` to replace image markdown `![alt](url)` in result content with `[Image: alt]`; images with no alt text are removed. The SDK sends `include_image_links` only when the value is `false`. Default behavior does not change.

## 2.11.0

- DeepResearch: new `instant` mode (`mode: "instant"`) returns a short cited answer, typically in under 30 seconds. Human-in-the-loop checkpoints do not run in instant mode, and batches do not accept it (`batch.create()` types now exclude it). Create and status responses gain `research_mode`; for instant tasks, which the API reports through `research_mode` only, the SDK also sets `mode`.
- Fix: `deepresearch.wait()` passed the same HITL checkpoint to `onInteraction` repeatedly, and re-sent the response, while the status still showed a checkpoint that had already been answered. Each checkpoint is now offered once (again only if sending the response failed), and the poll interval applies after responding.
- DeepResearch, batch and workflow requests now time out after 120 seconds instead of waiting indefinitely on a stalled connection. Configure it with `new Valyu(apiKey, baseUrl, { timeout })`; `0` disables it.
- `deepresearch.stream()` accepts `{ maxWaitTime }` as a third argument and stops via `onError` with "Maximum wait time exceeded" once it passes (default 2 hours, as for `wait()`). It previously had no limit.
- Fix: error responses that carry only a `message` field now surface that message instead of a generic HTTP error.

## 2.10.5

- Fix: DeepResearch `create()` and `batch.create()` now send `search.countryCode` as `search.country_code`; it was previously dropped from the request.
- Fix: DeepResearch `create()` now sends `mcpServers[].allowedTools` and `mcpServers[].toolPrefix` as `allowed_tools` and `tool_prefix`, so the API applies them; they were previously sent in camelCase and ignored.

## 2.10.4

- DeepResearch: `files[].context` limit raised from 10,000 to 50,000 characters per file, with a new 100,000-character limit on the combined context across all files in a request.

## 2.10.3

- DeepResearch: conditional status polling. `status()`, `wait()` and `stream()` send the last `ETag` as `If-None-Match` and reuse the cached response on `304 Not Modified`. Servers that send no `ETag` are polled exactly as before.
- DeepResearch: `wait()` and `stream()` follow the server's `Retry-After` hint when no `pollInterval` is given (clamped to 1-30 seconds, default 5 seconds); an explicit `pollInterval` always wins.
- DeepResearch: a `Retry-After` on a 429/503 lengthens the jittered exponential backoff.
- DeepResearch: `onProgress` and stream progress callbacks are not repeated for a poll answered 304 Not Modified.
- Fix: the `X-Valyu-SDK-Version` header reported 2.10.1 in the 2.10.2 release; it now matches `package.json`.
