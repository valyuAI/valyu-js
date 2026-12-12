/**
 * Tests the workflow methods that follow the API catch-up: the canonical
 * definition routes, fork, run delete, findings, task lookup, the public link,
 * Idempotency-Key, and the response headers (Idempotent-Replayed, Retry-After, ETag).
 */

import { Valyu } from "../src/index";

function makeClient(data: any = { ok: true }, opts: { headers?: Record<string, string>; status?: number } = {}) {
  const valyu = new Valyu("val_test");
  const res = { data, headers: opts.headers, status: opts.status ?? 200 };
  const get = jest.fn().mockResolvedValue(res);
  const post = jest.fn().mockResolvedValue(res);
  const put = jest.fn().mockResolvedValue(res);
  const patch = jest.fn().mockResolvedValue(res);
  const del = jest.fn().mockResolvedValue(res);
  (valyu as any).client = { get, post, put, patch, delete: del };
  return { valyu, get, post, put, patch, del };
}

const BASE = "https://api.valyu.ai/v1/workflows";

describe("workflows.definitions: canonical routes", () => {
  it("lists a page with the filters and the cursor", async () => {
    const { valyu, get } = makeClient({ definitions: [], next_cursor: null });
    const r: any = await valyu.workflows.definitions.listPage({ q: "paper", scope: "org", ownerOrg: "acme", limit: 10, cursor: "c1" });
    expect(get.mock.calls[0][0]).toBe(`${BASE}/definitions?q=paper&scope=org&owner_org=acme&limit=10&cursor=c1`);
    expect(r.definitions).toEqual([]);
    expect(r.next_cursor).toBeNull();
  });

  it("lists the versions of a name with paging", async () => {
    const { valyu, get } = makeClient({ versions: [], next_cursor: "n2" });
    await valyu.workflows.definitions.versionsPage("my flow", { limit: 5, cursor: "n1" });
    expect(get.mock.calls[0][0]).toBe(`${BASE}/definitions/my%20flow/versions?limit=5&cursor=n1`);
  });

  it("forks from the source name in the path", async () => {
    const { valyu, post } = makeClient({ id: "my-copy", name: "my-copy", version: 1 });
    await valyu.workflows.definitions.forkFrom("paper-brief", { ownerOrg: "valyu", version: 2, newName: "my-copy" });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/definitions/paper-brief/fork`);
    expect(post.mock.calls[0][1]).toEqual({ owner_org: "valyu", version: 2, new_name: "my-copy" });
    await valyu.workflows.definitions.forkFrom("paper-brief");
    expect(post.mock.calls[1][1]).toEqual({});
  });

  it("keeps the old methods on their old paths", async () => {
    const { valyu, get, post } = makeClient();
    await valyu.workflows.definitions.list();
    expect(get.mock.calls[0][0]).toBe(`${BASE}?kind=graph`);
    await valyu.workflows.definitions.validate({ name: "x", steps: {}, outputs: [] } as any);
    expect(post.mock.calls[0][0]).toBe(`${BASE}/validate`);
  });
});

describe("workflows.definitions.canonical", () => {
  it("calls the canonical path for each operation", async () => {
    const { valyu, get, post, put, del } = makeClient();
    const c = valyu.workflows.definitions.canonical;
    await c.list({ limit: 2 });
    expect(get.mock.calls[0][0]).toBe(`${BASE}/definitions?limit=2`);
    await c.get("a", { version: 2, ownerOrg: "valyu" });
    expect(get.mock.calls[1][0]).toBe(`${BASE}/definitions/a?version=2&owner_org=valyu`);
    await c.versions("a", { limit: 1 });
    expect(get.mock.calls[2][0]).toBe(`${BASE}/definitions/a/versions?limit=1`);
    await c.save({ name: "a", steps: {}, outputs: [] } as any, { baseVersion: 1 });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/definitions`);
    expect(post.mock.calls[0][1]).toEqual({ definition: { name: "a", steps: {}, outputs: [] }, base_version: 1 });
    await c.validate({ name: "a" } as any);
    expect(post.mock.calls[1][0]).toBe(`${BASE}/definitions/validate`);
    await c.setLayout("a", { layout: { s1: { x: 1, y: 2 } } });
    expect(put.mock.calls[0][0]).toBe(`${BASE}/definitions/a/layout`);
    await c.share("a", { orgs: ["acme"], forkable: true });
    expect(put.mock.calls[1][0]).toBe(`${BASE}/definitions/a/sharing`);
    await c.delete("a");
    expect(del.mock.calls[0][0]).toBe(`${BASE}/definitions/a`);
    await c.fork("a", { newName: "b" });
    expect(post.mock.calls[2][0]).toBe(`${BASE}/definitions/a/fork`);
    expect(post.mock.calls[2][1]).toEqual({ new_name: "b" });
  });
});

describe("workflows.runs: fork, delete, findings, task, share", () => {
  it("previews a fork with no spend and no idempotency key", async () => {
    const { valyu, post } = makeClient({ plan_digest: "d1" });
    await valyu.workflows.runs.forkPreview("wfr_1", { inputs: { topic: "x" }, forceRerun: ["s2"], review: "ask" });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/runs/wfr_1/fork-preview`);
    expect(post.mock.calls[0][1]).toEqual({ inputs: { topic: "x" }, force_rerun: ["s2"], review: "ask" });
    expect(post.mock.calls[0][2].headers["Idempotency-Key"]).toBeUndefined();
  });

  it("forks with the plan digest and an idempotency key", async () => {
    const { valyu, post } = makeClient({ run_id: "wfr_2" });
    await valyu.workflows.runs.fork("wfr_1", { workflow: "paper-brief", planDigest: "d1", allowUltrasearch: true, idempotencyKey: "fork-key-1" });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/runs/wfr_1/fork`);
    expect(post.mock.calls[0][1]).toEqual({ workflow: "paper-brief", plan_digest: "d1", allow_ultrasearch: true });
    expect(post.mock.calls[0][2].headers["Idempotency-Key"]).toBe("fork-key-1");
  });

  it("deletes a run and passes on Retry-After for a 202", async () => {
    const { valyu, del } = makeClient({ id: "wfr_1", run_id: "wfr_1", deleted: false, pending: true, retry_after: 4 }, { headers: { "retry-after": "4" }, status: 202 });
    const r: any = await valyu.workflows.runs.delete("wfr_1");
    expect(del.mock.calls[0][0]).toBe(`${BASE}/runs/wfr_1`);
    expect(r.pending).toBe(true);
    expect(r.retry_after).toBe(4);
    expect(r.retryAfter).toBe(4);
  });

  it("reads findings, finds a task and reads and sets the public link", async () => {
    const { valyu, get, put } = makeClient({ run_id: "wfr_1", public: true, token: "t", url: "u", shared_at: "now" });
    await valyu.workflows.runs.findings("wfr_1", "verify 1");
    expect(get.mock.calls[0][0]).toBe(`${BASE}/runs/wfr_1/steps/verify%201/findings`);
    await valyu.workflows.runs.findTask("task_9");
    expect(get.mock.calls[1][0]).toBe(`${BASE}/tasks/task_9`);
    await valyu.workflows.runs.getShare("wfr_1");
    expect(get.mock.calls[2][0]).toBe(`${BASE}/runs/wfr_1/share`);
    await valyu.workflows.runs.setShare("wfr_1", { public: false });
    expect(put.mock.calls[0][0]).toBe(`${BASE}/runs/wfr_1/share`);
    expect(put.mock.calls[0][1]).toEqual({ public: false });
  });

  it("lists only ended runs with terminal", async () => {
    const { valyu, get } = makeClient({ runs: [], next_cursor: null });
    await valyu.workflows.runs.list({ terminal: true, limit: 3 });
    expect(get.mock.calls[0][0]).toBe(`${BASE}/runs?limit=3&terminal=true`);
  });
});

describe("Idempotency-Key", () => {
  it("is sent on run start, retry and schedule create, and a replay is flagged", async () => {
    const { valyu, post } = makeClient({ id: "wfr_1", run_id: "wfr_1" }, { headers: { "idempotent-replayed": "true" } });
    const a: any = await valyu.workflows.runs.start({ workflow: "w", idempotencyKey: "k-start-1" });
    expect(post.mock.calls[0][2].headers["Idempotency-Key"]).toBe("k-start-1");
    expect(a.idempotentReplayed).toBe(true);
    const b: any = await valyu.workflows.runs.retry("wfr_1", { steps: ["s1"], idempotencyKey: "k-retry-1" });
    expect(post.mock.calls[1][0]).toBe(`${BASE}/runs/wfr_1/retry`);
    expect(post.mock.calls[1][1]).toEqual({ steps: ["s1"] });
    expect(post.mock.calls[1][2].headers["Idempotency-Key"]).toBe("k-retry-1");
    expect(b.idempotentReplayed).toBe(true);
    await valyu.workflows.schedules.create({ workflow: "w", trigger: { kind: "manual" } as any, idempotencyKey: "k-sched-1" });
    expect(post.mock.calls[2][1]).toEqual({ workflow: "w", trigger: { kind: "manual" } });
    expect(post.mock.calls[2][2].headers["Idempotency-Key"]).toBe("k-sched-1");
  });

  it("is not set and the result has no flag when the API sent no header", async () => {
    const { valyu, post } = makeClient({ run_id: "wfr_1" });
    const r: any = await valyu.workflows.runs.retry("wfr_1");
    expect(post.mock.calls[0][2].headers["Idempotency-Key"]).toBeUndefined();
    expect("idempotentReplayed" in r).toBe(false);
  });
});

describe("response headers", () => {
  it("passes on Retry-After of a 429 failure", async () => {
    const valyu = new Valyu("val_test");
    const err: any = new Error("Too many requests");
    err.response = { status: 429, headers: { "retry-after": "7" }, data: { error: "Slow down", code: "rate_limited" } };
    (valyu as any).client = { post: jest.fn().mockRejectedValue(err) };
    const r: any = await valyu.workflows.runs.start({ workflow: "w" });
    expect(r.success).toBe(false);
    expect(r.httpStatus).toBe(429);
    expect(r.retryAfter).toBe(7);
  });

  it("sends If-None-Match and answers notModified on a 304", async () => {
    const { valyu, get } = makeClient(undefined, { headers: { etag: '"v2"' }, status: 304 });
    const r: any = await valyu.workflows.runs.get("wfr_1", { ifNoneMatch: '"v2"' });
    expect(get.mock.calls[0][1].headers["If-None-Match"]).toBe('"v2"');
    expect(get.mock.calls[0][1].validateStatus(304)).toBe(true);
    expect(r).toEqual({ success: true, notModified: true, etag: '"v2"' });
  });

  it("returns the etag of a run read", async () => {
    const { valyu } = makeClient({ run_id: "wfr_1", status: "running" }, { headers: { etag: '"v1"', "retry-after": "3" } });
    const r: any = await valyu.workflows.runs.get("wfr_1");
    expect(r.etag).toBe('"v1"');
    expect(r.retryAfter).toBe(3);
    expect(r.status).toBe("running");
  });

  it("wait sends the ETag back and keeps the last run on a 304", async () => {
    const valyu = new Valyu("val_test");
    const get = jest
      .fn()
      .mockResolvedValueOnce({ data: { run_id: "r", status: "running" }, headers: { etag: '"a"' }, status: 200 })
      .mockResolvedValueOnce({ data: undefined, headers: { etag: '"a"' }, status: 304 })
      .mockResolvedValueOnce({ data: { run_id: "r", status: "completed" }, headers: { etag: '"b"' }, status: 200 });
    (valyu as any).client = { get };
    const r: any = await valyu.workflows.runs.wait("r", { intervalMs: 1 });
    expect(r.status).toBe("completed");
    expect(get).toHaveBeenCalledTimes(3);
    expect(get.mock.calls[0][1].headers["If-None-Match"]).toBeUndefined();
    expect(get.mock.calls[1][1].headers["If-None-Match"]).toBe('"a"');
    expect(get.mock.calls[2][1].headers["If-None-Match"]).toBe('"a"');
  });
});
