import express from "express";
import {
  commitAgentChanges,
  createAgentSystemMessage,
  getAgentChanges,
  getAgentSourceContext,
  getStaleAgentChange,
  requestAgentProposal
} from "./agentProposalService.js";
import { getIndianFestivals } from "./calendarService.js";
import { answerFromPortfolioKnowledge } from "./src/data/novaKnowledge.js";
import { createPoolMatchMemory, PoolMatchValidationError } from "./poolMatchMemory.js";
import { randomUUID } from "node:crypto";
import { createServer as createHttpServer } from "node:http";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnvironment } from "dotenv";
import { createServer as createViteServer } from "vite";

const root = path.dirname(fileURLToPath(import.meta.url));
const environmentResult = loadEnvironment({ path: path.join(root, ".env") });
if (environmentResult.error && environmentResult.error.code !== "ENOENT") {
  throw environmentResult.error;
}

const app = express();
const httpServer = createHttpServer(app);
const port = Number(process.env.PORT) || 4173;
const proposalLifetimeMs = 10 * 60 * 1000;
const pendingAgentProposals = new Map();
const agentRateLimits = new Map();
const poolMatchMemory = createPoolMatchMemory(root);
const loopbackAddresses = new Set(
  Object.values(networkInterfaces())
    .flat()
    .filter((entry) => entry.internal)
    .map((entry) => entry.address.toLowerCase())
);

function getAgentConfiguration() {
  const baseUrl = process.env.NOVA_API_BASE_URL || "https://api.openai.com/v1";
  let endpointHost = "";
  try {
    endpointHost = new URL(baseUrl).host;
  } catch {
    return { configured: false, error: "NOVA_API_BASE_URL must be a valid HTTP(S) URL." };
  }
  const isLoopback = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(endpointHost);
  if (!baseUrl.startsWith("https://") && !(baseUrl.startsWith("http://") && isLoopback)) {
    return { configured: false, error: "Use HTTPS for hosted AI providers; HTTP is allowed only for a local model." };
  }
  const configured = Boolean(process.env.NOVA_API_KEY?.trim() && process.env.NOVA_MODEL?.trim());
  return {
    configured,
    model: process.env.NOVA_MODEL?.trim() || "",
    endpointHost,
    error: configured ? "" : "Set NOVA_API_KEY and NOVA_MODEL in the server environment."
  };
}

function requireLocalAgentRequest(request, response, next) {
  const address = request.socket.remoteAddress || "";
  const normalizedAddress = address.toLowerCase();
  const mappedAddress = normalizedAddress.startsWith("::ffff:") ? normalizedAddress.slice(7) : normalizedAddress;
  const isLoopback = loopbackAddresses.has(normalizedAddress) || loopbackAddresses.has(mappedAddress);
  const host = request.get("host") || "";
  const allowedHost = host === `127.0.0.1:${port}` || host === `localhost:${port}` || host === `::1:${port}` || host === `[::1]:${port}`;
  const origin = request.get("origin");
  let sameOrigin = false;
  try {
    sameOrigin = Boolean(origin && new URL(origin).host === host);
  } catch {
    sameOrigin = false;
  }
  if (!isLoopback || !allowedHost || !sameOrigin) {
    response.status(403).json({ error: "The NOVA assistant is available only from this local portfolio." });
    return;
  }
  next();
}

function checkAgentRateLimit(request, response, next) {
  const now = Date.now();
  const key = request.socket.remoteAddress || "local";
  const previous = agentRateLimits.get(key);
  if (previous && now - previous.startedAt < 60_000 && previous.count >= 12) {
    response.status(429).json({ error: "NOVA request limit reached. Wait a minute before trying again." });
    return;
  }
  if (!previous || now - previous.startedAt >= 60_000) {
    agentRateLimits.set(key, { startedAt: now, count: 1 });
  } else {
    previous.count += 1;
  }
  next();
}

function hasValidAgentHistory(history) {
  return !history.some((message) =>
    !message || !["user", "assistant"].includes(message.role) ||
    typeof message.content !== "string" || message.content.length > 2000
  );
}

function expireAgentProposals() {
  const now = Date.now();
  for (const [id, proposal] of pendingAgentProposals) {
    if (proposal.expiresAt <= now) pendingAgentProposals.delete(id);
  }
}

app.get("/api/indian-festivals", async (_request, response) => {
  try {
    const events = await getIndianFestivals();
    response.set("Cache-Control", "public, max-age=3600");
    response.json({
      source: "Google Calendar — Holidays in India",
      timeZone: "Asia/Kolkata",
      fetchedAt: new Date().toISOString(),
      events
    });
  } catch (error) {
    console.error("Indian festival calendar request failed:", error);
    response.status(502).json({
      error: "Could not load the Indian festival calendar.",
      detail: error instanceof Error ? error.message : "Unknown calendar error."
    });
  }
});

app.get("/api/agent/status", (_request, response) => {
  const config = getAgentConfiguration();
  response.set("Cache-Control", "no-store");
  response.json({
    enabled: true,
    configured: process.env.NODE_ENV !== "production" && config.configured,
    model: config.model,
    endpointHost: config.endpointHost,
    error: config.error
  });
});

app.post(
  "/api/agent/ask",
  express.json({ limit: "8kb" }),
  requireLocalAgentRequest,
  checkAgentRateLimit,
  async (request, response) => {
    const prompt = typeof request.body?.prompt === "string" ? request.body.prompt.trim() : "";
    if (!prompt || prompt.length > 1000) {
      response.status(400).json({ error: "Ask a question between 1 and 1,000 characters." });
      return;
    }

    try {
      const answer = await answerFromPortfolioKnowledge(prompt);
      response.set("Cache-Control", "no-store");
      response.json(answer);
    } catch (error) {
      console.error("NOVA local knowledge query failed:", error);
      const message = error instanceof Error ? error.message : "Unknown retrieval error.";
      response.status(500).json({ error: `NOVA could not search local knowledge: ${message}` });
    }
  }
);

app.get("/api/pool/training", async (_request, response) => {
  try {
    response.set("Cache-Control", "no-store");
    response.json(await poolMatchMemory.getTrainingProfile());
  } catch (error) {
    console.error("Pool training profile could not be loaded:", error);
    response.status(500).json({ error: "Could not load local pool training data." });
  }
});

app.post(
  "/api/pool/matches",
  express.json({ limit: "256kb" }),
  requireLocalAgentRequest,
  checkAgentRateLimit,
  async (request, response) => {
    try {
      const training = await poolMatchMemory.recordMatch(request.body);
      response.status(201).json({ saved: true, training });
    } catch (error) {
      const invalidRecord = error instanceof PoolMatchValidationError;
      if (!invalidRecord) console.error("Pool match recording could not be saved:", error);
      response.status(invalidRecord ? 400 : 500).json({
        error: invalidRecord
          ? error.message
          : "Could not save this match to local training history."
      });
    }
  }
);

app.post(
  "/api/agent/propose",
  express.json({ limit: "32kb" }),
  requireLocalAgentRequest,
  checkAgentRateLimit,
  async (request, response) => {
    if (process.env.NODE_ENV === "production") {
      response.status(404).json({ error: "NOVA source editing is available only in the local development server." });
      return;
    }

    const config = getAgentConfiguration();
    if (!config.configured) {
      response.status(503).json({ error: config.error });
      return;
    }

    const prompt = typeof request.body?.prompt === "string" ? request.body.prompt.trim() : "";
    if (!prompt || prompt.length > 4000) {
      response.status(400).json({ error: "Enter a request between 1 and 4,000 characters." });
      return;
    }

    const suppliedHistory = Array.isArray(request.body.history) ? request.body.history.slice(-8) : [];
    if (!hasValidAgentHistory(suppliedHistory)) {
      response.status(400).json({ error: "Conversation history has an invalid format." });
      return;
    }

    try {
      const { contextPaths, sourceContext } = await getAgentSourceContext(prompt, root);
      if (sourceContext.length > 350_000) {
        response.status(413).json({ error: "The selected source context is too large. Narrow the request and try again." });
        return;
      }

      const systemMessage = createAgentSystemMessage(contextPaths, sourceContext);
      const providerResult = await requestAgentProposal(config, prompt, suppliedHistory, systemMessage);
      if (providerResult.error) {
        response.status(502).json({ error: providerResult.error });
        return;
      }

      const proposal = providerResult.proposal;
      const changes = await getAgentChanges(proposal.changes, contextPaths, root);
      if (changes === null) {
        response.status(422).json({ error: "NOVA proposed an unsupported or oversized file change. Nothing was applied." });
        return;
      }

      if (changes.length === 0) {
        response.json({ reply: proposal.reply, proposalId: null, changes: [], usage: providerResult.usage });
        return;
      }

      expireAgentProposals();
      while (pendingAgentProposals.size >= 12) {
        pendingAgentProposals.delete(pendingAgentProposals.keys().next().value);
      }
      const proposalId = randomUUID();
      pendingAgentProposals.set(proposalId, {
        changes,
        expiresAt: Date.now() + proposalLifetimeMs
      });
      response.json({
        reply: proposal.reply,
        proposalId,
        usage: providerResult.usage,
        changes: changes.map(({ path: filePath, original, updated }) => ({
          path: filePath,
          original,
          updated
        }))
      });
    } catch (error) {
      console.error("NOVA proposal failed:", error);
      const message = error instanceof Error ? error.message : "Unknown NOVA error.";
      response.status(502).json({ error: `Could not create a change proposal: ${message}` });
    }
  }
);

app.post(
  "/api/agent/apply",
  express.json({ limit: "2kb" }),
  requireLocalAgentRequest,
  async (request, response) => {
    if (process.env.NODE_ENV === "production") {
      response.status(404).json({ error: "NOVA source editing is available only in the local development server." });
      return;
    }

    expireAgentProposals();
    const proposalId = typeof request.body?.proposalId === "string" ? request.body.proposalId : "";
    const proposal = pendingAgentProposals.get(proposalId);
    if (!proposal) {
      response.status(404).json({ error: "This proposal expired or is no longer available. Ask NOVA to generate it again." });
      return;
    }

    try {
      const stalePath = await getStaleAgentChange(proposal.changes, root);
      if (stalePath) {
        pendingAgentProposals.delete(proposalId);
        response.status(409).json({
          error: `${stalePath} changed after the proposal was created. Ask NOVA for a fresh proposal.`
        });
        return;
      }
      await commitAgentChanges(proposal.changes, root);
      pendingAgentProposals.delete(proposalId);
      response.json({
        applied: proposal.changes.map((change) => change.path),
        message: "Approved changes were applied. Vite will refresh the updated files."
      });
    } catch (error) {
      console.error("NOVA could not apply the approved proposal:", error);
      const message = error instanceof Error ? error.message : "Unknown file operation error.";
      response.status(500).json({ error: `Could not apply the approved proposal: ${message}` });
    }
  }
);

app.post(
  "/api/agent/discard",
  express.json({ limit: "2kb" }),
  requireLocalAgentRequest,
  (request, response) => {
    if (process.env.NODE_ENV === "production") {
      response.status(404).json({ error: "NOVA source editing is available only in the local development server." });
      return;
    }

    const proposalId = typeof request.body?.proposalId === "string" ? request.body.proposalId : "";
    if (!proposalId || !pendingAgentProposals.has(proposalId)) {
      response.status(404).json({ error: "This proposal expired or is no longer available." });
      return;
    }

    pendingAgentProposals.delete(proposalId);
    response.json({ message: "Proposal discarded. No files were changed." });
  }
);

if (process.env.NODE_ENV !== "production") {
  const vite = await createViteServer({
    configFile: path.join(root, "vite.config.js"),
    server: { middlewareMode: true, hmr: { server: httpServer } },
    appType: "spa"
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(root, "dist")));
  app.use((_request, response) => {
    response.sendFile(path.join(root, "dist", "index.html"));
  });
}

httpServer.listen(port, "127.0.0.1", () => {
  console.log(`Alokesh's portfolio is running at http://127.0.0.1:${port}`);
});
