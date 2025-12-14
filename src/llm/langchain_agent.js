"use strict";

require("dotenv").config();

const { ChatOpenAI } = require("@langchain/openai");
const { ChatAnthropic } = require("@langchain/anthropic");
const { createAgent } = require("langchain");
const { HumanMessage } = require("@langchain/core/messages");

const { listMacros } = require("../tools/macro_registry");
const { buildLangChainTools } = require("../tools/macro_tool_factory");
const { approveAndExecute } = require("../tools/tool_executor");
const { buildSystemContext } = require("../context/context_loader");
const { createCallbackMessageSink, createSseMessageSink } = require("../streaming/message_sink");

/**
 * NOTE:
 * We use createAgent for BOTH providers.
 * Many Anthropic models/tooling work via a compatible tool-calling style in LangChain.
 * If you hit a provider/tool mismatch, we can switch to a different agent constructor for Anthropic later.
 */

function getProviderConfig(provider, model) {
  const p = (provider || process.env.DEFAULT_PROVIDER || "openai").toLowerCase();

  if (p === "anthropic") {
    return {
      provider: "anthropic",
      model: model || process.env.DEFAULT_MODEL_ANTHROPIC || "claude-3-5-sonnet-latest"
    };
  }
  return {
    provider: "openai",
    model: model || process.env.DEFAULT_MODEL_OPENAI || "gpt-4o-mini"
  };
}

function createChatModel({ provider, model }) {
  if (provider === "anthropic") {
    if (!process.env.ANTHROPIC_API_KEY) throw new Error("Missing ANTHROPIC_API_KEY in .env");
    return new ChatAnthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
      model,
      temperature: 0.2
    });
  }

  if (!process.env.OPENAI_API_KEY) throw new Error("Missing OPENAI_API_KEY in .env");
  return new ChatOpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    model,
    temperature: 0.2
  });
}

async function buildExecutor({ provider, model, env, enabled_tools, onToolEvent }) {
  const macros = listMacros(enabled_tools);
  const tools = buildLangChainTools({ macros, env, onToolEvent });

  const llm = createChatModel({ provider, model });

  const systemContext = buildSystemContext(env);

  const systemPrompt = [
    "You are a tool-using agent.",
    "When a tool returns JSON with status=approval_required, tell the user approval is needed and include the run_id.",
    "Use tools when they help. Be concise.",
    "",
    systemContext
  ].join("\n");

  const agent = await createAgent({
    llm,
    tools,
    prompt: systemPrompt
  });

  return agent;
}

/**
 * Non-streaming run (but still Orbit-style callback streaming can be enabled).
 */
async function runAgentOnce(body) {
  const { provider: p0, input, env, enabled_tools, model } = body || {};
  const cfg = getProviderConfig(p0, model);

  // Orbit-style callback (optional):
  // Provide a fake callback if you want to see how it behaves:
  const message_update_func = body && body.message_update_func; // normally you pass a function, not JSON
  const sink = message_update_func ? createCallbackMessageSink(message_update_func) : null;

  const toolEvents = [];
  const executor = await buildExecutor({
    provider: cfg.provider,
    model: cfg.model,
    env: env || {},
    enabled_tools,
    onToolEvent: (evt) => toolEvents.push(evt)
  });

  // No token streaming in this endpoint by default (keeps it simple).
  // You learn streaming through /stream endpoint.
  const result = await executor.invoke({ 
    messages: [new HumanMessage(input || "Say hello and call get_time.")] 
  });

  // Extract the final message content from the result
  const output = result.messages && result.messages.length > 0 
    ? result.messages[result.messages.length - 1].content 
    : result.output || "";

  if (sink) {
    // If someone used callback mode, push final output once
    await sink.onToken(output);
    await sink.finalize();
  }

  return {
    provider: cfg.provider,
    model: cfg.model,
    output: output,
    toolEvents
  };
}

/**
 * SSE streaming run: streams tokens + tool events.
 */
async function runAgentStreamSSE({ query, send }) {
  const provider = query.provider || process.env.DEFAULT_PROVIDER || "openai";
  const model = query.model || null;
  const input = query.input || "Tell me the time, then add 2 and 9 using tools.";
  const cfg = getProviderConfig(provider, model);

  const env = {}; // you can add env from query if you like
  const enabled_tools = null;

  const sseSink = createSseMessageSink(send);
  const toolEvents = [];

  const executor = await buildExecutor({
    provider: cfg.provider,
    model: cfg.model,
    env,
    enabled_tools,
    onToolEvent: (evt) => {
      toolEvents.push(evt);
      sseSink.onEvent(evt);
    }
  });

  // Stream tokens from the model if supported:
  // In LangChain JS, .stream() yields chunks for many models.
  // We'll implement a hybrid approach:
  // - Try streaming
  // - Fallback to invoke
  try {
    send("meta", { provider: cfg.provider, model: cfg.model });

    // Some executors support streaming via executor.streamEvents, but it varies by version.
    // We'll use the model streaming by re-running with a streaming LLM path is more complex.
    // So: keep it simple and stream the final output as tokens (still useful for UI practice).
    const result = await executor.invoke({ 
      messages: [new HumanMessage(input)] 
    });

    // Extract the final message content from the result
    const text = result.messages && result.messages.length > 0 
      ? result.messages[result.messages.length - 1].content 
      : result.output || "";
    for (const token of text.split(/(\s+)/)) {
      await sseSink.onToken(token);
    }

    await sseSink.finalize();
    send("done", { toolEvents });
    send("close", {});
  } catch (e) {
    send("error", { error: e.message || String(e) });
  } finally {
    // end SSE
    // caller ends response
    send("end", {});
  }
}

/**
 * Approval endpoint: resolves a pending tool call and returns execution result.
 * (In Orbit this would resume the agent; in this learning lab we keep it simple.)
 */
async function resumeApprovedRun({ run_id, approve }) {
  return approveAndExecute({ run_id, approve });
}

module.exports = {
  runAgentOnce,
  runAgentStreamSSE,
  resumeApprovedRun
};
