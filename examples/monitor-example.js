// Monitor: a standing query that new papers are scored against.
// Monitor is available on every plan until 1 January 2027, billed in credits; from then it needs a subscription plan. Run with VALYU_API_KEY set.
const { Valyu, verifyMonitorWebhookSignature } = require("valyu-js");

async function main() {
  const valyu = new Valyu(process.env.VALYU_API_KEY);

  // Each match sent to your webhook as it happens, with no DeepResearch.
  const created = await valyu.monitor.create({
    name: "CRISPR delivery",
    query: "in vivo CRISPR base editing",
    sources: ["arxiv", "pubmed", "biorxiv"],
    webhookUrl: "https://example.com/hooks/valyu",
  });
  if (!created.success || !created.monitor) {
    console.error("create failed:", created.code, created.httpStatus, created.error);
    return;
  }
  const monitor = created.monitor;
  console.log("created", monitor.id);
  console.log("webhook secret (store it, it is shown once):", monitor.webhook_secret);

  // Check your receiver.
  const test = await valyu.monitor.testWebhook(monitor.id);
  console.log("webhook test:", test.success, test.delivered, test.receiver_status_code, test.receiver_error);

  // Pull alerts, newest first.
  const { alerts = [] } = await valyu.monitor.alerts.list({ monitorId: monitor.id, limit: 10 });
  console.log("alerts:", alerts.length);
  if (alerts.length > 0) {
    await valyu.monitor.feedback.submit(alerts[0].id, { isMatch: true });
  }

  // Batch matches into a daily digest at 09:00 London time, with one fast
  // DeepResearch report per digest.
  await valyu.monitor.update(monitor.id, {
    digest: { every: "day", at: "09:00", timezone: "Europe/London" },
    deepResearch: { mode: "fast" },
  });

  // Turn research off again; the digest stays.
  await valyu.monitor.update(monitor.id, { deepResearch: null });

  // Pause it, then delete it.
  await valyu.monitor.pause(monitor.id);
  await valyu.monitor.delete(monitor.id);
}

// In your webhook handler, verify the raw body before parsing it, with the
// Standard Webhooks headers:
// const ok = verifyMonitorWebhookSignature(rawBody, req.headers["webhook-signature"],
//   req.headers["webhook-timestamp"], secret, { webhookId: req.headers["webhook-id"] });
// or with the Valyu headers:
// const ok = verifyMonitorWebhookSignature(rawBody, req.headers["x-valyu-signature"],
//   req.headers["x-valyu-timestamp"], secret);

main().catch(console.error);
