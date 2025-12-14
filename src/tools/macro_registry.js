"use strict";

const { z } = require("zod");

/**
 * This is a MOCK registry.
 * In Orbit, these would come from the `macro` + `api_input` tables.
 *
 * Notice we include:
 * - name/description (macro_name/macro_usage)
 * - schema (like api_input -> JSON schema/Zod)
 * - requiresApproval (macro_requires_human_approval)
 */
const MACROS = [
  {
    name: "get_time",
    description: "Return current time in ISO format.",
    requiresApproval: false,
    schema: z.object({}).strict()
  },
  {
    name: "add_numbers",
    description: "Add two numbers a + b and return the sum.",
    requiresApproval: false,
    schema: z.object({
      a: z.number().describe("First number"),
      b: z.number().describe("Second number")
    }).strict()
  },
  {
    name: "web_fetch_json",
    description: "Fetch JSON from a URL and return a compact summary.",
    requiresApproval: true, // demonstrate approval flow
    schema: z.object({
      url: z.string().url().describe("URL that returns JSON"),
      maxChars: z.number().optional().describe("Max chars of returned summary (default 600)")
    }).strict()
  },
  {
    name: "echo_env",
    description: "Echo back selected env keys (for learning context/env injection).",
    requiresApproval: false,
    schema: z.object({
      keys: z.array(z.string()).describe("Env keys to include")
    }).strict()
  }
];

function listMacros(enabledTools) {
  if (!enabledTools || !Array.isArray(enabledTools) || enabledTools.length === 0) return MACROS;
  const allow = new Set(enabledTools);
  return MACROS.filter(m => allow.has(m.name));
}

module.exports = { listMacros };
