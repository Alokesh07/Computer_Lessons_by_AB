import { Hand, Info, RotateCcw, X } from "lucide-react";
import { BALL_COLORS, HEIGHT, WIDTH, groupLabel, remainingFor } from "./poolGame.js";

function spinState(ui, spinX, spinY) {
  if (ui.turn === 1) return "NOVA'S AIM";
  if (spinX || spinY) return "ENGLISH ON";
  return "CENTER";
}

function groupBadgeClass(group) {
  return group ? `pool-group-badge--${group}` : "";
}

function ballDescription(number) {
  if (number === 8) return "eight ball";
  return number > 8 ? "stripe" : "solid";
}

export function PoolShotControls({
  activeSpin,
  ballCount,
  difficulty,
  handleSpinKeyDown,
  handleSpinPointerDown,
  handleSpinPointerMove,
  handleSpinPointerUp,
  restart,
  spinLocked,
  spinX,
  spinY,
  ui
}) {
  const spinLabel = ui.turn === 1
    ? "NOVA's selected cue-ball contact point"
    : "Cue-ball contact point. Drag to apply side, top, or back spin. Use arrow keys to adjust.";
  return (
    <div className="pool-title-actions">
      <aside aria-label="Shot controls" className="pool-controls">
        <div className="control-panel-title"><span>SHOT CONTROLS</span><span>01 — 03</span></div>
        <div className="spin-control">
          <div className="control-label">
            <span>CUE CONTACT</span>
            <span className="pool-spin-tools">
              <span className="spin-state">{spinState(ui, spinX, spinY)}</span>
              <button aria-describedby="pool-spin-tooltip" aria-label="Spin control information" className="pool-info" type="button">
                <Info size={12} />
                <span className="pool-info-tooltip" id="pool-spin-tooltip" role="tooltip">Drag the point around the cue ball: left/right applies side spin, while up/down sets follow or backspin. Spin nudges the cue and changes the cue-ball path after contact. NOVA selects its own point each turn.</span>
              </button>
            </span>
          </div>
          <button
            aria-label={spinLabel}
            className={`spin-pad ${spinLocked ? "spin-pad--disabled" : ""}`}
            disabled={spinLocked}
            onKeyDown={handleSpinKeyDown}
            onPointerCancel={handleSpinPointerUp}
            onPointerDown={handleSpinPointerDown}
            onPointerMove={handleSpinPointerMove}
            onPointerUp={handleSpinPointerUp}
            type="button"
          >
            <span className="spin-pad-cross spin-pad-cross--horizontal" /><span className="spin-pad-cross spin-pad-cross--vertical" />
            <span className="spin-pad-dot" style={{ left: `${50 + activeSpin.x * 35}%`, top: `${50 - activeSpin.y * 35}%` }} />
          </button>
          <span className="spin-slider-label">{ui.turn === 1 ? "AI SELECTS ITS OWN SPIN" : "DRAG THE POINT ON THE BALL"}</span>
        </div>
        <div className="pool-difficulty-meta"><span>AI DIFFICULTY</span><strong>{difficulty.name.toUpperCase()}</strong></div>
        <div className="pool-match-meta"><span>OBJECT BALLS</span><strong>{Math.max(0, ballCount - 1)} / 15</strong></div>
      </aside>
      <button aria-label="Restart match" className="pool-icon-button" onClick={restart} type="button"><RotateCcw size={17} /></button>
    </div>
  );
}

export function PoolScoreboard({ difficulty, matchRef, ui }) {
  const playerGroupClass = groupBadgeClass(ui.groups[0]);
  const opponentGroupClass = groupBadgeClass(ui.groups[1]);
  const balls = matchRef.current?.balls ?? [];
  return (
    <div className="pool-scoreboard">
      <div className={`pool-player ${ui.turn === 0 && !ui.winner ? "pool-player--active" : ""}`}>
        <span className="pool-player-dot" />
        <div><small>PLAYER 01</small><strong>You</strong><span className={`pool-group-badge ${playerGroupClass}`}>{groupLabel(ui.groups[0])} · {Math.max(0, remainingFor({ balls }, ui.groups[0]))} LEFT</span></div>
      </div>
      <div className="pool-vs">VS</div>
      <div className={`pool-player pool-player--ai ${ui.turn === 1 && !ui.winner ? "pool-player--active" : ""}`}>
        <div><small>AI OPPONENT · {difficulty.name.toUpperCase()}</small><strong>NOVA</strong><span className={`pool-group-badge ${opponentGroupClass}`}>{groupLabel(ui.groups[1])} · {Math.max(0, remainingFor({ balls }, ui.groups[1]))} LEFT</span></div>
        <span className="pool-player-dot" />
      </div>
    </div>
  );
}

export function PoolPlayArea({
  canvasRef,
  chargingShot,
  draggingCue,
  handlePointerCancel,
  handlePointerDown,
  handlePointerMove,
  handlePointerUp,
  handPosition,
  placementValid,
  power,
  replayActive,
  skipReplay,
  ui
}) {
  return (
    <div className="pool-table-wrap">
      <canvas
        aria-label="Pool table. Move to aim and release to shoot. During ball in hand, drag the cue ball to a clear spot."
        className={`pool-canvas ${ui.ballInHand && ui.turn === 0 ? "pool-canvas--ball-hand" : ""} ${draggingCue || chargingShot ? "pool-canvas--dragging" : ""}`}
        height={HEIGHT}
        onPointerDown={handlePointerDown}
        onPointerCancel={handlePointerCancel}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        ref={canvasRef}
        width={WIDTH}
      >
        Pool table visualization. Aim with the pointer and pull back to shoot.
      </canvas>
      <div className={`pool-power-meter ${chargingShot ? "pool-power-meter--charging" : ""}`}>
        <meter aria-label={`Shot power ${power}%`} className="pool-power-meter-native" max="100" min="0" value={power}>{power}%</meter>
        <span className="pool-power-meter-label">POWER</span>
        <span className="pool-power-meter-track"><span style={{ height: `${power}%` }} /></span>
        <strong>{power}<small>%</small></strong>
        <span className="pool-power-meter-hint">HOLD<br />PULL<br />RELEASE</span>
      </div>
      <button aria-describedby="pool-power-tooltip" aria-label="Power control information" className="pool-info pool-info--meter" type="button">
        <Info size={12} />
        <span className="pool-info-tooltip" id="pool-power-tooltip" role="tooltip">Aim on the table, press and hold, then pull the pointer backward against your aim. A longer pull adds power: green is soft, yellow is medium, red is full. Release to shoot.</span>
      </button>
      {draggingCue && handPosition && <div
        aria-hidden="true"
        className={`pool-hand-cursor ${placementValid ? "" : "pool-hand-cursor--invalid"}`}
        style={{ left: `${handPosition.x / WIDTH * 100}%`, top: `${handPosition.y / HEIGHT * 100}%` }}
      ><Hand size={25} strokeWidth={2.2} /></div>}
      {ui.ballInHand && ui.turn === 0 && <div className="ball-hand-hint"><Hand size={14} /> PICK UP THE CUE BALL AND DRAG TO PLACE</div>}
      {replayActive && <div className="pool-replay-hud"><span>SHOT REPLAY / FOUL REVIEW</span><button onClick={skipReplay} type="button">SKIP CLIP <X size={13} /></button></div>}
    </div>
  );
}

export function PoolBallReturn({ pocketed }) {
  return (
    <div className="pool-return">
      <div className="pool-return-label"><span>POCKET RETURN</span><span>{pocketed.length} / 15</span></div>
      <div aria-label={`${pocketed.length} pocketed balls`} className="pool-return-pipe">
        {pocketed.length === 0 ? <span className="pool-return-empty">POCKETED BALLS WILL COLLECT HERE</span> : pocketed.map((number, index) => {
          const description = ballDescription(number);
          return (
            <span
              aria-label={`${number} ball, ${description}`}
              className={`pool-return-ball ${number > 8 ? "pool-return-ball--stripe" : ""}`}
              key={`${number}-${index}`}
              style={{ "--return-ball-color": BALL_COLORS[number] }}
              title={`${number} ${description}`}
            >{number}</span>
          );
        })}
      </div>
    </div>
  );
}
