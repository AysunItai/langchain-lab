"use strict";

const express = require("express");
const router = express.Router();

const { runAgentOnce, runAgentStreamSSE, resumeApprovedRun } = require("../src/llm/langchain_agent");

/**
 * POST /api/agent/run
 * Body:
 * {
 *   provider: "openai"|"anthropic",
 *   input: "string",
 *   env: { ... },
 *   enabled_tools: ["..."] (optional),
 *   model: "..." (optional)
 * }
 */
router.post("/run", async (req, res) => {
  try {
    const result = await runAgentOnce(req.body || {});
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message || String(e) });
  }
});

/**
 * GET /api/agent/stream?provider=openai&input=...&model=... (optional)
 * Streams tokens + events via SSE.
 */
router.get("/stream", async (req, res) => {
  // SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  // Helper to send SSE
  const send = (event, data) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    await runAgentStreamSSE({ query: req.query, send });
    // end is handled inside
  } catch (e) {
    send("error", { error: e.message || String(e) });
    res.end();
  }
});

/**
 * POST /api/agent/approve
 * Body:
 * {
 *   run_id: "string",
 *   approve: true|false
 * }
 */
router.post("/approve", async (req, res) => {
  try {
    const { run_id, approve } = req.body || {};
    const result = await resumeApprovedRun({ run_id, approve: approve === true });
    res.json(result);
  } catch (e) {
    res.status(500).json({ error: e.message || String(e) });
  }
});

module.exports = router;
