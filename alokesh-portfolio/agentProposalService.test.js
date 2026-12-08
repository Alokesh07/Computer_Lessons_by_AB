import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  commitAgentChanges,
  getAgentChanges,
  getStaleAgentChange
} from "./agentProposalService.js";

let root;

async function writeProjectFile(filePath, content) {
  const absolutePath = path.join(root, filePath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, content, "utf8");
}

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "portfolio-agent-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("agent proposal file operations", () => {
  it("validates editable paths and returns only changed files", async () => {
    await writeProjectFile("src/App.jsx", "before");
    const changes = await getAgentChanges(
      [{ path: "src/App.jsx", content: "after" }],
      ["src/App.jsx"],
      root
    );

    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      path: "src/App.jsx",
      original: "before",
      updated: "after",
      originalHash: createHash("sha256").update("before").digest("hex")
    });
    await expect(getAgentChanges(
      [{ path: "server.mjs", content: "unsafe" }],
      ["server.mjs"],
      root
    )).resolves.toBeNull();
  });

  it("ignores unchanged content and rejects duplicate file proposals", async () => {
    await writeProjectFile("src/App.jsx", "same");
    await expect(getAgentChanges(
      [{ path: "src/App.jsx", content: "same" }],
      ["src/App.jsx"],
      root
    )).resolves.toEqual([]);
    await expect(getAgentChanges(
      [
        { path: "src/App.jsx", content: "first" },
        { path: "src/App.jsx", content: "second" }
      ],
      ["src/App.jsx"],
      root
    )).resolves.toBeNull();
  });

  it("detects source changes made after proposal creation", async () => {
    await writeProjectFile("src/App.jsx", "current");
    const originalHash = createHash("sha256").update("original").digest("hex");
    await expect(getStaleAgentChange(
      [{ path: "src/App.jsx", originalHash }],
      root
    )).resolves.toBe("src/App.jsx");
    await expect(getStaleAgentChange(
      [{
        path: "src/App.jsx",
        originalHash: createHash("sha256").update("current").digest("hex")
      }],
      root
    )).resolves.toBeNull();
  });

  it("commits approved files and removes transaction artifacts", async () => {
    await writeProjectFile("src/App.jsx", "old app");
    await writeProjectFile("src/main.jsx", "old entry");

    await commitAgentChanges([
      { path: "src/App.jsx", updated: "new app" },
      { path: "src/main.jsx", updated: "new entry" }
    ], root);

    await expect(readFile(path.join(root, "src/App.jsx"), "utf8")).resolves.toBe("new app");
    await expect(readFile(path.join(root, "src/main.jsx"), "utf8")).resolves.toBe("new entry");
    await expect(readdir(path.join(root, "src"))).resolves.toEqual(["App.jsx", "main.jsx"]);
  });

  it("cleans staged files after a failed replacement", async () => {
    await mkdir(path.join(root, "src"), { recursive: true });
    await expect(commitAgentChanges(
      [{ path: "src/App.jsx", updated: "new app" }],
      root
    )).rejects.toThrow();
    await expect(readdir(path.join(root, "src"))).resolves.toEqual([]);
  });
});
