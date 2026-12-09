/**
 * Tests the workflow monitor trigger methods (`workflows.activations`): the
 * path, the method and the body each call sends, and the shape of a failure.
 */

import { Valyu } from "../src/index";

function makeClient(data: any = { id: "wfa_1" }) {
  const valyu = new Valyu("val_test");
  const get = jest.fn().mockResolvedValue({ data });
  const post = jest.fn().mockResolvedValue({ data });
  const put = jest.fn().mockResolvedValue({ data });
  const patch = jest.fn().mockResolvedValue({ data });
  const del = jest.fn().mockResolvedValue({ data });
  (valyu as any).client = { get, post, put, patch, delete: del };
  return { valyu, get, post, put, patch, del };
}

const BASE = "https://api.valyu.ai/v1/workflows";

describe("workflows.activations", () => {
  it("creates with only the fields that are set", async () => {
    const { valyu, post } = makeClient();
    const r = await valyu.workflows.activations.create("paper-watch", {
      version: 3,
      dailyCap: 20,
      runName: "Paper {title} {date}",
    });
    expect(r.success).toBe(true);
    expect(post.mock.calls[0][0]).toBe(`${BASE}/paper-watch/activation`);
    expect(post.mock.calls[0][1]).toEqual({ version: 3, daily_cap: 20, run_name: "Paper {title} {date}" });
  });

  it("saves a trigger off with enabled false", async () => {
    const { valyu, post } = makeClient();
    await valyu.workflows.activations.create("paper-watch", { enabled: false });
    expect(post.mock.calls[0][1]).toEqual({ enabled: false });
  });

  it("reads, turns on, turns off and deletes", async () => {
    const { valyu, get, post, del } = makeClient();
    await valyu.workflows.activations.get("paper-watch");
    expect(get.mock.calls[0][0]).toBe(`${BASE}/paper-watch/activation`);
    await valyu.workflows.activations.on("paper-watch");
    expect(post.mock.calls[0][0]).toBe(`${BASE}/paper-watch/activation/on`);
    await valyu.workflows.activations.off("paper-watch");
    expect(post.mock.calls[1][0]).toBe(`${BASE}/paper-watch/activation/off`);
    await valyu.workflows.activations.delete("paper-watch");
    expect(del.mock.calls[0][0]).toBe(`${BASE}/paper-watch/activation`);
  });

  it("updates with PATCH and clears the cap with null", async () => {
    const { valyu, patch } = makeClient();
    await valyu.workflows.activations.update("paper-watch", { dailyCap: null });
    expect(patch.mock.calls[0][0]).toBe(`${BASE}/paper-watch/activation`);
    expect(patch.mock.calls[0][1]).toEqual({ daily_cap: null });
    await valyu.workflows.activations.update("paper-watch", { version: 4, webhookUrl: null });
    expect(patch.mock.calls[1][1]).toEqual({ version: 4, webhook_url: null });
    await valyu.workflows.activations.update("paper-watch", { dailyCap: 5 });
    expect(patch.mock.calls[2][1]).toEqual({ daily_cap: 5 });
  });

  it("sends the diff version, the events filter and the list page", async () => {
    const { valyu, get } = makeClient({ events: [] });
    await valyu.workflows.activations.diff("paper-watch", 4);
    expect(get.mock.calls[0][0]).toBe(`${BASE}/paper-watch/activation/diff?version=4`);
    await valyu.workflows.activations.events("paper-watch", { status: "capped", limit: 10 });
    expect(get.mock.calls[1][0]).toBe(`${BASE}/paper-watch/activation/events?status=capped&limit=10`);
    await valyu.workflows.activations.list({ limit: 5, cursor: "abc" });
    expect(get.mock.calls[2][0]).toBe(`${BASE}/activations?limit=5&cursor=abc`);
  });

  it("puts ownerOrg in the query", async () => {
    const { valyu, get } = makeClient();
    await valyu.workflows.activations.get("paper-watch", { ownerOrg: "acme" });
    expect(get.mock.calls[0][0]).toBe(`${BASE}/paper-watch/activation?owner_org=acme`);
  });

  it("starts a test run with confirm, block and an idempotency key", async () => {
    const { valyu, post } = makeClient({ run_id: "wfr_1" });
    await valyu.workflows.activations.test("paper-watch", {
      confirm: true,
      sample: { company: "Acme" },
      block: "new_paper",
      idempotencyKey: "test-key-1",
    });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/paper-watch/activation/test`);
    expect(post.mock.calls[0][1]).toEqual({ sample: { company: "Acme" }, confirm: true, block: "new_paper" });
    expect(post.mock.calls[0][2].headers["Idempotency-Key"]).toBe("test-key-1");
  });

  it("previews trigger blocks", async () => {
    const { valyu, post } = makeClient({ ok: true });
    await valyu.workflows.activations.previewTriggers({ name: "paper-watch", version: 2 });
    expect(post.mock.calls[0][0]).toBe(`${BASE}/validate/triggers`);
    expect(post.mock.calls[0][1]).toEqual({ name: "paper-watch", version: 2 });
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
    const r: any = await valyu.workflows.activations.create("paper-watch");
    expect(r.success).toBe(false);
    expect(r.code).toBe("workflow_activation.invalid");
    expect(r.httpStatus).toBe(400);
    expect(r.fields[0].field).toBe("foo");
  });
});
