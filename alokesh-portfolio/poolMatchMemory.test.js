import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPoolMatchMemory, PoolMatchValidationError } from "./poolMatchMemory.js";

let root;
let memory;

function sampleMatch(matchId = "match-1") {
  return {
    matchId,
    difficulty: "intermediate",
    winner: "player",
    shots: [
      {
        actor: "player",
        angle: 0.4,
        power: 0.5,
        spinX: 0.1,
        spinY: -0.2,
        distance: 300,
        pocketDistance: 200,
        firstHit: 4,
        pocketed: [4],
        foul: "",
        trajectory: [[[0, 100, 120, 10], [4, 200, 220, 0]]]
      },
      {
        actor: "nova",
        angle: -0.2,
        power: 0.65,
        spinX: 0,
        spinY: 0.1,
        distance: 700,
        pocketDistance: 350,
        firstHit: 10,
        pocketed: [10],
        foul: ""
      }
    ]
  };
}

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "pool-memory-"));
  memory = createPoolMatchMemory(root);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("private pool match learning", () => {
  it("persists only sanitized shot outcomes and returns aggregate training data", async () => {
    const training = await memory.recordMatch(sampleMatch());
    expect(training).toMatchObject({
      matchCount: 1,
      playerShots: 1,
      playerSuccessRate: 1,
      novaShots: 1,
      novaSuccessRate: 1,
      aiPowerByRange: {
        long: { attempts: 1, successes: 1, meanSuccessfulPower: 0.65 }
      }
    });

    const saved = JSON.parse(await readFile(
      path.join(root, ".local-data", "pool-match-history.json"),
      "utf8"
    ));
    expect(saved[0]).toMatchObject({ matchId: "match-1", winner: "player" });
    expect(saved[0].shots[0]).not.toHaveProperty("frames");
    expect(saved[0].shots[0]).not.toHaveProperty("cueStart");
    expect(saved[0].shots[0].trajectory).toEqual([[[0, 100, 120, 10], [4, 200, 220, 0]]]);
  });

  it("does not count the same completed match twice", async () => {
    await memory.recordMatch(sampleMatch());
    const result = await memory.recordMatch(sampleMatch());
    expect(result.matchCount).toBe(1);
    expect(result.novaShots).toBe(1);
  });

  it("rejects malformed completed matches and invalid shots", async () => {
    await expect(memory.recordMatch({ ...sampleMatch(), winner: "unknown" }))
      .rejects.toBeInstanceOf(PoolMatchValidationError);
    const invalidShot = sampleMatch();
    invalidShot.shots[0].angle = Number.NaN;
    await expect(memory.recordMatch(invalidShot))
      .rejects.toBeInstanceOf(PoolMatchValidationError);
    await expect(memory.getTrainingProfile()).resolves.toMatchObject({ matchCount: 0 });
  });

  it("serializes concurrent match writes and can reload the local history", async () => {
    await Promise.all([
      memory.recordMatch(sampleMatch("first")),
      memory.recordMatch(sampleMatch("second"))
    ]);

    const reloaded = createPoolMatchMemory(root);
    await expect(reloaded.getTrainingProfile()).resolves.toMatchObject({
      matchCount: 2,
      playerShots: 2,
      novaShots: 2
    });
  });
});
