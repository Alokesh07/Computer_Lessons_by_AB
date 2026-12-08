import { describe, expect, it } from "vitest";
import {
  BALL_RADIUS,
  DIFFICULTIES,
  MAX_MATCH_REPLAY_FRAMES,
  createBall,
  getCuePlacement,
  groupForBall,
  groupLabel,
  nearestBallDistance,
  planAiShot,
  rayBoardDistance,
  rayCircleDistance,
  recordShotReplay,
  remainingFor,
  snapshotBalls
} from "./poolGame.js";

describe("pool game model", () => {
  it("classifies object balls and displays an open table before groups are assigned", () => {
    expect(groupForBall(1)).toBe("solids");
    expect(groupForBall(7)).toBe("solids");
    expect(groupForBall(9)).toBe("stripes");
    expect(groupForBall(15)).toBe("stripes");
    expect(groupLabel(null)).toBe("OPEN TABLE");
    expect(groupLabel("solids")).toBe("SOLIDS");
    expect(groupLabel("stripes")).toBe("STRIPES");
  });

  it("counts only balls remaining in the selected group", () => {
    const match = {
      balls: [0, 1, 5, 8, 9].map((number, index) => createBall(number, 120 + index * 30, 200))
    };
    expect(remainingFor(match, "solids")).toBe(2);
    expect(remainingFor(match, "stripes")).toBe(1);
    expect(remainingFor(match, null)).toBe(7);
  });

  it("keeps cue-ball placement inside the felt and rejects pockets or occupied spots", () => {
    const match = { balls: [createBall(0, 260, 260), createBall(1, 400, 260)] };
    expect(getCuePlacement(match, { x: 0, y: 260 })).toEqual({ x: 83, y: 260 });
    expect(getCuePlacement(match, { x: 71, y: 71 })).toBeNull();
    expect(getCuePlacement(match, { x: 400, y: 260 })).toBeNull();
  });

  it("plans a beginner shot toward the nearest legal object ball", () => {
    const cue = createBall(0, 200, 200);
    const near = createBall(1, 260, 200);
    const far = createBall(2, 400, 200);
    const plan = planAiShot({ balls: [cue, far, near], groups: [null, null] }, DIFFICULTIES[0]);
    expect(plan.angle).toBeCloseTo(0);
    expect(plan.distance).toBe(60);
    expect(plan.pocketDistance).toBe(300);
  });

  it("returns no AI plan when the cue ball or targets are absent", () => {
    expect(planAiShot({ balls: [], groups: [null, null] }, DIFFICULTIES[0])).toBeNull();
    expect(planAiShot({ balls: [createBall(0, 200, 200), createBall(8, 400, 200)], groups: [null, null] }, DIFFICULTIES[0])).toBeNull();
  });

  it("uses a pocket-aware plan and targets the eight after clearing its group", () => {
    const match = {
      balls: [createBall(0, 240, 260), createBall(1, 400, 240), createBall(8, 700, 260)],
      groups: [null, "solids"]
    };
    const plan = planAiShot(match, DIFFICULTIES[3]);
    expect(plan).toMatchObject({ score: expect.any(Number), pocketDistance: expect.any(Number) });

    match.balls = [match.balls[0], match.balls[2]];
    expect(planAiShot(match, DIFFICULTIES[3])).toMatchObject({ score: expect.any(Number) });
  });

  it("finds forward ray intersections and ignores misses or objects behind the ray", () => {
    expect(rayCircleDistance({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 10, y: 0 }, 2)).toBe(8);
    expect(rayCircleDistance({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: -10, y: 0 }, 2)).toBeNull();
    expect(rayCircleDistance({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 10, y: 5 }, 2)).toBeNull();
  });

  it("returns the nearest board and ball intersections while honoring exclusions", () => {
    expect(rayBoardDistance({ x: 500, y: 260 }, { x: 1, y: 0 })).toBe(417);
    const balls = [createBall(1, 300, 260), createBall(2, 350, 260)];
    expect(nearestBallDistance({ x: 250, y: 260 }, { x: 1, y: 0 }, balls, [], 500)).toBe(24);
    expect(nearestBallDistance({ x: 250, y: 260 }, { x: 1, y: 0 }, balls, [1], 500)).toBe(74);
    expect(BALL_RADIUS).toBe(13);
  });

  it("snapshots ball positions and records bounded replay frames", () => {
    const balls = [createBall(0, 250, 260), createBall(8, 700, 260)];
    expect(snapshotBalls(balls)).toEqual([
      { number: 0, x: 250, y: 260, angle: 0 },
      { number: 8, x: 700, y: 260, angle: 0 }
    ]);

    const match = { balls, fullReplayFrames: [] };
    const shot = { frames: [] };
    recordShotReplay(match, shot);
    expect(shot.frames).toHaveLength(1);
    expect(match.fullReplayFrames).toEqual(shot.frames);

    match.fullReplayFrames = Array.from({ length: MAX_MATCH_REPLAY_FRAMES }, (_, index) => index);
    recordShotReplay(match, { frames: [snapshotBalls(balls)[0]] });
    expect(match.fullReplayFrames).toHaveLength(MAX_MATCH_REPLAY_FRAMES);
    expect(match.fullReplayFrames[0]).toBe(2);
  });
});
