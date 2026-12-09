# Valyu JavaScript SDK

[![npm version](https://img.shields.io/npm/v/valyu-js.svg)](https://www.npmjs.com/package/valyu-js)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

Search and research APIs built for AI agents. Access web and proprietary data sources through Search, extract content from URLs, generate grounded answers, and run multi-step research with DeepResearch - all through a single SDK.

[Documentation](https://docs.valyu.ai) | [API Reference](https://docs.valyu.ai/api-reference) | [Platform](https://platform.valyu.ai)

## Installation

```bash
npm install valyu-js
```

## Quick Start

```typescript
import { Valyu } from "valyu-js";

const valyu = new Valyu(process.env.VALYU_API_KEY);

const response = await valyu.search("latest advances in transformer architectures", {
  maxNumResults: 5,
  searchType: "all",
});

for (const result of response.results) {
  console.log(result.title, result.url);
}
```

Get **$10 free credits** when you sign up at [platform.valyu.ai](https://platform.valyu.ai). No credit card required.

## APIs

### Search

Search across web and proprietary data sources with a single query.

```typescript
const response = await valyu.search("CRISPR gene therapy clinical trials 2026", {
  searchType: "proprietary",                    // "all", "web", "proprietary", or "news"
  maxNumResults: 10,                            // up to 20 results (more on request)
  includedSources: ["valyu/valyu-pubmed"],      // filter to specific sources
  includeAbstracts: true,                       // search the full PubMed abstract corpus
  startDate: "2026-01-01",                      // date filtering
  endDate: "2026-12-31",
});
```

<details>
<summary>All search parameters</summary>

| Parameter | Type | Default | Description |
|---|---|---|---|
| `query` | `string` | required | Search query |
| `searchType` | `string` | `"all"` | `"all"`, `"web"`, `"proprietary"`, or `"news"` |
| `maxNumResults` | `number` | `10` | Results to return. The API caps this at 20 unless your key has a higher limit; a larger value is lowered and the response carries a `max_num_results_capped` warning |
| `maxPrice` | `number` | - | Max cost of the whole request. Sent only when set; the API default is 1000 |
| `relevanceThreshold` | `number` | `0.5` | Min relevance score (0-1) |
| `includedSources` | `string[]` | `[]` | Sources to search |
| `excludeSources` | `string[]` | `[]` | Sources to exclude (`excludedSources` is an alias) |
| `startDate` | `string` | - | Start date (YYYY-MM-DD) |
| `endDate` | `string` | - | End date (YYYY-MM-DD) |
| `countryCode` | `string` | - | Country filter (e.g. `"US"`, `"GB"`) |
| `responseLength` | `string \| number` | - | `"short"`, `"medium"`, `"large"`, `"max"`, or character count |
| `includeAbstracts` | `boolean` | `false` | Search PubMed's complete abstract corpus instead of full-text papers |
| `includeImageLinks` | `boolean` | `true` | When `false`, image markdown `![alt](url)` in result content becomes `[Image: alt]`; images with no alt text are removed |
| `category` | `string` | - | Deprecated. Use `instructions` instead |
| `scopePolicy` | `string` | `"advisory"` | `"strict"` searches exactly the datasets in `includedSources`; the response then carries `source_scope` |
| `hlsCoverage` | `string` | `"hls"` | `"increased_coverage"` blends Wiley HLS with open-access biomedical literature |

</details>

### Contents

Extract clean, structured content from URLs. Supports sync (1-10 URLs) and async (up to 50 URLs) modes.

```typescript
// Basic extraction
const response = await valyu.contents(["https://arxiv.org/abs/2301.00001"]);

// With AI summarization
const response = await valyu.contents(["https://example.com/article"], {
  summary: true,
  responseLength: "medium",
});

// Replace image links with their alt text
const response = await valyu.contents(["https://example.com/article"], {
  includeImageLinks: false,   // `![alt](url)` becomes `[Image: alt]`; also available on search()
});

// Structured data extraction with JSON schema
const response = await valyu.contents(["https://en.wikipedia.org/wiki/OpenAI"], {
  summary: {
    type: "object",
    properties: {
      company_name: { type: "string" },
      founded_year: { type: "integer" },
    },
  },
});
```

### Answer

> **Deprecated.** The Answer API is deprecated (announced 2026-11-17) and stops working on 2026-12-17, when the endpoint returns HTTP 410. `valyu.answer()` still works until then but logs a one-time `console.warn` per process. Use DeepResearch with `mode: "instant"`, or `search()` plus your own LLM. See the [migration guide](https://docs.valyu.ai/api-reference/endpoint/answer#migrate-from-answer).

AI-generated answers grounded by Valyu's search. Supports streaming.

```typescript
const response = await valyu.answer("What are the side effects of metformin?", {
  searchType: "proprietary",
  includedSources: ["valyu/valyu-pubmed"],
});

console.log(response.contents);        // AI-generated answer
console.log(response.search_results);  // Source citations
```

### DeepResearch

Multi-step research agent that produces comprehensive reports with citations.

```typescript
// Start a research task
const task = await valyu.deepresearch.create({
  query: "Compare CRISPR and base editing approaches for sickle cell disease",
  mode: "heavy",
  outputFormats: ["markdown", "pdf"],
});

// Wait for completion with progress
const result = await valyu.deepresearch.wait(task.deepresearch_id, {
  onProgress: (status) => {
    console.log(`Step ${status.progress.current_step}/${status.progress.total_steps}`);
  },
});

console.log(result.output);   // Markdown report
console.log(result.pdf_url);  // PDF download link
```

**Modes.** From quickest to most thorough: `instant`, `fast`, `standard` (default), `heavy`, `max`. `instant` returns a short cited answer, typically in under 30 seconds:

```typescript
const task = await valyu.deepresearch.create({
  query: "What is the capital of Australia and why was it chosen?",
  mode: "instant",
});
const result = await valyu.deepresearch.wait(task.deepresearch_id);
console.log(result.output);
```

Human-in-the-loop checkpoints (`hitl`) do not run in `instant` mode, and batches cannot use it. An instant task's `mode` reads `"instant"`; the API also reports it as `research_mode`.

**Ultrasearch.** In `heavy` and `max` modes, set `tools.ultrasearch` to `true` for the default spend cap, or to `{ max_usd: 1 }` for your own cap in US dollars. Leave it out (or set `false`) to keep it off. The API refuses it in other modes and on a task with a historical date bound. Its charges show as ordinary lines in `cost_breakdown.tools` and `cost_breakdown.datasets`.

```typescript
const task = await valyu.deepresearch.create({
  query: "Map the competitive landscape for grid-scale batteries",
  mode: "heavy",
  tools: { ultrasearch: { max_usd: 1 } },
});
```

**Human-in-the-loop.** With `hitl` enabled, `wait()` passes each checkpoint to `onInteraction` once. Return a response to answer it, or `null` to leave it unanswered:

```typescript
const task = await valyu.deepresearch.create({
  query: "Assess ASML's competitive position in EUV lithography",
  mode: "fast",
  hitl: { planReview: true },
});

const result = await valyu.deepresearch.wait(task.deepresearch_id, {
  onInteraction: (interaction) =>
    interaction.type === "plan_review" ? { approved: true } : null,
});
```

**Editing a finished report.** Make small, targeted edits to a finished DeepResearch report or deliverable with a plain-language instruction. Untouched text stays exactly as it was, citations stay consistent, and every edit creates a new version you can restore.

```typescript
const status = await valyu.deepresearch.status(taskId);
if (status.editable) {
  let edit = await valyu.deepresearch.edit(taskId, {
    instruction: "Cut the executive summary to 3 bullets",
    focus: { section: "Executive Summary" },
    baseVersion: status.version,
    waitSeconds: 15,
  });
  if (edit.success && edit.status === "running") {
    edit = await valyu.deepresearch.waitForEdit(taskId, edit.edit_id);
  }
  if (edit.success && edit.status === "applied") {
    const updated = await valyu.deepresearch.status(taskId);
    console.log(updated.version, edit.summary);
  } else if (edit.success && edit.status === "declined") {
    console.log(edit.decline?.code, edit.decline?.suggestion);
  } else if (!edit.success) {
    console.log(edit.code, edit.error); // e.g. "edit.revision_conflict"
  }
}
```

- `target`: `{ kind: "report" }` (default) or `{ kind: "deliverable", deliverableId: "f_01" }`.
- `focus`: a highlighted passage (`startChar`/`endChar` UTF-16 offsets into `output`, `text`, `prefix`, `suffix`) or a `section` heading, with `scope: "prefer"` (default) or `"strict"`.
- `citations`: `"stable"` (default) keeps citation numbers, `"compact"` renumbers them by first use.
- `idempotencyKey` is sent as the `Idempotency-Key` header, so a retry returns the same edit.
- A declined edit (for example `edit.out_of_evidence` or `edit.rewrite_requested`) is a successful response with `status: "declined"`. Large rewrites are declined; start a new task for those.
- Request errors come back as `{ success: false, error, code, httpStatus }`, with `candidates` for `focus.ambiguous`.
- Versions: `listVersions(taskId)`, `status(taskId, { version: 1 })` to read an older one, and `restoreVersion(taskId, 1)` to make it the head again (history is kept).

<details>
<summary>All DeepResearch methods</summary>

| Method | Description |
|---|---|
| `create(options)` | Start a new research task |
| `status(taskId, { version }?)` | Get task status, or one version of the report |
| `wait(taskId, options?)` | Poll until completion |
| `stream(taskId, callbacks)` | Stream real-time updates |
| `list(options)` | List research tasks |
| `update(taskId, instruction)` | Add follow-up instruction |
| `cancel(taskId)` | Cancel a running task |
| `delete(taskId)` | Delete a task |
| `togglePublic(taskId, isPublic)` | Toggle public access |
| `respond(taskId, interactionId, response)` | Answer a HITL checkpoint |
| `respondPlanningQuestions(taskId, interactionId, answers)` | Answer planning questions |
| `approvePlan(taskId, interactionId, modifications?)` | Approve the research plan, or send changes |
| `respondSourceReview(taskId, interactionId, options?)` | Answer a source review checkpoint |
| `approveOutline(taskId, interactionId, modifications?)` | Approve the report outline, or send changes |
| `getAssets(taskId, assetId, options?)` | Get a generated asset |
| `edit(taskId, options)` | Edit a finished report or deliverable |
| `getEdit(taskId, editId)` | Get one edit |
| `listEdits(taskId)` | List a task's edits |
| `waitForEdit(taskId, editId, options?)` | Poll until an edit is applied, declined or failed |
| `listVersions(taskId)` | List the report's versions |
| `restoreVersion(taskId, version)` | Restore an earlier version as the new head |

</details>

**Polling.** `status()`, `wait()` and `stream()` poll conditionally. When the server returns an `ETag`, the next poll for that task sends it as `If-None-Match`; a `304 Not Modified` reuses the previous response with no body transferred, and `onProgress` / stream progress callbacks are not repeated for a 304. When `pollInterval` is not set, `wait()` and `stream()` follow the server's `Retry-After` hint (clamped to 1-30 seconds, default 5 seconds); an explicit `pollInterval` always wins. Rate limits (429) and server errors (5xx) are retried with jittered exponential backoff. Servers that send no `ETag` are polled exactly as before. `wait()` and `stream()` give up after `maxWaitTime` (default 2 hours).

**Timeouts.** DeepResearch, batch and workflow requests time out after 120 seconds, so a stalled connection fails instead of hanging; status polls retry it. Change it with `new Valyu(apiKey, baseUrl, { timeout: 60000 })`, or pass `0` to disable it.

### Batch

Run multiple DeepResearch tasks in parallel. Batches support every mode except `instant`.

```typescript
const batch = await valyu.batch.create({
  name: "Q1 Analysis",
  mode: "fast",
  outputFormats: ["markdown"],
});

await valyu.batch.addTasks(batch.batch_id, {
  tasks: [
    { query: "Analyze recent SPAC performance" },
    { query: "Review semiconductor supply chain trends" },
  ],
});

const result = await valyu.batch.waitForCompletion(batch.batch_id, {
  onProgress: (b) => console.log(`${b.counts.completed}/${b.counts.total}`),
});
```

### Workflows

Graph workflows: a definition is data. It holds inputs and a graph of steps. The step kinds are research, verify, output, checkpoint, qa_gate and publish. Compile the definition, save it, then run it.

```typescript
import { Valyu, type WorkflowDefinition } from "valyu-js";

const valyu = new Valyu(process.env.VALYU_API_KEY);
const definition: WorkflowDefinition = {
  name: "company-brief",
  inputs: { company: { type: "string", max_length: 120 } },
  steps: {
    R1: { kind: "research", mode: "fast", query: "Profile {{inputs.company}}: business, owners, risks." },
    V1: { kind: "verify", tier: "fast", inputs: ["R1.report"] }, // the verify tier is set here, not per run
    C1: { kind: "checkpoint", reviews: ["R1.report"] },
    F1: { kind: "output", type: "docx", program: "agent",
          instructions: "A one-page brief. Plain tone.", inputs: ["C1.R1.report"] },
  },
  outputs: ["C1.R1.report", "F1.file"],
};
const wf = valyu.workflows;

// 1. Validate (free). A definition that does not compile gives ok: false, not an error.
const check = await wf.definitions.validate(definition);
if (check.success) for (const i of check.errors) console.log(i.code, i.step, i.path, i.message);

// 2. Save the next version of the name. A refused save has code
//    "workflow_definition.invalid" and `error` lists each issue with its step and path.
const saved = await wf.definitions.save(definition);

// 3. Estimate (free). `inputs` can be partial. The estimate gives credits (`min`, `max`) and USD (`usd.min`, `usd.max`). It is provisional.
const est = await wf.runs.estimate({ workflow: "company-brief", inputs: { company: "Acme" } });

// 4. Start a run. This reserves spend. A repeat with the same key gives the same run.
const run = await wf.runs.start({
  workflow: "company-brief", inputs: { company: "Acme" },
  idempotencyKey: "company-brief-acme-1",
});
if (!run.success) throw new Error(run.error);

// 5. Poll. wait() returns when the run ends or waits at a checkpoint.
let state = await wf.runs.wait(run.run_id);

// 6. Review each checkpoint, then release it.
while (state.success && state.status === "awaiting_input") {
  for (const cp of state.pending_checkpoints) {
    const review = await wf.runs.getCheckpoint(run.run_id, cp.id); // reviewed outputs, editable lists
    if (!review.success) throw new Error(review.error);
    await wf.runs.approveCheckpoint(run.run_id, cp.id, { revision: review.revision });
  }
  state = await wf.runs.wait(run.run_id);
}

// 7. Read the result.
if (state.success && state.status === "completed") {
  const report = await wf.runs.stepReport(run.run_id, "R1");
  const brief = await wf.runs.downloadOutput(run.run_id, "F1");
  if (brief.success) require("fs").writeFileSync("brief.docx", brief.data);
}
```

A definition can hold `client_data`, a JSON object of your own, at most 16,384 bytes. The server keeps it and returns it as it is, on save, get and fork.

A loop repeats a group of steps, at most 5 times, and stops early when a plain test on the data holds. Steps after the loop read the last round that ran as `<loop>.<step>.<output>`. `carry` gives each round what the round before made.

```ts
const definition = {
  name: "suppliers",
  inputs: { part: { type: "string" } },
  steps: {
    search: {
      kind: "research",
      query: "Find suppliers of {{inputs.part}}. The attached file lists the suppliers found so far. Add only new ones and return the merged list.",
      output_schema: { type: "object", properties: { suppliers: {
        type: "array", maxItems: 30, items: { type: "object", properties: { name: { type: "string" } } } } } },
    },
    summary: { kind: "research", query: "Summarise the suppliers.", inputs: [{ from: "find_suppliers.search.output_data" }] },
  },
  loops: {
    find_suppliers: {
      steps: ["search"],
      max_rounds: 4,
      until: { ref: "search.output_data", path: "suppliers", count_gte: 10 },
      carry: { search: { previous: "search.output_data" } },
    },
  },
  outputs: ["summary.report"],
};
```

`carry[step].previous` is one ref or a list of 1 to 3 refs with no repeat. A ref is `<step>.output_data` (data, a JSON file), `<step>.report` (the report of a research body step) or `<verify step>.findings` (what a verify step found, a JSON file with `corrections` and `open_questions`). To make a report better in each round, stop on a verify step and carry the report and its findings. Tell the step in its `query` what to do with the carried items. Round 1 gets nothing.

```ts
const definition: WorkflowDefinition = {
  name: "market",
  inputs: { topic: { type: "string" } },
  steps: {
    market: {
      kind: "research",
      query: "Size the market for {{inputs.topic}}. If a report and a findings file are attached, this is a repeat round. Correct each issue in the findings file with the source it names, and keep what the verify step confirmed.",
    },
    note: { kind: "output", type: "pdf", program: "agent", inputs: ["loop1.market.report"] },
  },
  loops: {
    loop1: {
      steps: ["market"],
      max_rounds: 4,
      until: { verify: { ref: "market.report", tier: "standard" } },
      carry: { market: { previous: ["market.report", "loop1_until.findings"] } },
    },
  },
  outputs: ["note.file"],
};
```

A `pdf` output step (`program: "agent"`) lays out the bound reports as a PDF. It needs at least one report input, and `instructions` is optional (a request for a summary gives a short PDF). The file is `<step>.file`.

A run read has `loops` (`rounds_run`, `stop`, `value`). Each copy of a body step has `loop` (`id`, `step`, `round`, `of`), and a round that did not run has `status: "skipped"` and `skip_reason: "loop_condition_met"`.

To run a saved workflow on a schedule, create a schedule. It pins one version and uses fixed inputs. A schedule takes no `tier` (set it on each verify step) and no upload in `inputs`. If the workflow needs `allowPublish` or `allowUltrasearch`, send it at create. A scheduled run has `trigger` with `kind: "schedule"`, `schedule_id` and `slot`. With `webhookUrl`, each scheduled run sends its webhooks (the payload has `schedule_id`), signed with the secret of the schedule.

```ts
const trigger = { kind: "schedule", cadence: { every: "week", weekday: "mon", at: "09:00" }, timezone: "Europe/London" } as const;
const preview = await wf.schedules.preview({ trigger });   // preview.next_fires: the next 5 fire times, nothing saved

const sched = await wf.schedules.create({ workflow: "company-brief", trigger, inputs: { company: "Acme" }, runName: "Acme brief {date}" });
if (!sched.success) throw new Error(sched.error);          // sched.id, sched.next_run_at

await wf.schedules.update(sched.id, { webhookUrl: "https://example.com/hook" }); // run webhooks; the answer has webhook_secret once
await wf.schedules.runNow(sched.id);                       // one run now; the timing does not change
await wf.schedules.pause(sched.id);                        // pause, then resume
await wf.schedules.resume(sched.id);
await wf.schedules.update(sched.id, { trigger: { ...trigger, timezone: "UTC" } });
await wf.schedules.list({ status: "active" });
await wf.schedules.delete(sched.id);
```

Every call returns `{ success: true, ...body }` or `{ success: false, error, code, httpStatus, fields, details }`. A failed call does not throw. The `error` text holds the error code and each issue with its `step` and `path`. Run statuses are `queued`, `running`, `awaiting_input`, `completed`, `failed` and `cancelled`. Prices are provisional and can change.

#### Task templates (deprecated)

The task template methods below keep working. Use the graph workflows above.


Templated DeepResearch starting points (deprecated) - curated by Valyu or created by your org - with typed `{variable}` placeholders and version history.

```typescript
// Browse curated workflows
const catalog = await valyu.workflows.list({ scope: "valyu", vertical: "investment-banking" });
for (const wf of catalog.workflows ?? []) {
  console.log(`${wf.slug} - ${wf.title}`);
}

// Run one as a DeepResearch task
const task = await valyu.deepresearch.create({
  workflowId: "ib-company-profile",
  workflowParams: { company: "NVIDIA (NVDA)" },
});

const result = await valyu.deepresearch.wait(task.deepresearch_id);
console.log(result.output);
```

Create your own:

```typescript
await valyu.workflows.create({
  slug: "weekly-competitor-scan",
  title: "Weekly Competitor Scan",
  version: {
    prompt: "Summarize the week's most important developments at {company}.",
    strategy: "Prioritize primary sources: filings, press releases, earnings calls.",
    report_format: "Bullet-point briefing, grouped by theme.",
    variables: [{ key: "company", label: "Company", required: true }],
  },
});
```

<details>
<summary>All Workflows methods</summary>

| Method | Description |
|---|---|
| `list(options?)` | List available workflows (filter by vertical, scope, tags, free text) |
| `get(slug, version?)` | Get a workflow's full template |
| `versions(slug)` | List a workflow's version history |
| `preview(slug, options?)` | Resolve the template without creating a task |
| `create(options)` | Create an org workflow |
| `update(slug, options)` | Update metadata and/or publish a new version |
| `delete(slug)` | Delete an org workflow |

</details>

### Data Sources

List available data sources programmatically.

```typescript
const sources = await valyu.datasources.list();
const categories = await valyu.datasources.categories();
const matches = await valyu.datasources.search("clinical trial results", { limit: 5 });
```

## Authentication

```bash
export VALYU_API_KEY="your-api-key"
```

Or pass directly:

```typescript
const valyu = new Valyu("your-api-key");
```

## TypeScript

Full type definitions are included. All request and response types are exported:

```typescript
import { Valyu, SearchOptions, SearchResponse, SearchResult } from "valyu-js";
```

## Error Handling

```typescript
const response = await valyu.search("test");

if (!response.success) {
  console.error(response.error);
  console.error(`tx_id: ${response.tx_id}`);
}
```

Search, answer and DeepResearch responses may also carry non-fatal `warnings` (`ResponseWarning[]` with `type`, `message` and optional `detail`), for example when a requested dataset isn't included in your plan and was skipped.

## Rate Limiting

The API returns `429` when a request exceeds your plan's rate limit. The SDK retries `search()`, `contents()`, `answer()`, `deepresearch.create()`, `batch.create()` and `batch.addTasks()` automatically on a `429` — these requests are never accepted when rate-limited, so a retry is always safe. Retries wait for the amount of time the server asks for (capped at 60 seconds per attempt).

```typescript
// Default: up to 2 automatic retries. Set 0 to disable.
const valyu = new Valyu(apiKey, baseUrl, { maxRateLimitRetries: 2 });
```

If every retry still comes back `429`, the failed response carries a `rateLimit` field with the detail from the last attempt:

```typescript
const response = await valyu.search("test");

if (!response.success && response.rateLimit) {
  console.error(response.rateLimit.retryAfter); // seconds to wait
  console.error(response.rateLimit.plan); // e.g. "Pay-as-you-go" (older servers may omit this)
  console.error(response.rateLimit.upgradeUrl ?? response.rateLimit.contactUrl);
}
```

`plan`, `limit`, `upgradeUrl` and `contactUrl` are only sent by newer servers, so treat them as optional.

## Integrations

Valyu works with [Vercel AI SDK](https://www.npmjs.com/package/@valyu/ai-sdk), [LangChain](https://docs.valyu.ai), [MCP](https://docs.valyu.ai), and more. See [docs.valyu.ai](https://docs.valyu.ai) for integration guides.

## Links

- [Documentation](https://docs.valyu.ai)
- [Platform & API Keys](https://platform.valyu.ai)
- [Discord](https://discord.gg/valyu)
- [GitHub Issues](https://github.com/valyuAI/valyu-js/issues)

## License

MIT
