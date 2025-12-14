"use strict";

const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");

const agentRouter = require("./routes/agent");

const app = express();
app.use(cors());
app.use(bodyParser.json({ limit: "2mb" }));

app.get("/health", (req, res) => res.json({ ok: true }));

app.use("/api/agent", agentRouter);

module.exports = app;
