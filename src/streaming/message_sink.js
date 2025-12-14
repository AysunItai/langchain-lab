"use strict";

const STREAM_UPDATE_INTERVAL_MS = 800;
const MIN_INITIAL_CHARS = 20;

function createCallbackMessageSink(message_update_func) {
  let lastTs = 0;
  let lastLen = 0;
  let message_id = null;
  let buffer = "";

  async function onToken(token) {
    buffer += token;
    const now = Date.now();

    if (buffer.length < MIN_INITIAL_CHARS) return;
    if (now - lastTs < STREAM_UPDATE_INTERVAL_MS) return;
    if (buffer.length <= lastLen) return;

    lastTs = now;
    lastLen = buffer.length;

    if (message_update_func) {
      const maybeNewId = await message_update_func(buffer, message_id);
      if (maybeNewId && !message_id) message_id = maybeNewId;
    }
  }

  async function finalize() {
    if (message_update_func) {
      const maybeNewId = await message_update_func(buffer, message_id);
      if (maybeNewId && !message_id) message_id = maybeNewId;
    }
    return { message_id, finalText: buffer };
  }

  return { onToken, finalize };
}

function createSseMessageSink(send) {
  let buffer = "";
  return {
    onToken: async (token) => {
      buffer += token;
      send("token", { token });
    },
    onEvent: async (evt) => send("event", evt),
    finalize: async () => {
      send("final", { text: buffer });
      return { finalText: buffer };
    }
  };
}

module.exports = { createCallbackMessageSink, createSseMessageSink };
