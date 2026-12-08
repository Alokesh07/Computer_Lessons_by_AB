import { describe, expect, it } from "vitest";
import {
  createShotTrainingRecord,
  getAdaptiveAiDifficulty,
  getRecommendedAiPower
} from "./poolLearning.js";

describe("pool opponent learning", () => {
  it("keeps the selected difficulty until enough recorded AI shots exist", () => {
    const difficulty = { id: "expert", accuracy: 0.02, powerVariation: 0.1, spin: 0.8 };
    expect(getAdaptiveAiDifficulty(difficulty, { novaShots: 2 })).toBe(difficulty);
  });

  it("adapts aim consistency using completed match outcomes", () => {
    const difficulty = { id: "intermediate", accuracy: 0.1, powerVariation: 0.2, spin: 0.3 };
    const adapted = getAdaptiveAiDifficulty(difficulty, {
      novaShots: 24,
      novaSuccessRate: 0.8,
      playerSuccessRate: 0.6
    });
    expect(adapted.accuracy).toBeLessThan(difficulty.accuracy);
    expect(adapted.powerVariation).toBeLessThan(difficulty.powerVariation);
    expect(adapted.spin).toBe(difficulty.spin);
  });

  it("blends successful recorded power with the geometric baseline", () => {
    const plan = { distance: 300, pocketDistance: 200 };
    const baseline = 0.34 + 300 / 1900 + 200 / 3500;
    expect(getRecommendedAiPower(plan, { aiPowerByRange: {} })).toBeCloseTo(baseline);
    expect(getRecommendedAiPower(plan, {
      aiPowerByRange: {
        medium: { successes: 8, meanSuccessfulPower: 0.7 }
      }
    })).toBeCloseTo(baseline * 0.35 + 0.7 * 0.65);
  });

  it("records shot decisions and results without retaining rendered replay frames", () => {
    const record = createShotTrainingRecord({
      angle: 0.2,
      power: 0.7,
      spin: { x: 0.1, y: -0.3 },
      distance: 240,
      pocketDistance: 100,
      firstHit: 5,
      pocketed: [5, 6],
      frames: [[
        { number: 0, x: 100.25, y: 120.5, angle: 0.1 },
        { number: 5, x: 200.5, y: 220.25, angle: -0.2 }
      ]]
    }, 1, "");
    expect(record).toEqual({
      actor: "nova",
      angle: 0.2,
      power: 0.7,
      spinX: 0.1,
      spinY: -0.3,
      distance: 240,
      pocketDistance: 100,
      firstHit: 5,
      pocketed: [5, 6],
      foul: "",
      trajectory: [[[0, 201, 241, 10], [5, 401, 441, -20]]]
    });
    expect(record).not.toHaveProperty("frames");
  });
});
