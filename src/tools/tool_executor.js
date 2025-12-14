"use strict";

const crypto = require("crypto");

// In-memory store for approval-paused tool calls
const approvals = new Map();

/**
 * Execute a "macro tool".
 * - If requiresApproval: store pending call, return approval_required payload.
 * - Else: execute now.
 */
async function executeTool({ macro, input, env }) {
  if (macro.requiresApproval) {
    const run_id = crypto.randomBytes(10).toString("hex");
    approvals.set(run_id, { macro, input, env, created_at: Date.now() });

    return {
      status: "approval_required",
      run_id,
      tool: macro.name,
      input
    };
  }

  // Mock execution:
  if (macro.name === "get_time") {
    return { status: "succeeded", now: new Date().toISOString() };
  }

  if (macro.name === "add_numbers") {
    return { status: "succeeded", sum: input.a + input.b };
  }

  if (macro.name === "echo_env") {
    const out = {};
    for (const k of input.keys || []) out[k] = env && Object.prototype.hasOwnProperty.call(env, k) ? env[k] : null;
    return { status: "succeeded", env: out };
  }

  if (macro.name === "web_fetch_json") {
    // Should never run without approval, but keep safe:
    return { status: "error", message: "Requires approval" };
  }

  return { status: "error", message: `Unknown tool: ${macro.name}` };
}

async function approveAndExecute({ run_id, approve }) {
  const rec = approvals.get(run_id);
  if (!rec) return { status: "error", message: "run_id not found or already resolved" };

  approvals.delete(run_id);

  if (!approve) {
    return { status: "rejected", run_id, tool: rec.macro.name };
  }

  // Approved execution (mock a safe fetch)
  if (rec.macro.name === "web_fetch_json") {
    // For learning: don’t actually fetch by default (keeps it safe/reproducible).
    // You can later add real axios/fetch here.
    const maxChars = rec.input.maxChars || 600;
    const simulated = `Approved fetch for: ${rec.input.url}. (Simulated)`;
    return { status: "succeeded", run_id, tool: rec.macro.name, summary: simulated.slice(0, maxChars) };
  }

  // Otherwise fall back:
  return executeTool(rec);
}

module.exports = { executeTool, approveAndExecute };
