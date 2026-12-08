import { describe, expect, it } from "vitest";
import {
  assignGroupsAfterPocket,
  getAiComment,
  getEightBallResult,
  getFoulReason,
  getTurnMessage,
  updateTurnAfterShot
} from "./poolRules.js";

describe("8-ball rules", () => {
  it("reports the specific reason for each foul", () => {
    expect(getFoulReason({ scratch: true, firstHit: null, pocketed: [], railContact: false }, null))
      .toBe("Scratch — ball in hand.");
    expect(getFoulReason({ scratch: false, firstHit: null, pocketed: [], railContact: false }, null))
      .toBe("No ball contacted — ball in hand.");
    expect(getFoulReason({ scratch: false, firstHit: 9, startingGroupCount: 2, pocketed: [], railContact: true }, "solids"))
      .toBe("Wrong group hit first — ball in hand.");
    expect(getFoulReason({ scratch: false, firstHit: 1, startingGroupCount: 0, pocketed: [], railContact: true }, "solids"))
      .toBe("Wrong group hit first — ball in hand.");
    expect(getFoulReason({ scratch: false, firstHit: 1, startingGroupCount: 2, pocketed: [], railContact: false }, "solids"))
      .toBe("No ball reached a rail — ball in hand.");
  });

  it("assigns opposite groups after the first legal pocket on an open table", () => {
    const match = { groups: [null, null] };
    assignGroupsAfterPocket(match, { pocketed: [9, 2] }, 0, null);
    expect(match.groups).toEqual(["stripes", "solids"]);
    assignGroupsAfterPocket(match, { pocketed: [1] }, 1, "solids");
    expect(match.groups).toEqual(["stripes", "solids"]);
  });

  it("keeps the shooter and awards ball in hand after a foul", () => {
    const match = { turn: 0, ballInHand: false, groups: ["solids", "stripes"], shot: { pocketed: [1] } };
    updateTurnAfterShot(match, 0, true);
    expect(match).toMatchObject({ turn: 1, ballInHand: true });

    match.turn = 0;
    match.shot = { pocketed: [1] };
    updateTurnAfterShot(match, 0, false);
    expect(match).toMatchObject({ turn: 0, ballInHand: false });
  });

  it("determines legal finishes and winner-oriented result text", () => {
    const legalShot = { startingGroupCount: 0 };
    expect(getEightBallResult(0, "solids", legalShot, false)).toMatchObject({
      won: true,
      winner: 0,
      title: "VICTORY"
    });
    expect(getEightBallResult(1, "stripes", legalShot, false)).toMatchObject({
      won: true,
      winner: 1,
      title: "AI VICTORY"
    });
    expect(getEightBallResult(0, "solids", { startingGroupCount: 1 }, false)).toMatchObject({
      won: false,
      winner: 1,
      title: "MATCH OVER"
    });
  });

  it("provides turn and AI commentary for foul, retained, and passed turns", () => {
    expect(getAiComment(0, 0, true)).toContain("ball in hand");
    expect(getAiComment(0, 0, false)).toContain("pressure");
    expect(getAiComment(1, 0, true)).toContain("ball in hand");
    expect(getAiComment(1, 1, false)).toContain("keep the table");
    expect(getTurnMessage({ turn: 0 }, 0, false, "")).toBe("Pocketed! Take another shot.");
    expect(getTurnMessage({ turn: 1 }, 0, false, "")).toBe("Your opponent is up.");
    expect(getTurnMessage({ turn: 1 }, 1, true, "No contact")).toBe("No contact");
  });
});
