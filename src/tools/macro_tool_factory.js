"use strict";

const { DynamicStructuredTool } = require("@langchain/core/tools");
const { executeTool } = require("./tool_executor");

/**
 * Create LangChain tools from macro definitions.
 * We keep tool execution centralized in tool_executor.js
 */
function buildLangChainTools({ macros, env, onToolEvent }) {
  return macros.map(macro => {
    return new DynamicStructuredTool({
      name: macro.name,
      description: macro.description + (macro.requiresApproval ? " (Requires approval.)" : ""),
      schema: macro.schema,
      func: async (input) => {
        onToolEvent && onToolEvent({ type: "tool_call", tool: macro.name, input });

        const result = await executeTool({ macro, input, env });

        onToolEvent && onToolEvent({ type: "tool_result", tool: macro.name, result });

        // Return string to the LLM (common practice) – keep it stable.
        return JSON.stringify(result);
      }
    });
  });
}

module.exports = { buildLangChainTools };
