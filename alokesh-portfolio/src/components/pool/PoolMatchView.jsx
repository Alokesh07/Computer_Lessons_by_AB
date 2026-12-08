import { ArrowLeft } from "lucide-react";
import { PoolNotice } from "./PoolDialogs.jsx";
import { PoolBallReturn, PoolPlayArea, PoolScoreboard, PoolShotControls } from "./PoolMatchParts.jsx";

export default function PoolMatchView({
  activeSpin,
  ballCount,
  canvasRef,
  chargingShot,
  difficulty,
  draggingCue,
  handleNoticePrimary,
  handleNoticeSecondary,
  handlePointerCancel,
  handlePointerDown,
  handlePointerMove,
  handlePointerUp,
  handleSpinKeyDown,
  handleSpinPointerDown,
  handleSpinPointerMove,
  handleSpinPointerUp,
  handPosition,
  leaveGame,
  matchRef,
  notice,
  onDashboard,
  placementValid,
  playAgain,
  power,
  replayActive,
  restart,
  skipReplay,
  spinLocked,
  spinX,
  spinY,
  startReplay,
  trainingError,
  ui
}) {
  return (
    <main className="pool-screen">
      <header className="pool-header">
        <button className="leisure-back" onClick={leaveGame} type="button"><ArrowLeft size={16} /> GAMES</button>
        <a className="leisure-wordmark" href="#pool" onClick={(event) => event.preventDefault()}>ALO<span>.</span>DEV <small>/ 8-BALL</small></a>
        <span className="pool-header-status"><i /> AI OPPONENT / {difficulty.name.toUpperCase()}</span>
      </header>
      <div className="pool-layout" id="pool">
        <section className="pool-main">
          <div className="pool-title-row">
            <div><p className="pool-eyebrow">TABLE 01 / CLASSIC RULES</p><h1>Eight-ball <span>pool</span></h1></div>
            <PoolShotControls
              activeSpin={activeSpin}
              ballCount={ballCount}
              difficulty={difficulty}
              handleSpinKeyDown={handleSpinKeyDown}
              handleSpinPointerDown={handleSpinPointerDown}
              handleSpinPointerMove={handleSpinPointerMove}
              handleSpinPointerUp={handleSpinPointerUp}
              restart={restart}
              spinLocked={spinLocked}
              spinX={spinX}
              spinY={spinY}
              ui={ui}
            />
          </div>
          <PoolScoreboard difficulty={difficulty} matchRef={matchRef} ui={ui} />
          <div aria-atomic="true" aria-live="polite" className="pool-ai-comment">
            <span className="pool-ai-comment-label"><i /> NOVA / TABLE TALK</span>
            <p>{ui.aiComment}</p>
          </div>
          <PoolPlayArea
            canvasRef={canvasRef}
            chargingShot={chargingShot}
            draggingCue={draggingCue}
            handlePointerCancel={handlePointerCancel}
            handlePointerDown={handlePointerDown}
            handlePointerMove={handlePointerMove}
            handlePointerUp={handlePointerUp}
            handPosition={handPosition}
            placementValid={placementValid}
            power={power}
            replayActive={replayActive}
            skipReplay={skipReplay}
            ui={ui}
          />
          <PoolBallReturn pocketed={ui.pocketed} />
          <div className={`pool-message ${ui.foul ? "pool-message--foul" : ""} ${ui.winner !== null ? "pool-message--winner" : ""}`}>
            <span className="pool-message-led" />{ui.foul ? `${ui.foul} / ` : ""}{ui.message}
          </div>
          <div className="pool-rules">
            <span className="pool-rule-title">RULES OF PLAY / CLASSIC 8-BALL</span>
            <div className="pool-rules-grid">
              <p><strong>Objective</strong> Clear your assigned group of solids or stripes, then legally pocket the 8-ball to win.</p>
              <p><strong>Open table</strong> Groups are assigned after the first legal object-ball pocket. Until then, the table is open.</p>
              <p><strong>Keep your turn</strong> Pocket one of your group balls legally to shoot again. If you miss, your opponent plays.</p>
              <p><strong>Fouls and ball in hand</strong> A scratch, no first contact, wrong group hit first, or no rail/pocket after contact gives your opponent ball in hand.</p>
              <p><strong>The 8-ball</strong> Pocket it only after clearing your group. Pocketing it early or on a foul loses the rack.</p>
              <p><strong>Controls</strong> Aim with the pointer; hold, pull back, and release to shoot. Drag the cue-ball point to set spin. On ball in hand, pick up and drag the cue ball to a clear spot.</p>
            </div>
          </div>
        </section>
      </div>
      <footer className="leisure-footer">
        <span>COMPLETED MATCH TRAINING STAYS ON THIS DEVICE</span>
        <span>GAME IN PROGRESS? LEAVING WILL LOSE YOUR MATCH</span>
      </footer>
      {trainingError && <p className="pool-training-error pool-training-error--match" role="status">{trainingError}</p>}
      <PoolNotice
        notice={notice}
        onDashboard={onDashboard}
        onPrimary={handleNoticePrimary}
        onPlayAgain={playAgain}
        onReplay={startReplay}
        onSecondary={handleNoticeSecondary}
      />
    </main>
  );
}
