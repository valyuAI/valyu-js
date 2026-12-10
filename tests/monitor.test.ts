/**
 * Monitor namespace: what each call sends (URL, snake_case body, query string),
 * what it returns, how failures are shaped, and webhook signature checks.
 *
 * The HTTP client is replaced with mocks, so nothing leaves the process.
 */

import { createHmac } from "crypto";
import { Valyu, verifyContentsWebhookSignature, verifyMonitorWebhook, verifyMonitorWebhookSignature } from "../src/index";

const BASE = "https://api.valyu.ai/v1";
const MONITOR_ID = "8f3c2a10-5b1e-4c3a-9d2e-7a1b6c0d4e11";
const ALERT_ID = "c41d9e02-7f6a-4b8e-a1d3-5e2f9c0b7a64";

const MONITOR = {
  id: MONITOR_ID,
  name: "CRISPR delivery",
  query: "in vivo CRISPR base editing",
  active: true,
  webhook_url: "https://example.com/hooks/valyu",
  digest: null,
  deep_research: null,
  created_at: "2026-10-28T10:00:00.118+00:00",
  updated_at: "2026-10-28T10:00:00.118+00:00",
};

function makeClient() {
  const valyu = new Valyu("val_test");
  const mocks = {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  };
  (valyu as any).client = mocks;
  (valyu as any).sleep = jest.fn().mockResolvedValue(undefined);
  return { valyu, ...mocks };
}

function ok(data: any) {
  return { status: 200, data, headers: {} };
}

/** A rejection shaped like the Monitor API's RFC 9457 problem. */
function problem(status: number, body: Record<string, any>, headers: Record<string, string> = {}) {
  return {
    response: {
      status,
      data: {
        type: `https://docs.valyu.ai/errors/${body.code}`,
        title: "Problem",
        status,
        retryable: false,
        instance: "tx_3b1f0c7e",
        hint: "A hint.",
        ...body,
      },
      headers,
    },
    message: `Request failed with status code ${status}`,
  };
}

describe("monitor.create", () => {
  it("posts to /monitor and sends only what was set, in snake_case", async () => {
    const { valyu, post } = makeClient();
    post.mockResolvedValue(ok({ ...MONITOR, webhook_secret: "s".repeat(64) }));

    const result = await valyu.monitor.create({
      query: "in vivo CRISPR base editing",
      name: "CRISPR delivery",
      sources: ["arxiv", "pubmed", "patents_us", "patents_eu"],
      active: true,
      webhookUrl: "https://example.com/hooks/valyu",
      pauseAt: "2026-12-01T00:00:00Z",
      emailAlerts: true,
      emailRecipients: ["alice@example.com"],
      extract: { schema: { type: "object", properties: { method: { type: "string" } } } },
      digest: { every: "week", at: "08:00", timezone: "Europe/London", days: [1, 4] },
      deepResearch: {
        mode: "fast",
        query: "Summarise the method.",
        settings: { output_formats: ["markdown"] },
      },
    });

    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][0]).toBe(`${BASE}/monitor`);
    expect(post.mock.calls[0][1]).toEqual({
      query: "in vivo CRISPR base editing",
      name: "CRISPR delivery",
      sources: ["arxiv", "pubmed", "patents_us", "patents_eu"],
      active: true,
      webhook_url: "https://example.com/hooks/valyu",
      pause_at: "2026-12-01T00:00:00Z",
      email_alerts: true,
      email_recipients: ["alice@example.com"],
      extract: { schema: { type: "object", properties: { method: { type: "string" } } } },
      digest: { every: "week", at: "08:00", timezone: "Europe/London", days: [1, 4] },
      deep_research: {
        mode: "fast",
        query: "Summarise the method.",
        settings: { output_formats: ["markdown"] },
      },
    });
    expect(post.mock.calls[0][2].headers["x-api-key"]).toBe("val_test");
    expect(result.success).toBe(true);
    expect(result.monitor?.id).toBe(MONITOR_ID);
    expect(result.monitor?.webhook_secret).toHaveLength(64);
  });

  it("leaves out everything that was not set, but sends an explicit null", async () => {
    const { valyu, post } = makeClient();
    post.mockResolvedValue(ok(MONITOR));

    await valyu.monitor.create({ query: "q", digest: {}, deepResearch: {} });
    expect(post.mock.calls[0][1]).toEqual({ query: "q", digest: {}, deep_research: {} });

    post.mockClear();
    await valyu.monitor.create({ query: "q", sources: null, webhookUrl: null, name: null });
    expect(post.mock.calls[0][1]).toEqual({ query: "q", sources: null, webhook_url: null, name: null });
  });

  it("returns the API's problem as one readable error plus the fields to branch on", async () => {
    const { valyu, post } = makeClient();
    post.mockRejectedValue(
      problem(
        409,
        { code: "monitor_exists", detail: "You already have a monitor with this query.", recovery: { monitor_id: MONITOR_ID } },
        { "x-valyu-tx-id": "tx_3b1f0c7e" }
      )
    );

    const result = await valyu.monitor.create({ query: "q" });

    expect(result).toMatchObject({
      success: false,
      error: "You already have a monitor with this query. A hint.",
      code: "monitor_exists",
      httpStatus: 409,
      hint: "A hint.",
      retryable: false,
      requestId: "tx_3b1f0c7e",
      recovery: { monitor_id: MONITOR_ID },
    });
  });

  it("appends the problem's hint to error as its own sentence, so a 402 says how to fix it, and keeps hint as its own field", async () => {
    const HINT = "Raise this key's spend cap on the API keys page, or create the monitor with a key that has room.";
    const { valyu, post } = makeClient();
    post.mockRejectedValue(
      problem(402, {
        code: "spend_cap_reached",
        detail: "This key's spend cap cannot pay today's monitor charge.",
        hint: HINT,
      })
    );

    const result = await valyu.monitor.create({ query: "q" });

    expect(result).toMatchObject({
      success: false,
      error: `This key's spend cap cannot pay today's monitor charge. ${HINT}`,
      hint: HINT,
      code: "spend_cap_reached",
      httpStatus: 402,
    });
  });

  it("refuses an unknown option key without sending a request, naming the camelCase key it meant", async () => {
    const { valyu, get, post, patch } = makeClient();

    const created = await valyu.monitor.create({ query: "q", webhook_url: "https://example.com/h" } as any);
    const listed = await valyu.monitor.alerts.list({ monitor_id: MONITOR_ID } as any);
    const updated = await valyu.monitor.update(MONITOR_ID, { digest: { runAt: "09:00" } } as any);
    const typo = await valyu.monitor.list({ limt: 5 } as any);

    expect(post).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(patch).not.toHaveBeenCalled();
    expect(created).toEqual({ success: false, error: "Unknown option `webhook_url`. Did you mean `webhookUrl`?" });
    expect(listed).toEqual({ success: false, error: "Unknown option `monitor_id`. Did you mean `monitorId`?" });
    expect(updated.error).toBe("Unknown option `digest.runAt`. Known options: digest.every, digest.at, digest.timezone, digest.days.");
    expect(typo.error).toBe("Unknown option `limt`. Known options: limit, offset.");
  });

  it("keeps field_errors from a 400", async () => {
    const { valyu, post } = makeClient();
    post.mockRejectedValue(
      problem(400, {
        code: "invalid_request",
        detail: "`query` must be a non-empty string.",
        field_errors: [{ field: "query", error: "required" }],
      })
    );

    const result = await valyu.monitor.create({ query: "" });

    expect(result.success).toBe(false);
    expect(result.fieldErrors).toEqual([{ field: "query", error: "required" }]);
  });

  it("reads the gateway's own 401 and 403 bodies, which have no detail", async () => {
    const { valyu, post } = makeClient();
    post.mockRejectedValueOnce({
      response: { status: 403, data: { error: "Forbidden", message: "Access denied - API key is invalid, disabled, or revoked" }, headers: {} },
      message: "Request failed with status code 403",
    });
    const forbidden = await valyu.monitor.create({ query: "q" });
    expect(forbidden).toMatchObject({ success: false, httpStatus: 403, error: "Access denied - API key is invalid, disabled, or revoked" });

    post.mockRejectedValueOnce({ message: "timeout of 120000ms exceeded" });
    const timeout = await valyu.monitor.create({ query: "q" });
    expect(timeout).toMatchObject({ success: false, error: "timeout of 120000ms exceeded" });
    expect(timeout).not.toHaveProperty("httpStatus");
    expect(timeout).not.toHaveProperty("code");
  });

  it("retries a 429, which means the request was never accepted", async () => {
    const { valyu, post } = makeClient();
    post
      .mockRejectedValueOnce({
        response: { status: 429, data: { error: "rate_limited", message: "Too many requests", retry_after: 1 }, headers: {} },
        message: "Request failed with status code 429",
      })
      .mockResolvedValueOnce(ok(MONITOR));

    const result = await valyu.monitor.create({ query: "q" });

    expect(post).toHaveBeenCalledTimes(2);
    expect(result.success).toBe(true);
  });
});

describe("monitor.list, get, update, delete", () => {
  it("lists with limit and offset, and with no query string when none is set", async () => {
    const { valyu, get } = makeClient();
    get.mockResolvedValue(ok({ monitors: [MONITOR], has_more: false }));

    const result = await valyu.monitor.list({ limit: 20, offset: 40 });
    expect(get.mock.calls[0][0]).toBe(`${BASE}/monitor?limit=20&offset=40`);
    expect(result).toMatchObject({ success: true, has_more: false });
    expect(result.monitors).toHaveLength(1);

    get.mockClear();
    await valyu.monitor.list();
    expect(get.mock.calls[0][0]).toBe(`${BASE}/monitor`);
  });

  it("reads one monitor and encodes the id", async () => {
    const { valyu, get } = makeClient();
    get.mockResolvedValue(ok(MONITOR));

    const result = await valyu.monitor.get(MONITOR_ID);
    expect(get.mock.calls[0][0]).toBe(`${BASE}/monitor/${MONITOR_ID}`);
    expect(result.monitor?.query).toBe("in vivo CRISPR base editing");

    get.mockClear();
    await valyu.monitor.get("a/b c");
    expect(get.mock.calls[0][0]).toBe(`${BASE}/monitor/a%2Fb%20c`);
  });

  it("patches only the fields given, and replaces settings whole as sent", async () => {
    const { valyu, patch } = makeClient();
    patch.mockResolvedValue(ok({ ...MONITOR, active: false, email_alerts: false, email_recipients: null }));

    const result = await valyu.monitor.update(MONITOR_ID, {
      active: false,
      emailAlerts: false,
      emailRecipients: null,
      deepResearch: { settings: {} },
    });

    expect(patch.mock.calls[0][0]).toBe(`${BASE}/monitor/${MONITOR_ID}`);
    expect(patch.mock.calls[0][1]).toEqual({
      active: false,
      email_alerts: false,
      email_recipients: null,
      deep_research: { settings: {} },
    });
    expect(result.monitor?.active).toBe(false);
    expect(result.monitor?.email_alerts).toBe(false);
    expect(result.monitor?.email_recipients).toBeNull();
  });

  // Protects the on/off contract of the two optional features: a regression that drops an
  // explicit null (so `deepResearch: null` could never turn research off), sends a legacy
  // `enabled`/`run` key, or misreads a null or set `digest`/`deep_research` fails here.
  it("sends null to turn digest and research off, and reads both off and both on", async () => {
    const { valyu, patch } = makeClient();
    patch.mockResolvedValueOnce(ok(MONITOR));

    const off = await valyu.monitor.update(MONITOR_ID, { digest: null, deepResearch: null });

    expect(patch.mock.calls[0][1]).toEqual({ digest: null, deep_research: null });
    expect(JSON.stringify(patch.mock.calls[0][1])).toBe('{"digest":null,"deep_research":null}');
    expect(off.monitor?.digest).toBeNull();
    expect(off.monitor?.deep_research).toBeNull();

    const on = {
      ...MONITOR,
      digest: { every: "week", at: "09:00", timezone: "Europe/London", days: [1, 4], next_run_at: "2026-12-14T09:00:00+00:00" },
      deep_research: { mode: "fast", query: null, settings: {} },
    };
    patch.mockResolvedValueOnce(ok(on));
    const result = await valyu.monitor.update(MONITOR_ID, {
      digest: { every: "week", days: [1, 4] },
      deepResearch: { mode: "fast" },
    });

    expect(patch.mock.calls[1][1]).toEqual({ digest: { every: "week", days: [1, 4] }, deep_research: { mode: "fast" } });
    expect(result.monitor?.digest?.next_run_at).toBe("2026-12-14T09:00:00+00:00");
    expect(result.monitor?.digest?.days).toEqual([1, 4]);
    expect(result.monitor?.deep_research?.mode).toBe("fast");
  });

  it("deletes and returns the id and the deleted flag", async () => {
    const { valyu, delete: del } = makeClient();
    del.mockResolvedValue(ok({ id: MONITOR_ID, deleted: true }));

    const result = await valyu.monitor.delete(MONITOR_ID);

    expect(del.mock.calls[0][0]).toBe(`${BASE}/monitor/${MONITOR_ID}`);
    expect(result).toEqual({ success: true, id: MONITOR_ID, deleted: true });
  });

  it("pauses and resumes by patching only active", async () => {
    const { valyu, patch } = makeClient();
    patch.mockResolvedValueOnce(ok({ ...MONITOR, active: false })).mockResolvedValueOnce(ok(MONITOR));

    const paused = await valyu.monitor.pause(MONITOR_ID);
    const resumed = await valyu.monitor.resume(MONITOR_ID);

    expect(patch.mock.calls[0][0]).toBe(`${BASE}/monitor/${MONITOR_ID}`);
    expect(patch.mock.calls[0][1]).toEqual({ active: false });
    expect(patch.mock.calls[1][1]).toEqual({ active: true });
    expect(paused.monitor?.active).toBe(false);
    expect(resumed.monitor?.active).toBe(true);
  });

  // Protects the system pause reason: a regression that drops `paused_reason` from the monitor, or narrows it to
  // the three reasons known today, would hide why a monitor stopped or break callers when the API adds a reason.
  it("returns paused_reason as sent, for a known reason and for one the SDK does not know yet", async () => {
    const { valyu, get } = makeClient();
    get
      .mockResolvedValueOnce(ok({ ...MONITOR, active: false, paused_reason: "spend_cap_reached" }))
      .mockResolvedValueOnce(ok({ ...MONITOR, active: false, paused_reason: "subscription_required" }))
      .mockResolvedValueOnce(ok({ ...MONITOR, active: false, paused_reason: "a_future_reason" }))
      .mockResolvedValueOnce(ok({ ...MONITOR, paused_reason: null }));

    const capped = await valyu.monitor.get(MONITOR_ID);
    const unsubscribed = await valyu.monitor.get(MONITOR_ID);
    const future = await valyu.monitor.get(MONITOR_ID);
    const active = await valyu.monitor.get(MONITOR_ID);

    expect(capped).toMatchObject({ success: true, monitor: { active: false, paused_reason: "spend_cap_reached" } });
    expect(unsubscribed.monitor?.paused_reason).toBe("subscription_required");
    expect(future.monitor?.paused_reason).toBe("a_future_reason");
    expect(active.monitor?.paused_reason).toBeNull();
  });

  it("reports a missing monitor as a failure with its code", async () => {
    const { valyu, get } = makeClient();
    get.mockRejectedValue(problem(404, { code: "monitor_not_found", detail: `No monitor with id ${MONITOR_ID}.` }));

    const result = await valyu.monitor.get(MONITOR_ID);

    expect(result).toMatchObject({ success: false, code: "monitor_not_found", httpStatus: 404 });
  });
});

describe("monitor webhook calls", () => {
  it("tests the webhook and keeps a failing receiver a success with delivered false", async () => {
    const { valyu, post } = makeClient();
    post.mockResolvedValue(ok({ delivered: false, status_code: 500, error: "http 500" }));

    const result = await valyu.monitor.testWebhook(MONITOR_ID);

    expect(post.mock.calls[0][0]).toBe(`${BASE}/monitor/${MONITOR_ID}/webhook/test`);
    expect(result).toEqual({ success: true, delivered: false, receiver_status_code: 500, receiver_error: "http 500" });
  });

  it("does not let the receiver's error text pass for a failed call", async () => {
    const { valyu, post } = makeClient();
    post.mockResolvedValue(ok({ delivered: true, status_code: 200, error: null }));

    const result = await valyu.monitor.testWebhook(MONITOR_ID);

    expect(result.success).toBe(true);
    expect(result.error).toBeUndefined();
    expect(result.receiver_error).toBeNull();
  });

  it("rotates the secret and returns the monitor with the new one", async () => {
    const { valyu, post } = makeClient();
    post.mockResolvedValue(ok({ ...MONITOR, webhook_secret: "n".repeat(64) }));

    const result = await valyu.monitor.rotateWebhookSecret(MONITOR_ID);

    expect(post.mock.calls[0][0]).toBe(`${BASE}/monitor/${MONITOR_ID}/webhook/rotate`);
    expect(result.monitor?.webhook_secret).toBe("n".repeat(64));
  });

  it("reports a monitor with no webhook as webhook_not_configured", async () => {
    const { valyu, post } = makeClient();
    post.mockRejectedValue(problem(409, { code: "webhook_not_configured", detail: "This monitor has no webhook_url." }));

    const result = await valyu.monitor.testWebhook(MONITOR_ID);

    expect(result).toMatchObject({ success: false, code: "webhook_not_configured", httpStatus: 409 });
  });
});

describe("monitor.alerts", () => {
  it("builds the query string from the filters that were set, in the API's names", async () => {
    const { valyu, get } = makeClient();
    get.mockResolvedValue(ok({ alerts: [], has_more: false }));

    await valyu.monitor.alerts.list({ monitorId: MONITOR_ID, status: "started", limit: 5, offset: 10 });

    expect(get.mock.calls[0][0]).toBe(`${BASE}/monitor/alerts?monitor_id=${MONITOR_ID}&status=started&limit=5&offset=10`);
  });

  it("encodes a timestamp offset, so a + is not read as a space", async () => {
    const { valyu, get } = makeClient();
    get.mockResolvedValue(ok({ alerts: [], has_more: false }));

    await valyu.monitor.alerts.list({ since: "2026-11-10T00:00:00+00:00", until: "2026-11-17T00:00:00Z" });

    const url: string = get.mock.calls[0][0];
    expect(url).toContain("since=2026-11-10T00%3A00%3A00%2B00%3A00");
    expect(url).toContain("until=2026-11-17T00%3A00%3A00Z");
    expect(url).not.toContain("+");
  });

  it("lists with no query string when no filter is set", async () => {
    const { valyu, get } = makeClient();
    get.mockResolvedValue(ok({ alerts: [], has_more: false }));

    const result = await valyu.monitor.alerts.list();

    expect(get.mock.calls[0][0]).toBe(`${BASE}/monitor/alerts`);
    expect(result).toEqual({ success: true, alerts: [], has_more: false });
  });

  it("reads one alert and keeps a null score and the story_id as sent", async () => {
    const { valyu, get } = makeClient();
    get.mockResolvedValue(
      ok({ id: ALERT_ID, status: "started", deepresearch_id: "dr_1", score: null, story_id: "story:123" })
    );

    const result = await valyu.monitor.alerts.get(ALERT_ID);

    expect(get.mock.calls[0][0]).toBe(`${BASE}/monitor/alerts/${ALERT_ID}`);
    expect(result.alert?.deepresearch_id).toBe("dr_1");
    expect(result.alert?.score).toBeNull();
    expect(result.alert?.story_id).toBe("story:123");
  });

  it("surfaces a 400 on a bad filter with its field", async () => {
    const { valyu, get } = makeClient();
    get.mockRejectedValue(
      problem(400, { code: "invalid_request", detail: "`limit` must be between 1 and 100.", field_errors: [{ field: "limit", error: "range" }] })
    );

    const result = await valyu.monitor.alerts.list({ limit: 101 });

    expect(result).toMatchObject({ success: false, code: "invalid_request", fieldErrors: [{ field: "limit", error: "range" }] });
  });
});

describe("monitor.feedback", () => {
  it("submits is_match, and feedback only when given", async () => {
    const { valyu, post } = makeClient();
    post.mockResolvedValue(ok({ alert_id: ALERT_ID, is_match: false, feedback: "Only mentioned in passing.", item_title: null, created_at: "t" }));

    const result = await valyu.monitor.feedback.submit(ALERT_ID, { isMatch: false, feedback: "Only mentioned in passing." });

    expect(post.mock.calls[0][0]).toBe(`${BASE}/monitor/alerts/${ALERT_ID}/feedback`);
    expect(post.mock.calls[0][1]).toEqual({ is_match: false, feedback: "Only mentioned in passing." });
    expect(result.feedback).toMatchObject({ is_match: false });

    post.mockClear();
    await valyu.monitor.feedback.submit(ALERT_ID, { isMatch: true });
    expect(post.mock.calls[0][1]).toEqual({ is_match: true });
  });

  it("returns null when an alert has no feedback", async () => {
    const { valyu, get } = makeClient();
    get.mockResolvedValue(ok({ feedback: null }));

    const result = await valyu.monitor.feedback.get(ALERT_ID);

    expect(get.mock.calls[0][0]).toBe(`${BASE}/monitor/alerts/${ALERT_ID}/feedback`);
    expect(result).toEqual({ success: true, feedback: null });
  });

  it("deletes and says whether there was anything to remove", async () => {
    const { valyu, delete: del } = makeClient();
    del.mockResolvedValue(ok({ alert_id: ALERT_ID, deleted: false }));

    const result = await valyu.monitor.feedback.delete(ALERT_ID);

    expect(del.mock.calls[0][0]).toBe(`${BASE}/monitor/alerts/${ALERT_ID}/feedback`);
    expect(result).toEqual({ success: true, alert_id: ALERT_ID, deleted: false });
  });

  it("lists a monitor's feedback with an optional limit", async () => {
    const { valyu, get } = makeClient();
    get.mockResolvedValue(ok({ feedback: [], has_more: false }));

    await valyu.monitor.feedback.list(MONITOR_ID, { limit: 500 });
    expect(get.mock.calls[0][0]).toBe(`${BASE}/monitor/${MONITOR_ID}/feedback?limit=500`);

    get.mockClear();
    await valyu.monitor.feedback.list(MONITOR_ID);
    expect(get.mock.calls[0][0]).toBe(`${BASE}/monitor/${MONITOR_ID}/feedback`);
  });
});

describe("verifyMonitorWebhookSignature", () => {
  // A real signature for this exact body, timestamp and secret (HMAC-SHA256 over "<timestamp>.<body>").
  const HMAC_FIXTURE = "9f2c4e1ab37d58c06e9a1f4b2d7c3e8a5b0f6d1c9e4a7b2f8d3c6e1a0b5f9d47";
  const TIMESTAMP = "1793187461";
  const BODY =
    '{"type":"monitor.alert","monitor_id":"8f3c2a10-5b1e-4c3a-9d2e-7a1b6c0d4e11","alert":{"id":"c41d9e02-7f6a-4b8e-a1d3-5e2f9c0b7a64","monitor_id":"8f3c2a10-5b1e-4c3a-9d2e-7a1b6c0d4e11","query":"in vivo CRISPR base editing","item":{"title":"Lipid nanoparticle delivery of adenine base editors in non-human primates","url":"https://arxiv.org/abs/2610.31703"},"score":0.9712,"status":"started","status_reason":null,"deepresearch_id":"94771a01-b6eb-4468-a7fb-0547c4ed0c10","matched_at":"2026-10-28T11:37:00.412+00:00","started_at":"2026-10-28T11:37:36.208+00:00"}}';
  const SIGNATURE = "sha256=e88fbaa28f8411cb5db285344b7b56ee59cd178262402a1c1ac87823f4b5dff6";
  const now = Number(TIMESTAMP);

  it("accepts the genuine signature inside the time window", () => {
    expect(verifyMonitorWebhookSignature(BODY, SIGNATURE, TIMESTAMP, HMAC_FIXTURE, { now })).toBe(true);
    expect(verifyMonitorWebhookSignature(BODY, SIGNATURE, TIMESTAMP, HMAC_FIXTURE, { now: now + 299 })).toBe(true);
  });

  it("rejects a changed body, a wrong secret and a wrong signature", () => {
    expect(verifyMonitorWebhookSignature(BODY + " ", SIGNATURE, TIMESTAMP, HMAC_FIXTURE, { now })).toBe(false);
    expect(verifyMonitorWebhookSignature(BODY, SIGNATURE, TIMESTAMP, "0".repeat(64), { now })).toBe(false);
    expect(verifyMonitorWebhookSignature(BODY, "sha256=" + "0".repeat(64), TIMESTAMP, HMAC_FIXTURE, { now })).toBe(false);
    expect(verifyMonitorWebhookSignature(BODY, "short", TIMESTAMP, HMAC_FIXTURE, { now })).toBe(false);
  });

  it("rejects an old or future timestamp, unless the check is turned off", () => {
    expect(verifyMonitorWebhookSignature(BODY, SIGNATURE, TIMESTAMP, HMAC_FIXTURE, { now: now + 301 })).toBe(false);
    expect(verifyMonitorWebhookSignature(BODY, SIGNATURE, TIMESTAMP, HMAC_FIXTURE, { now: now - 301 })).toBe(false);
    expect(verifyMonitorWebhookSignature(BODY, SIGNATURE, TIMESTAMP, HMAC_FIXTURE, { now: now + 301, toleranceSeconds: 600 })).toBe(true);
    expect(verifyMonitorWebhookSignature(BODY, SIGNATURE, TIMESTAMP, HMAC_FIXTURE, { now: now + 100000, toleranceSeconds: null })).toBe(true);
  });

  it("rejects a timestamp that is not a number", () => {
    expect(verifyMonitorWebhookSignature(BODY, SIGNATURE, "yesterday", HMAC_FIXTURE, { toleranceSeconds: null })).toBe(false);
  });

  it("verifies a Standard Webhooks v1 signature with the webhook-id", () => {
    // The test vector published with the Standard Webhooks specification.
    const specVector = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
    const webhookId = "msg_p5jXN8AQM9LWM0D4loKWxJek";
    const ts = "1614265330";
    const body = '{"test": 2432232314}';
    const sig = "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=";
    const at = { webhookId, now: Number(ts) };

    expect(verifyMonitorWebhookSignature(body, sig, ts, specVector, at)).toBe(true);
    expect(verifyMonitorWebhookSignature(body, sig, ts, specVector.slice(6), at)).toBe(true);
    expect(verifyMonitorWebhookSignature(Buffer.from(body), sig, ts, specVector, at)).toBe(true);
    // Several space-separated signatures (a key rotation): any match is enough.
    expect(verifyMonitorWebhookSignature(body, `v1,bm90IGl0 ${sig}`, ts, specVector, at)).toBe(true);
    expect(verifyMonitorWebhookSignature(body, [sig], ts, specVector, at)).toBe(true);

    expect(verifyMonitorWebhookSignature(body, sig, ts, specVector, { ...at, webhookId: "msg_other" })).toBe(false);
    expect(verifyMonitorWebhookSignature(body + " ", sig, ts, specVector, at)).toBe(false);
    expect(verifyMonitorWebhookSignature(body, sig, ts, specVector, { ...at, now: Number(ts) + 301 })).toBe(false);
    expect(verifyMonitorWebhookSignature(body, sig, ts, "whsec_not!valid!base64", at)).toBe(false);
    // Without the webhook-id a v1 signature is not checked as one.
    expect(verifyMonitorWebhookSignature(body, sig, ts, specVector, { now: Number(ts) })).toBe(false);
  });

  it("verifies the Standard Webhooks signature of a Monitor delivery keyed by the hex webhook_secret", () => {
    const webhookId = "msg_01J9Z7Y8X9W0V1U2T3S4R5Q6P7";
    // HMAC-SHA256 over "<webhook-id>.<timestamp>.<body>", keyed by the base64-decoded secret.
    const sig = "v1,/5VZBfN97OE4ad49OR+0g050yO9AxiEhPdfs6XjNw9U=";

    expect(verifyMonitorWebhookSignature(BODY, sig, TIMESTAMP, HMAC_FIXTURE, { webhookId, now })).toBe(true);
    expect(verifyMonitorWebhookSignature(BODY, sig, TIMESTAMP, `whsec_${HMAC_FIXTURE}`, { webhookId, now })).toBe(true);
    // The two schemes are not interchangeable.
    expect(verifyMonitorWebhookSignature(BODY, SIGNATURE, TIMESTAMP, HMAC_FIXTURE, { webhookId, now })).toBe(false);
    expect(verifyMonitorWebhookSignature(BODY, sig, TIMESTAMP, HMAC_FIXTURE, { now })).toBe(false);
  });

  it("returns false instead of throwing for missing, malformed or non-ASCII headers", () => {
    const verify = verifyMonitorWebhookSignature as (...args: any[]) => boolean;
    // Same string length as a valid signature, but more UTF-8 bytes.
    const nonAscii = "sha256=" + "é".repeat(64);
    const cases: any[][] = [
      [BODY, undefined, TIMESTAMP, HMAC_FIXTURE, { now }],
      [BODY, null, TIMESTAMP, HMAC_FIXTURE, { now }],
      [BODY, SIGNATURE, undefined, HMAC_FIXTURE, { now }],
      [BODY, SIGNATURE, null, HMAC_FIXTURE, { now }],
      [BODY, SIGNATURE, "", HMAC_FIXTURE, { toleranceSeconds: null }],
      [BODY, SIGNATURE, "1.5e9", HMAC_FIXTURE, { toleranceSeconds: null }],
      [BODY, SIGNATURE, [TIMESTAMP, TIMESTAMP], HMAC_FIXTURE, { now }],
      [BODY, [], TIMESTAMP, HMAC_FIXTURE, { now }],
      [BODY, nonAscii, TIMESTAMP, HMAC_FIXTURE, { now }],
      [BODY, "v1,é", TIMESTAMP, HMAC_FIXTURE, { now, webhookId: "msg_1" }],
      [BODY, undefined, TIMESTAMP, HMAC_FIXTURE, { now, webhookId: "msg_1" }],
      [BODY, SIGNATURE, TIMESTAMP, HMAC_FIXTURE, { now, webhookId: null }],
      [BODY, SIGNATURE, TIMESTAMP, undefined, { now }],
      [BODY, SIGNATURE, TIMESTAMP, "", { now }],
      [undefined, SIGNATURE, TIMESTAMP, HMAC_FIXTURE, { now }],
      [{ parsed: true }, SIGNATURE, TIMESTAMP, HMAC_FIXTURE, { now }],
      [BODY, SIGNATURE, TIMESTAMP, HMAC_FIXTURE, { now: Number.NaN }],
      [BODY, SIGNATURE, TIMESTAMP, HMAC_FIXTURE, { now, toleranceSeconds: Number.NaN }],
    ];
    for (const args of cases) {
      expect(() => verify(...args)).not.toThrow();
      expect(verify(...args)).toBe(false);
    }
  });

  it("keeps verifyContentsWebhookSignature, the same scheme, from throwing on a missing or non-ASCII signature", () => {
    const verify = verifyContentsWebhookSignature as (...args: any[]) => boolean;
    expect(verify(BODY, SIGNATURE, TIMESTAMP, HMAC_FIXTURE)).toBe(true);
    for (const signature of [undefined, null, "sha256=" + "é".repeat(64)]) {
      expect(() => verify(BODY, signature, TIMESTAMP, HMAC_FIXTURE)).not.toThrow();
      expect(verify(BODY, signature, TIMESTAMP, HMAC_FIXTURE)).toBe(false);
    }
  });

  it("takes header values in the shapes Node and Express hand over", () => {
    const headers: Record<string, string | string[] | undefined> = {
      "x-valyu-signature": [SIGNATURE],
      "x-valyu-timestamp": TIMESTAMP,
    };
    expect(
      verifyMonitorWebhookSignature(BODY, headers["x-valyu-signature"], headers["x-valyu-timestamp"], HMAC_FIXTURE, { now })
    ).toBe(true);
  });

  it("verifies in one line with verifyMonitorWebhook(body, headers, secret)", () => {
    const webhookId = "msg_01J9Z7Y8X9W0V1U2T3S4R5Q6P7";
    const key = Buffer.from(HMAC_FIXTURE, "base64");
    const stdSig =
      "v1," +
      createHmac("sha256", key).update(`${webhookId}.${TIMESTAMP}.${BODY}`).digest("base64");

    expect(
      verifyMonitorWebhook(
        BODY,
        { "Webhook-Id": webhookId, "Webhook-Timestamp": TIMESTAMP, "Webhook-Signature": stdSig },
        HMAC_FIXTURE,
        { now }
      )
    ).toBe(true);
    expect(
      verifyMonitorWebhook(
        Buffer.from(BODY),
        new Headers({ "X-Valyu-Timestamp": TIMESTAMP, "X-Valyu-Signature": SIGNATURE }),
        HMAC_FIXTURE,
        { now }
      )
    ).toBe(true);
    expect(verifyMonitorWebhook(BODY, {}, HMAC_FIXTURE, { now })).toBe(false);
  });

  it("falls back to the Valyu signature when the Standard one fails, and never throws on bad headers", () => {
    const headers = {
      "webhook-id": "msg_1",
      "webhook-timestamp": TIMESTAMP,
      "webhook-signature": "v1,AAAA",
      "x-valyu-timestamp": TIMESTAMP,
      "x-valyu-signature": SIGNATURE,
    };
    expect(verifyMonitorWebhook(BODY, headers, HMAC_FIXTURE, { now })).toBe(true);
    for (const bad of [null, undefined, "headers" as any, 42 as any]) {
      expect(() => verifyMonitorWebhook(BODY, bad, HMAC_FIXTURE, { now })).not.toThrow();
      expect(verifyMonitorWebhook(BODY, bad, HMAC_FIXTURE, { now })).toBe(false);
    }
  });
});
