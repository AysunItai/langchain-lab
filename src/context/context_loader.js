"use strict";

/**
 * In Orbit you pre-execute context macros and inject tool results.
 * Here we just generate a system context string from env.
 */
function buildSystemContext(env) {
  const keys = Object.keys(env || {});
  const preview = keys.slice(0, 10).map(k => `${k}=${JSON.stringify(env[k])}`).join(", ");
  return [
    "System context:",
    `- env keys: ${keys.length}`,
    `- preview: ${preview || "(none)"}`
  ].join("\n");
}

module.exports = { buildSystemContext };
