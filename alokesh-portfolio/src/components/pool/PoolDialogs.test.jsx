import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { PoolNotice } from "./PoolDialogs.jsx";

afterEach(cleanup);

beforeAll(() => {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
    HTMLDialogElement.prototype.close = function close() { this.open = false; };
  }
});

const callbacks = () => ({
  onDashboard: vi.fn(),
  onPrimary: vi.fn(),
  onPlayAgain: vi.fn(),
  onReplay: vi.fn(),
  onSecondary: vi.fn()
});

describe("pool result and foul notices", () => {
  it("shows a confetti result with only replay, play-again, and dashboard actions", () => {
    const handlers = callbacks();
    const frames = [{ number: 8, x: 400, y: 200, angle: 0 }];
    render(
      <PoolNotice
        notice={{ kind: "result", title: "YOU WIN", message: "Match complete.", fullReplayFrames: frames }}
        {...handlers}
      />
    );

    expect(screen.getByRole("dialog")).toHaveTextContent("YOU WIN");
    expect(screen.getByRole("button", { name: /PLAY AGAIN/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "DASHBOARD" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /WATCH FULL MATCH REPLAY/ })).toBeInTheDocument();
    expect(document.querySelectorAll(".pool-confetti i")).toHaveLength(72);
    expect(screen.getAllByRole("button")).toHaveLength(3);

    fireEvent.click(screen.getByRole("button", { name: /PLAY AGAIN/ }));
    fireEvent.click(screen.getByRole("button", { name: "DASHBOARD" }));
    expect(handlers.onPlayAgain).toHaveBeenCalledOnce();
    expect(handlers.onDashboard).toHaveBeenCalledOnce();
  });

  it("passes the complete match frame list to the full-replay action", () => {
    const handlers = callbacks();
    const frames = [{ number: 0, x: 200, y: 300, angle: 1 }];
    render(
      <PoolNotice
        notice={{ kind: "result", title: "MATCH OVER", message: "Finished.", fullReplayFrames: frames }}
        {...handlers}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /WATCH FULL MATCH REPLAY/ }));
    expect(handlers.onReplay).toHaveBeenCalledWith(frames);
  });

  it("shows the foul reason and optional shot replay without confetti", () => {
    const handlers = callbacks();
    render(
      <PoolNotice
        notice={{
          kind: "foul",
          title: "FOUL",
          message: "No object ball was contacted.",
          turn: 1,
          replayFrames: [{ number: 0, x: 200, y: 300, angle: 0 }]
        }}
        {...handlers}
      />
    );

    expect(screen.getByText("No object ball was contacted.")).toBeInTheDocument();
    expect(screen.getByText("Ball in hand is awarded to the AI opponent.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /WATCH REPLAY/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /SKIP REPLAY/ })).toBeInTheDocument();
    expect(document.querySelector(".pool-confetti")).toBeNull();
  });
});
