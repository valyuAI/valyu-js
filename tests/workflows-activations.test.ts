/**
 * Tests the workflow monitor trigger methods (`workflows.activations`): the
 * path, the method and the body each call sends, and the shape of a failure.
 * Every route after create is keyed by the activation id.
 */

import { Valyu } from "../src/index";

function makeClient(data: any = { id: "wfa_1" }, headers?: Record<string, string>) {
  const valyu = new Valyu("val_test");
  const res = { data, headers, status: 200 };
  const get = jest.fn().mockResolvedValue(res);
  const post = jest.fn().mockResolvedValue(res);
  const put = jest.fn().mockResolvedValue(res);
  const patch = jest.fn().mockResolvedValue(res);
  const del = jest.fn().mockResolvedValue(res);
  (valyu as any).client = { get, post, put, patch, delete: del };
  return { valyu, get, post, put, patch, del };
}

const BASE = "https://api.valyu.ai/v1/workflows";
const ID = "wfa_abc";

describe("workflows.activations", () => {
  it("creates with the workflow in the body and only the fields that are set", async () => {
    const { valyu, post } = makeClient();
    const r = await valyu.workflows.activations.create({
      workflow: "paper-watch",
      version: 3,
      dailyCap: 20,
      runName: "Paper {title} {date}",
    });
    expect(r.success).toBe(true);
    expect(post.mock.calls[0][0]).toBe(`${BASE}/activations`);
    expect(post.mock.calls[0][1]).toEqual({ workflow: "paper-watch", version: 3, daily_cap: 20, run_name: "Paper {title} {date}" });
  });

  it("saves a trigger off with enabled false and puts ownerOrg in the create body", async () => {
    const { valyu, post } = makeClient();
    await valyu.workflows.activations.create({ workflow: "paper-watch", enabled: false, ownerOrg: "acme" });
    expect(post.mock.calls[0][1]).toEqual({ workflow: "paper-watch", enabled: false, owner_org: "acme" });
  });

  it("sends an idempotency key on create and reports a replay", async () => {
    const { valyu, post } = makeClient({ id: ID }, { "idempotent-replayed": "true" });
    const r: any = await valyu.workflows.activations.create({ workflow: "paper-watch", idempotencyKey: "key-123456" });
    expect(post.mock.calls[0][2].headers["Idempotency-Key"]).toBe("key-123456");
    expect(post.mock.calls[0][1]).toEqual({ workflow: "paper-watch" });
    expect(r.idempotentReplayed).toBe(true);
  });

  it("reads, turns on, turns off, pauses, resumes and deletes by id", async () => {
    const { valyu, get, post, del } = makeClient();
    await valyu.workflows.activations.get(ID);
    expect(get.mock.calls[0][0]).toBe(`${BASE}/activations/${ID}`);
    await valyu.workflows.activations.on(ID);
    expect(post.mock.calls[0][0]).toBe(`${BASE}/activations/${ID}/on`);
    await valyu.workflows.activations.off(ID);
    expect(post.mock.calls[1][0]).toBe(`${BASE}/activations/${ID}/off`);
    await valyu.workflows.activations.pause(ID);
    expect(post.mock.calls[2][0]).toBe(`${BASE}/activations/${ID}/pause`);
    await valyu.workflows.activations.resume(ID);
    expect(post.mock.calls[3][0]).toBe(`${BASE}/activations/${ID}/resume`);
    await valyu.workflows.activations.delete(ID);
    expect(del.mock.calls[0][0]).toBe(`${BASE}/activations/${ID}`);
  });

  it("updates with PATCH and clears the cap with null", async () => {
    const { valyu, patch } = makeClient();
    await valyu.workflows.activations.update(ID, { dailyCap: null });
    expect(patch.mock.calls[0][0]).toBe(`${BASE}/activations/${ID}`);
    expect(patch.mock.calls[0][1]).toEqual({ daily_cap: null });
    await valyu.workflows.activations.update(ID, { version: 4, webhookUrl: null });
    expect(patch.mock.calls[1][1]).toEqual({ version: 4, webhook_url: null });
    await valyu.workflows.activations.update(ID, { dailyCap: 5, ownerOrg: "acme" });
    expect(patch.mock.calls[2][0]).toBe(`${BASE}/activations/${ID}?owner_org=acme`);
    expect(patch.mock.calls[2][1]).toEqual({ daily_cap: 5 });
  });

  it("sends the diff version, the events filter and the list filters", async () => {
    const { valyu, get } = makeClient({ events: [] });
    await valyu.workflows.activations.diff(ID, 4);
    expect(get.mock.calls[0][0]).toBe(`${BASE}/activations/${ID}/diff?version=4`);
    await valyu.workflows.activations.events(ID, { status: "capped", limit: 10 });
    expect(get.mock.calls[1][0]).toBe(`${BASE}/activations/${ID}/events?status=capped&limit=10`);
    await valyu.workflows.activations.list({ workflow: "paper-watch", status: "paused", limit: 5, cursor: "abc" });
    expect(get.mock.calls[2][0]).toBe(`${BASE}/activations?workflow=paper-watch&status=paused&limit=5&cursor=abc`);
  });

  it("puts ownerOrg in the query", async () => {
    const { valyu, get } = makeClient();
    await valyu.workflows.activations.get(ID, { ownerOrg: "acme" });
    expect(get.mock.calls[0][0]).toBe(`${BASE}/activations/${ID}?owner_org=acme`);
  });

  it("starts a test run with confirm, block and an idempotency key", async () => {
    const { valyu, post } = makeClient({ run_id: "wfr_1" });
    await valyu.workflows.activations.test(ID, {
      confirm: true,
      sample: { company: "Acme" },
      block: "new_paper",
      idempotencyKey: "test-key-1",
    });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/activations/${ID}/test`);
    expect(post.mock.calls[0][1]).toEqual({ sample: { company: "Acme" }, confirm: true, block: "new_paper" });
    expect(post.mock.calls[0][2].headers["Idempotency-Key"]).toBe("test-key-1");
  });

  it("previews trigger blocks on the definitions route, from both namespaces", async () => {
    const { valyu, post } = makeClient({ ok: true });
    await valyu.workflows.activations.previewTriggers({ name: "paper-watch", version: 2 });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/definitions/validate/triggers`);
    expect(post.mock.calls[0][1]).toEqual({ name: "paper-watch", version: 2 });
    await valyu.workflows.definitions.validateTriggers({ name: "paper-watch" });
    expect(post.mock.calls[1][0]).toBe(`${BASE}/definitions/validate/triggers`);
    expect(post.mock.calls[1][1]).toEqual({ name: "paper-watch" });
  });

  it("keeps the code, status and fields of a failure", async () => {
    const valyu = new Valyu("val_test");
    const err: any = new Error("Request failed");
    err.response = {
      status: 400,
      data: {
        error: "Invalid request: foo",
        code: "workflow_activation.invalid",
        fields: [{ field: "foo", message: "is not a field of this request" }],
      },
    };
    (valyu as any).client = { post: jest.fn().mockRejectedValue(err) };
    const r: any = await valyu.workflows.activations.create({ workflow: "paper-watch" });
    expect(r.success).toBe(false);
    expect(r.code).toBe("workflow_activation.invalid");
    expect(r.httpStatus).toBe(400);
    expect(r.fields[0].field).toBe("foo");
  });
});
