import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  answerFromPortfolioKnowledge,
  mapGitHubRepositories,
  resetGitHubKnowledgeCache
} from "./novaKnowledge.js";

beforeEach(() => {
  resetGitHubKnowledgeCache();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true,
    json: async () => [
      {
        name: "sample-app",
        full_name: "Alokesh07/sample-app",
        description: "A React application for news.",
        language: "JavaScript",
        topics: ["react", "news"],
        html_url: "https://github.com/Alokesh07/sample-app",
        stargazers_count: 2,
        fork: false
      },
      { name: "forked-app", fork: true }
    ]
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetGitHubKnowledgeCache();
});

describe("NOVA local knowledge retrieval", () => {
  it("retrieves portfolio skill facts without an AI provider", async () => {
    const result = await answerFromPortfolioKnowledge("Which technology skills and frameworks are listed?");
    expect(result.reply).toContain("React.js");
    expect(result.sources.some((source) => source.source === "Portfolio profile")).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("retrieves public GitHub repository metadata and source links", async () => {
    const result = await answerFromPortfolioKnowledge("Tell me about GitHub repositories and projects");
    expect(result.reply).toContain("sample-app");
    expect(result.sources).toContainEqual(expect.objectContaining({
      source: "GitHub",
      url: "https://github.com/Alokesh07/sample-app"
    }));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("excludes forked repositories from its authored-work corpus", () => {
    expect(mapGitHubRepositories([
      { name: "owned", fork: false },
      { name: "fork", fork: true }
    ]).map((document) => document.title)).toEqual(["GitHub repository: owned"]);
  });

  it("continues answering local facts and reports GitHub refresh failures", async () => {
    fetch.mockRejectedValueOnce(new Error("network unavailable"));
    const result = await answerFromPortfolioKnowledge("What is Alokesh's current role?");
    expect(result.reply).toContain("Programmer Analyst");
    expect(result.warning).toContain("GitHub data is temporarily unavailable");
  });

  it("returns an explicit response when no indexed fact matches", async () => {
    const result = await answerFromPortfolioKnowledge("What is the weather on Mars today?");
    expect(result.reply).toContain("couldn't find a reliable answer");
    expect(result.sources).toEqual([]);
  });
});
