/**
 * Tests the graph workflow API methods: the path, the method and the body
 * each call sends, and the shape of a failure.
 */

import axios from "axios";
import { Valyu } from "../src/index";

function makeClient(data: any = { ok: true }) {
  const valyu = new Valyu("val_test");
  const get = jest.fn().mockResolvedValue({ data });
  const post = jest.fn().mockResolvedValue({ data });
  const put = jest.fn().mockResolvedValue({ data });
  const del = jest.fn().mockResolvedValue({ data });
  const patch = jest.fn().mockResolvedValue({ data });
  (valyu as any).client = { get, post, put, patch, delete: del };
  return { valyu, get, post, put, patch, del };
}

const BASE = "https://api.valyu.ai/v1";
const DEF = {
  name: "demo",
  steps: { A: { kind: "research", query: "x" } },
  outputs: ["A.report"],
} as any;

describe("workflows.definitions", () => {
  it("lists with kind, scope and q", async () => {
    const { valyu, get } = makeClient({ workflows: [] });
    const r = await valyu.workflows.definitions.list({ kind: "graph", q: "deal" });
    expect(r.success).toBe(true);
    expect(get.mock.calls[0][0]).toBe(`${BASE}/workflows?kind=graph&q=deal`);
  });

  it("sends kind=graph by default and lets the caller override it", async () => {
    const a = makeClient({ workflows: [] });
    await a.valyu.workflows.definitions.list();
    expect(a.get.mock.calls[0][0]).toBe(`${BASE}/workflows?kind=graph`);
    const b = makeClient({ workflows: [] });
    await b.valyu.workflows.definitions.list({ kind: "template", limit: 5 });
    expect(b.get.mock.calls[0][0]).toBe(`${BASE}/workflows?kind=template&limit=5`);
  });

  it("reads one version of a shared definition", async () => {
    const { valyu, get } = makeClient({});
    await valyu.workflows.definitions.get("demo", { version: 2, ownerOrg: "org-a" });
    expect(get.mock.calls[0][0]).toBe(`${BASE}/workflows/demo?version=2&owner_org=org-a`);
  });

  it("validates without storing", async () => {
    const { valyu, post } = makeClient({ ok: true, errors: [], warnings: [] });
    await valyu.workflows.definitions.validate(DEF);
    expect(post.mock.calls[0][0]).toBe(`${BASE}/workflows/validate`);
    expect(post.mock.calls[0][1]).toEqual({ definition: DEF });
  });

  it("saves with base_version and layout", async () => {
    const { valyu, post } = makeClient({ name: "demo", version: 3 });
    await valyu.workflows.definitions.save(DEF, { baseVersion: 2, layout: { A: { x: 1, y: 2 } } });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/workflows`);
    expect(post.mock.calls[0][1]).toEqual({ definition: DEF, base_version: 2, layout: { A: { x: 1, y: 2 } } });
  });

  it("changes the layout of a version", async () => {
    const { valyu, put } = makeClient({});
    await valyu.workflows.definitions.setLayout("demo", { layout: { A: { x: 0, y: 0 } }, version: 2 });
    expect(put.mock.calls[0][0]).toBe(`${BASE}/workflows/demo/layout`);
    expect(put.mock.calls[0][1]).toEqual({ layout: { A: { x: 0, y: 0 } }, version: 2 });
  });

  it("sends client_data inside the definition as it is", async () => {
    const { valyu, post } = makeClient({});
    const def = { ...DEF, client_data: { ui: { color: "blue" } } };
    await valyu.workflows.definitions.save(def);
    expect(post.mock.calls[0][1]).toEqual({ definition: def });
  });

  it("forks with forked_from", async () => {
    const { valyu, post } = makeClient({});
    await valyu.workflows.definitions.fork({ ownerOrg: "valyu", name: "a", version: 1, newName: "mine" });
    expect(post.mock.calls[0][1]).toEqual({ forked_from: { owner_org: "valyu", name: "a", version: 1 }, name: "mine" });
  });

  it("shares and deletes", async () => {
    const { valyu, put, del } = makeClient({});
    await valyu.workflows.definitions.share("demo", { orgs: ["org-b"], forkable: true });
    expect(put.mock.calls[0][0]).toBe(`${BASE}/workflows/demo/sharing`);
    expect(put.mock.calls[0][1]).toEqual({ orgs: ["org-b"], forkable: true });
    await valyu.workflows.definitions.delete("demo");
    expect(del.mock.calls[0][0]).toBe(`${BASE}/workflows/demo`);
  });

  it("keeps the code, status and details of a failure", async () => {
    const { valyu, post } = makeClient();
    post.mockRejectedValue({
      message: "Request failed",
      response: { status: 409, data: { error: "stale", code: "workflow_definition.version_conflict", details: { latest_version: 4 } } },
    });
    const r: any = await valyu.workflows.definitions.save(DEF, { baseVersion: 1 });
    expect(r.success).toBe(false);
    expect(r.code).toBe("workflow_definition.version_conflict");
    expect(r.httpStatus).toBe(409);
    expect(r.details.latest_version).toBe(4);
  });
});

describe("workflow error text", () => {
  it("names the code, step and path of each compile issue", async () => {
    const { valyu, post } = makeClient();
    const issue = {
      severity: "error", code: "ref_old_form", step: "F1",
      path: ["steps", "F1", "inputs", "0"], message: 'use "C1.R1.report"',
    };
    post.mockRejectedValue({
      message: "Request failed",
      response: {
        status: 422,
        data: { error: "The workflow definition does not compile; see `errors`", code: "workflow_definition.invalid", details: { errors: [issue], warnings: [] } },
      },
    });
    const r: any = await valyu.workflows.definitions.save(DEF);
    expect(r.code).toBe("workflow_definition.invalid");
    expect(r.details.errors[0]).toEqual(issue);
    expect(r.error).toContain("[workflow_definition.invalid]");
    expect(r.error).toContain("ref_old_form (step F1, path steps.F1.inputs.0)");
    expect(r.error).toContain('use "C1.R1.report"');
  });

  it("lists field problems and the latest version, and caps the list", async () => {
    const { valyu, post } = makeClient();
    post.mockRejectedValue({
      response: {
        status: 400,
        data: { error: "bad", code: "request.invalid", fields: [{ field: "tier", message: "must be fast, standard or heavy" }], details: { latest_version: 4 } },
      },
    });
    const r: any = await valyu.workflows.runs.start({ workflow: "w" });
    expect(r.error).toContain("field tier: must be fast, standard or heavy");
    expect(r.error).toContain("latest_version 4");
    post.mockRejectedValue({
      response: { status: 422, data: { error: "x", code: "y", details: { errors: Array.from({ length: 25 }, (_, i) => ({ code: `c${i}`, message: "m" })) } } },
    });
    const many: any = await valyu.workflows.definitions.save(DEF);
    expect(many.error).toContain("and 15 more (see `details`)");
    expect(many.details.errors).toHaveLength(25);
  });
});

describe("workflows.runs", () => {
  it("waits until the run waits at a checkpoint, or ends", async () => {
    const { valyu, get } = makeClient();
    get
      .mockResolvedValueOnce({ data: { status: "running" } })
      .mockResolvedValueOnce({ data: { status: "awaiting_input", pending_checkpoints: [{ id: "C1", revision: 0 }] } })
      .mockResolvedValueOnce({ data: { status: "completed" } });
    const a: any = await valyu.workflows.runs.wait("wfr_1", { intervalMs: 1 });
    expect(a.status).toBe("awaiting_input");
    expect(get).toHaveBeenCalledTimes(2);
    const b: any = await valyu.workflows.runs.wait("wfr_1", { intervalMs: 1, stopAtCheckpoint: false });
    expect(b.status).toBe("completed");
  });

  it("returns a failed read and honours the timeout", async () => {
    const { valyu, get } = makeClient();
    get.mockRejectedValueOnce({ response: { status: 404, data: { error: "no", code: "workflow_run.not_found" } } });
    const a: any = await valyu.workflows.runs.wait("wfr_1");
    expect(a.success).toBe(false);
    expect(a.code).toBe("workflow_run.not_found");
    get.mockResolvedValue({ data: { status: "running" } });
    const b: any = await valyu.workflows.runs.wait("wfr_1", { timeoutMs: 0, intervalMs: 1000 });
    expect(b.status).toBe("running");
  });

  it("starts a run with snake_case fields and an idempotency key", async () => {
    const { valyu, post } = makeClient({ run_id: "wfr_1" });
    await valyu.workflows.runs.start({
      workflow: "demo", ownerOrg: "org-a", inputs: { brand: "Acme" }, modules: { pricing: true },
      name: "Acme run", allowPublish: true, allowUltrasearch: true,
      mcpCredentials: { crm: { type: "bearer", token: "t" } }, webhookUrl: "https://example.com/h",
      idempotencyKey: "key-12345678",
    });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/workflows/runs`);
    expect(post.mock.calls[0][1]).toEqual({
      workflow: "demo", owner_org: "org-a", inputs: { brand: "Acme" }, modules: { pricing: true },
      name: "Acme run", allow_publish: true, allow_ultrasearch: true,
      mcp_credentials: { crm: { type: "bearer", token: "t" } }, webhook_url: "https://example.com/h",
    });
    expect(post.mock.calls[0][2].headers["Idempotency-Key"]).toBe("key-12345678");
  });

  it("sends the same body to estimate, without an idempotency header", async () => {
    const { valyu, post } = makeClient({ estimate: {} });
    await valyu.workflows.runs.estimate({ workflow: "demo" });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/workflows/runs/estimate`);
    expect(post.mock.calls[0][1]).toEqual({ workflow: "demo" });
    expect(post.mock.calls[0][2].headers["Idempotency-Key"]).toBeUndefined();
  });

  it("warns once about the deprecated run tier and does not send it", async () => {
    const { valyu, post } = makeClient({ run_id: "wfr_1" });
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    await valyu.workflows.runs.start({ workflow: "demo", tier: "fast" });
    await valyu.workflows.runs.estimate({ workflow: "demo", tier: "heavy" });
    expect(post.mock.calls[0][1]).toEqual({ workflow: "demo" });
    expect(post.mock.calls[1][1]).toEqual({ workflow: "demo" });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain("set on each verify step");
    warn.mockRestore();
  });

  it("lists, reads, cancels and retries", async () => {
    const { valyu, get, post } = makeClient({});
    await valyu.workflows.runs.list({ limit: 5, status: "running" });
    expect(get.mock.calls[0][0]).toBe(`${BASE}/workflows/runs?limit=5&status=running`);
    await valyu.workflows.runs.get("wfr_1");
    expect(get.mock.calls[1][0]).toBe(`${BASE}/workflows/runs/wfr_1`);
    await valyu.workflows.runs.cancel("wfr_1");
    expect(post.mock.calls[0][0]).toBe(`${BASE}/workflows/runs/wfr_1/cancel`);
    await valyu.workflows.runs.retry("wfr_1", { items: { R2: ["Acme"] } });
    expect(post.mock.calls[1][0]).toBe(`${BASE}/workflows/runs/wfr_1/retry`);
    expect(post.mock.calls[1][1]).toEqual({ items: { R2: ["Acme"] } });
  });

  it("reads step data, report and items", async () => {
    const { valyu, get } = makeClient({ rows: [1] });
    const d: any = await valyu.workflows.runs.stepData("wfr_1", "R1", { item: "Acme" });
    expect(get.mock.calls[0][0]).toBe(`${BASE}/workflows/runs/wfr_1/steps/R1/data?item=Acme`);
    expect(d.data).toEqual({ rows: [1] });
    await valyu.workflows.runs.stepReport("wfr_1", "R1", { version: 2 });
    expect(get.mock.calls[1][0]).toBe(`${BASE}/workflows/runs/wfr_1/steps/R1/report?version=2`);
    await valyu.workflows.runs.stepItems("wfr_1", "R2", { limit: 10, cursor: "10" });
    expect(get.mock.calls[2][0]).toBe(`${BASE}/workflows/runs/wfr_1/steps/R2/items?limit=10&cursor=10`);
  });

  it("reads and approves a checkpoint", async () => {
    const { valyu, get, post } = makeClient({});
    await valyu.workflows.runs.getCheckpoint("wfr_1", "C");
    expect(get.mock.calls[0][0]).toBe(`${BASE}/workflows/runs/wfr_1/checkpoints/C`);
    await valyu.workflows.runs.approveCheckpoint("wfr_1", "C", {
      revision: 0,
      outputs: [{ base: "t@1", reportMarkdown: "# x" }],
      data: [{ base: "R1.output_data", versionRef: "t@1", rows: [{ a: 1 }] }],
      note: "ok",
    });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/workflows/runs/wfr_1/checkpoints/C/confirm`);
    expect(post.mock.calls[0][1]).toEqual({
      revision: 0,
      outputs: [{ base: "t@1", report_markdown: "# x" }],
      data: [{ base: "R1.output_data", version_ref: "t@1", rows: [{ a: 1 }] }],
      note: "ok",
    });
  });

  it("downloads an output file", async () => {
    const { valyu, get } = makeClient();
    get.mockResolvedValue({ data: new Uint8Array([1, 2, 3]).buffer, headers: { "content-type": "text/csv", "content-disposition": 'attachment; filename="rows.csv"' } });
    const r: any = await valyu.workflows.runs.downloadOutput("wfr_1", "D");
    expect(get.mock.calls[0][0]).toBe(`${BASE}/workflows/runs/wfr_1/outputs/D`);
    expect(get.mock.calls[0][1].responseType).toBe("arraybuffer");
    expect(r.data.length).toBe(3);
    expect(r.filename).toBe("rows.csv");
  });
});

describe("workflows.uploads", () => {
  it("signs, then sends the bytes without the API key", async () => {
    const { valyu, post } = makeClient({ upload_id: "fup_1", url: "https://s3.example/x", headers: { "content-type": "application/pdf" } });
    const put = jest.spyOn(axios, "put").mockResolvedValue({ status: 200 } as any);
    const data = Buffer.from("abc");
    const r: any = await valyu.workflows.uploads.upload({ data, filename: "a.pdf", mediaType: "application/pdf" });
    expect(r).toEqual({ success: true, upload_id: "fup_1" });
    expect(post.mock.calls[0][1]).toEqual({ filename: "a.pdf", media_type: "application/pdf", size: 3 });
    expect(put.mock.calls[0][0]).toBe("https://s3.example/x");
    expect(put.mock.calls[0][2]?.headers).toEqual({ "content-type": "application/pdf" });
    put.mockRestore();
  });

  it("signs an upload", async () => {
    const { valyu, post } = makeClient({ upload_id: "fup_1" });
    await valyu.workflows.uploads.sign({ filename: "a.pdf", mediaType: "application/pdf", size: 10 });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/workflows/uploads`);
    expect(post.mock.calls[0][1]).toEqual({ filename: "a.pdf", media_type: "application/pdf", size: 10 });
  });
});

describe("workflows.schedules", () => {
  const trigger = { kind: "schedule", cadence: { every: "day", at: "09:00" }, timezone: "Europe/London" } as const;
  const S = `${BASE}/workflows/schedules`;

  it("creates with snake_case fields and no tier or webhook", async () => {
    const { valyu, post } = makeClient({ id: "wfs_1" });
    const r = await valyu.workflows.schedules.create({
      workflow: "deal-screen", trigger, version: 2, ownerOrg: "org-a", name: "Daily", inputs: { brand: "Acme" },
      modules: { pricing: true }, runName: "Acme {date}", allowPublish: true, allowUltrasearch: true,
      missedPolicy: "run_once", enabled: false,
    });
    expect(post.mock.calls[0][0]).toBe(S);
    expect(post.mock.calls[0][1]).toEqual({
      workflow: "deal-screen", version: 2, owner_org: "org-a", name: "Daily", inputs: { brand: "Acme" }, trigger, enabled: false,
      modules: { pricing: true }, run_name: "Acme {date}", allow_publish: true, allow_ultrasearch: true, missed_policy: "run_once",
    });
    expect((r as any).id).toBe("wfs_1");
  });

  it("lists, reads and deletes", async () => {
    const { valyu, get, del } = makeClient({ schedules: [] });
    await valyu.workflows.schedules.list({ status: "active", workflow: "w", limit: 5, cursor: "c1" });
    expect(get.mock.calls[0][0]).toBe(`${S}?status=active&workflow=w&limit=5&cursor=c1`);
    await valyu.workflows.schedules.get("wfs_1");
    expect(get.mock.calls[1][0]).toBe(`${S}/wfs_1`);
    await valyu.workflows.schedules.delete("wfs_1");
    expect(del.mock.calls[0][0]).toBe(`${S}/wfs_1`);
  });

  it("updates with PATCH and only the fields that are set", async () => {
    const { valyu, patch } = makeClient({});
    await valyu.workflows.schedules.update("wfs_1", { version: 3, trigger, allowPublish: true });
    expect(patch.mock.calls[0][0]).toBe(`${S}/wfs_1`);
    expect(patch.mock.calls[0][1]).toEqual({ version: 3, trigger, allow_publish: true });
  });

  it("pauses, resumes, runs now with an idempotency key, and previews", async () => {
    const { valyu, post } = makeClient({});
    await valyu.workflows.schedules.pause("wfs_1");
    await valyu.workflows.schedules.resume("wfs_1");
    await valyu.workflows.schedules.runNow("wfs_1", { idempotencyKey: "key-12345678" });
    await valyu.workflows.schedules.runNow("wfs_1");
    await valyu.workflows.schedules.preview({ trigger });
    expect(post.mock.calls.map((c) => c[0])).toEqual([`${S}/wfs_1/pause`, `${S}/wfs_1/resume`, `${S}/wfs_1/run-now`, `${S}/wfs_1/run-now`, `${S}/preview`]);
    expect(post.mock.calls[2][2].headers["Idempotency-Key"]).toBe("key-12345678");
    expect(post.mock.calls[3][2].headers["Idempotency-Key"]).toBeUndefined();
    expect(post.mock.calls[4][1]).toEqual({ trigger });
  });

  it("escapes the id in the path", async () => {
    const { valyu, get } = makeClient({});
    await valyu.workflows.schedules.get("a/b");
    expect(get.mock.calls[0][0]).toBe(`${S}/a%2Fb`);
  });

  it("maps a refusal to code, status and fields", async () => {
    const { valyu, post } = makeClient();
    post.mockRejectedValue({
      message: "x",
      response: { status: 400, data: { error: "Invalid request: allow_ultrasearch", code: "workflow_schedule.invalid", fields: [{ field: "allow_ultrasearch", message: "needs consent" }] } },
    });
    const r: any = await valyu.workflows.schedules.create({ workflow: "w", trigger });
    expect(r.success).toBe(false);
    expect(r.code).toBe("workflow_schedule.invalid");
    expect(r.httpStatus).toBe(400);
    expect(r.error).toContain("field allow_ultrasearch: needs consent");
    post.mockRejectedValue({ message: "x", response: { status: 409, data: { error: "x", code: "workflow_schedule.monitor_conflict" } } });
    expect(((await valyu.workflows.schedules.create({ workflow: "w", trigger })) as any).code).toBe("workflow_schedule.monitor_conflict");
    post.mockRejectedValue({ message: "x", response: { status: 429, data: { error: "x", code: "workflow_schedule.limit_reached", details: { limit: 20 } } } });
    const l: any = await valyu.workflows.schedules.create({ workflow: "w", trigger });
    expect([l.code, l.details]).toEqual(["workflow_schedule.limit_reached", { limit: 20 }]);
  });
});

describe("audit fixes", () => {
  it("sends per-item decisions on approveCheckpoint in snake_case", async () => {
    const { valyu, post } = makeClient({});
    await valyu.workflows.runs.approveCheckpoint("wfr_1", "C1", {
      revision: 2,
      items: { approveAll: true, decisions: [{ step: "R", key: "a", decision: "edit", base: "t@1", reportMarkdown: "x", data: { k: 1 } }, { step: "R", key: "b", decision: "drop" }] },
      note: "n",
    });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/workflows/runs/wfr_1/checkpoints/C1/confirm`);
    expect(post.mock.calls[0][1]).toEqual({
      revision: 2,
      items: { approve_all: true, decisions: [{ step: "R", key: "a", decision: "edit", base: "t@1", report_markdown: "x", data: { k: 1 } }, { step: "R", key: "b", decision: "drop" }] },
      note: "n",
    });
    await valyu.workflows.runs.approveCheckpoint("wfr_1", "C1", { revision: 0 });
    expect(post.mock.calls[1][1]).toEqual({ revision: 0 });
  });

  it("sends dismissed suggestions with setLayout, and leaves it out when unset", async () => {
    const { valyu, put } = makeClient({});
    await valyu.workflows.definitions.setLayout("demo", { layout: { A: { x: 1, y: 2 } }, dismissed: { "A:verify_suggested": "sha256:x" } });
    expect(put.mock.calls[0][1]).toEqual({ layout: { A: { x: 1, y: 2 } }, dismissed: { "A:verify_suggested": "sha256:x" } });
    await valyu.workflows.definitions.setLayout("demo", { layout: {}, dismissed: {} });
    expect(put.mock.calls[1][1]).toEqual({ layout: {}, dismissed: {} });
    await valyu.workflows.definitions.setLayout("demo", { layout: {} });
    expect(put.mock.calls[2][1]).toEqual({ layout: {} });
  });

  it("types a list input, a for_each over it, previous_run and a checkpoint read", async () => {
    const def: import("../src/index").WorkflowDefinition = {
      name: "d",
      inputs: { companies: { type: "list", item: { type: "string", max_length: 100 }, max_items: 20 } },
      steps: {
        R: { kind: "research", query: "x {{item.value}}", for_each: { from: "inputs.companies" }, previous_run: [{ step: "R", output: "report" }] },
      },
      outputs: ["R.report"],
    };
    const { valyu, get } = makeClient({ id: "C1", status: "waiting", revision: 1, warnings: [], reviewed: [], data: [], item_steps: [{ step: "R", counts: { total: 1, done: 1, running: 0, failed: 0, skipped: 0 }, items: [] }] });
    const r = await valyu.workflows.runs.getCheckpoint("wfr_1", "C1");
    expect(def.steps.R).toBeDefined();
    if (r.success) expect(r.item_steps?.[0].step).toBe("R");
    expect(get).toHaveBeenCalled();
  });
});

describe("workflows.schedules webhooks", () => {
  const trigger = { kind: "schedule", cadence: { every: "day", at: "09:00" }, timezone: "UTC" } as const;
  const S = `${BASE}/workflows/schedules`;

  it("sends webhook_url on create and returns the secret", async () => {
    const { valyu, post } = makeClient({ id: "wfs_1", webhook_secret: "whsec_x" });
    const r: any = await valyu.workflows.schedules.create({ workflow: "w", trigger, webhookUrl: "https://example.com/hook" });
    expect(post.mock.calls[0][0]).toBe(S);
    expect(post.mock.calls[0][1]).toEqual({ workflow: "w", trigger, webhook_url: "https://example.com/hook" });
    expect(r.webhook_secret).toBe("whsec_x");
    await valyu.workflows.schedules.create({ workflow: "w", trigger });
    expect(post.mock.calls[1][1]).toEqual({ workflow: "w", trigger });
  });

  it("sets, removes and keeps the URL on update", async () => {
    const { valyu, patch } = makeClient({});
    await valyu.workflows.schedules.update("wfs_1", { webhookUrl: "https://example.com/new" });
    await valyu.workflows.schedules.update("wfs_1", { webhookUrl: null });
    await valyu.workflows.schedules.update("wfs_1", { name: "n" });
    expect(patch.mock.calls[0][1]).toEqual({ webhook_url: "https://example.com/new" });
    expect(patch.mock.calls[1][1]).toEqual({ webhook_url: null });
    expect(patch.mock.calls[2][1]).toEqual({ name: "n" });
  });

  it("maps a too long URL refusal to the field", async () => {
    const { valyu, post } = makeClient();
    post.mockRejectedValue({ message: "x", response: { status: 400, data: { error: "x", code: "workflow_schedule.invalid", fields: [{ field: "webhook_url", message: "must be at most 2000 characters" }] } } });
    const r: any = await valyu.workflows.schedules.create({ workflow: "w", trigger, webhookUrl: "https://example.com/" + "a".repeat(2000) });
    expect(r.code).toBe("workflow_schedule.invalid");
    expect(r.error).toContain("field webhook_url: must be at most 2000 characters");
  });

  it("types the webhook payload with schedule_id", () => {
    const p: import("../src/index").WorkflowRunWebhookPayload = {
      event: "workflow_run.completed", run_id: "wfr_1", workflow: { name: "w", version: 1 }, status: "completed", reason: null,
      created_at: "t", updated_at: "t", cost: { children_usd: 0, workflow_charge: { label: "x", usd: 0 }, total_usd: 0 }, schedule_id: "wfs_1",
    };
    expect(p.schedule_id).toBe("wfs_1");
  });
});

describe("workflow loops", () => {
  const loopDef: import("../src/index").WorkflowDefinition = {
    name: "suppliers",
    steps: { search: { kind: "research", query: "x", output_schema: { type: "object" } } as any },
    loops: {
      find: {
        steps: ["search"],
        max_rounds: 4,
        until: { ref: "search.output_data", path: "suppliers", count_gte: 10 },
        carry: { search: { previous: "search.output_data" } },
        on_max_rounds: "fail",
      },
    },
    outputs: ["find.search.output_data"],
  };

  it("sends loops as written", async () => {
    const { valyu, post } = makeClient({ ok: true });
    await valyu.workflows.definitions.validate(loopDef);
    expect(JSON.stringify(post.mock.calls[0][1])).toContain(JSON.stringify(loopDef.loops));
  });

  it("sends a verify loop with list carry and a pdf output step as written", async () => {
    const def: import("../src/index").WorkflowDefinition = {
      name: "market",
      steps: {
        market: { kind: "research", query: "x" },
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
    const { valyu, post } = makeClient({ ok: true });
    await valyu.workflows.definitions.validate(def);
    const sent = JSON.stringify(post.mock.calls[post.mock.calls.length - 1][1]);
    expect(sent).toContain('"previous":["market.report","loop1_until.findings"]');
    expect(sent).toContain('"type":"pdf"');
  });

  it("types a run read with loops, loop and skip_reason", async () => {
    const run: import("../src/index").WorkflowRun = {
      steps: [
        { id: "search__r2", kind: "research", status: "skipped", task_id: null, version: null, attempts: 0, warnings: [], skip_reason: "loop_condition_met", loop: { id: "find", step: "search", round: 2, of: 4 } },
      ],
      loops: [{ id: "find", steps: ["search"], max_rounds: 4, rounds_run: 1, stop: "condition_met", value: 12, until: { step: "search__r1", path: "suppliers", count_gte: 10 } }],
    } as any;
    const { valyu } = makeClient(run);
    const r: any = await valyu.workflows.runs.get("wfr_1");
    expect(r.loops[0].stop).toBe("condition_met");
    expect(r.steps[0].skip_reason).toBe("loop_condition_met");
  });
});
