import { useCallback, useRef, useState } from "react";
import Matter from "matter-js";
import { DifficultySetup } from "./PoolDialogs.jsx";
import { DIFFICULTIES, POCKETS, findAiCuePlacement, planAiShot, recordShotReplay, remainingFor, snapshotBalls } from "./poolGame.js";
import { createShotTrainingRecord, getAdaptiveAiDifficulty, getRecommendedAiPower } from "./poolLearning.js";
import usePoolInput from "./usePoolInput.js";
import usePoolEngine from "./usePoolEngine.js";
import PoolMatchView from "./PoolMatchView.jsx";
import usePoolNotices from "./usePoolNotices.js";
import usePoolTraining from "./usePoolTraining.js";
import { assignGroupsAfterPocket, getAiComment, getEightBallResult, getFoulReason, getTurnMessage, updateTurnAfterShot } from "./poolRules.js";

const { Body } = Matter;

function EightBallPoolMatch({
  onBack, onRestart, onPlayAgain, onDashboard, difficulty, training, trainingError, onMatchComplete
}) {
  const canvasRef = useRef(null);
  const matchRef = useRef(null);
  const animationRef = useRef(0);
  const pointerRef = useRef(null);
  const aimRef = useRef(0);
  const powerRef = useRef(0);
  const spinRef = useRef({ x: 0, y: 0 });
  const aiSpinRef = useRef({ x: 0, y: 0 });
  const chargeRef = useRef(null);
  const spinPointerRef = useRef(null);
  const replayRef = useRef(null);
  const aiTimerRef = useRef(null);
  const [ui, setUi] = useState({
    turn: 0,
    groups: [null, null],
    pocketed: [],
    message: "Break the rack. You shoot first.",
    aiComment: "Break is yours. Show me what you’ve got.",
    foul: "",
    winner: null,
    shotActive: false,
    ballInHand: false
  });
  const [power, setPower] = useState(0);
  const [spinX, setSpinX] = useState(0);
  const [spinY, setSpinY] = useState(0);
  const [aiSpin, setAiSpin] = useState({ x: 0, y: 0 });
  const [chargingShot, setChargingShot] = useState(false);
  const [handPosition, setHandPosition] = useState(null);
  const [draggingCue, setDraggingCue] = useState(false);
  const [placementValid, setPlacementValid] = useState(true);
  const draggingCueRef = useRef(false);
  const [notice, setNotice] = useState(null);
  const [replayActive, setReplayActive] = useState(false);

  const publish = useCallback((patch) => {
    setUi((current) => ({ ...current, ...patch }));
  }, []);

  const performShot = useCallback((angle, strength, spin, plan = null) => {
    const match = matchRef.current;
    if (!match || match.shotActive || match.winner) return;
    const cue = match.balls.find((ball) => ball.number === 0);
    if (!cue || match.ballInHand) return;
    const adjustedAngle = angle + spin.x * .035;
    aimRef.current = adjustedAngle;
    powerRef.current = strength;
    setPower(Math.round(strength * 100));
    match.hasStarted = true;
    match.shotActive = true;
    match.shot = {
      firstHit: null,
      pocketed: [],
      scratch: false,
      railContact: false,
      angle: adjustedAngle,
      power: strength,
      spin: { ...spin },
      cueStart: { ...cue.body.position },
      distance: plan?.distance || 0,
      pocketDistance: plan?.pocketDistance || 0,
      frames: [snapshotBalls(match.balls)],
      frameCount: 0,
      startingGroupCount: remainingFor(match, match.groups[match.turn])
    };
    const velocity = 4 + strength * 15;
    Body.setVelocity(cue.body, {
      x: Math.cos(adjustedAngle) * velocity,
      y: Math.sin(adjustedAngle) * velocity
    });
    Body.setAngularVelocity(cue.body, spin.y * strength * 0.16);
    cue.body.plugin.poolSpin = spin.x * strength;
    cue.body.plugin.poolTopSpin = spin.y * strength;
    publish({
      shotActive: true,
      message: match.turn === 1 ? "Your opponent is taking a shot…" : "Shot in motion…",
      aiComment: match.turn === 1 ? "Reading the angle. Let's see if I can land this." : "Let's see where that one ends up.",
      foul: ""
    });
  }, [publish]);

  const takeAiTurn = useCallback(() => {
    const current = matchRef.current;
    if (current?.turn !== 1 || current.winner || current.shotActive || current.pausedForNotice) return;
    const cue = current.balls.find((ball) => ball.number === 0);
    if (!cue) return;
    if (current.ballInHand) {
      const position = findAiCuePlacement(current);
      if (position) {
        Body.setPosition(cue.body, position);
        Body.setVelocity(cue.body, { x: 0, y: 0 });
        current.ballInHand = false;
      }
    }

    const tunedDifficulty = getAdaptiveAiDifficulty(difficulty, training);
    const plan = planAiShot(current, tunedDifficulty);
    if (!plan) {
      current.turn = 0;
      publish({ turn: 0, message: "Your turn." });
      return;
    }
    const strength = Math.max(.22, Math.min(.95,
      getRecommendedAiPower(plan, training) +
      (Math.random() - .5) * tunedDifficulty.powerVariation));
    const spin = {
      x: (Math.random() * 2 - 1) * difficulty.spin * .75,
      y: Math.max(-1, Math.min(1, difficulty.spin * (.22 + Math.random() * .38)))
    };
    aiSpinRef.current = spin;
    setAiSpin(spin);
    const angle = plan.angle + (Math.random() - .5) * tunedDifficulty.accuracy;
    publish({ ballInHand: false });
    performShot(angle, strength, spin, plan);
  }, [difficulty, performShot, publish, training]);

  const scheduleAiTurn = useCallback(() => {
    window.clearTimeout(aiTimerRef.current);
    aiTimerRef.current = window.setTimeout(takeAiTurn, 1000);
  }, [takeAiTurn]);

  const saveCompletedMatch = useCallback((match, winner) => {
    if (match.trainingSubmitted) return;
    match.trainingSubmitted = true;
    const winnerName = winner === 0 ? "player" : "nova";
    onMatchComplete({
      matchId: match.id,
      difficulty: difficulty.id,
      winner: winnerName,
      shots: match.trainingShots
    }).catch((error) => {
      console.error("Could not save completed pool match for local learning:", error);
    });
  }, [difficulty.id, onMatchComplete]);

  const resolveShot = useCallback(() => {
    const match = matchRef.current;
    if (!match || !match.shotActive || !match.shot) return;
    const shot = match.shot;
    const player = match.turn;
    const ownGroup = match.groups[player];
    const eightPocketed = shot.pocketed.includes(8);
    const foulReason = getFoulReason(shot, ownGroup);
    const foul = Boolean(foulReason);
    match.pocketed.push(...shot.pocketed);
    match.trainingShots.push(createShotTrainingRecord(shot, player, foulReason));
    recordShotReplay(match, shot);

    if (eightPocketed) {
      const result = getEightBallResult(player, ownGroup, shot, foul);
      match.winner = result.winner;
      saveCompletedMatch(match, result.winner);
      match.shotActive = false;
      match.ballInHand = false;
      match.pausedForNotice = true;
      publish({
        shotActive: false,
        ballInHand: false,
        winner: match.winner,
        pocketed: [...match.pocketed],
        message: result.playerMessage,
        aiComment: result.aiComment,
        foul: result.won ? "" : "ILLEGAL 8-BALL"
      });
      match.shot = null;
      setNotice((current) => current?.kind === "leave" || current?.kind === "restart" ? current : ({
        kind: "result",
        title: result.title,
        message: result.message,
        replayFrames: shot.frames,
        fullReplayFrames: [...match.fullReplayFrames],
        turn: match.turn
      }));
      return;
    }

    if (!foul) assignGroupsAfterPocket(match, shot, player, ownGroup);
    updateTurnAfterShot(match, player, foul);
    match.shotActive = false;
    match.shot = null;
    match.pausedForNotice = foul;
    publish({
      turn: match.turn,
      groups: [...match.groups],
      shotActive: false,
      ballInHand: match.ballInHand,
      pocketed: [...match.pocketed],
      foul: foul ? "FOUL" : "",
      message: getTurnMessage(match, player, foul, foulReason),
      aiComment: getAiComment(player, match.turn, foul)
    });
    if (foul) {
      setNotice((current) => current?.kind === "leave" || current?.kind === "restart" ? current : ({
        kind: "foul",
        title: "FOUL",
        message: foulReason,
        replayFrames: shot.frames,
        turn: match.turn
      }));
    }
    if (match.turn === 1 && !match.winner && !foul) scheduleAiTurn();
  }, [publish, saveCompletedMatch, scheduleAiTurn]);

  const {
    startReplay,
    skipReplay,
    handleNoticePrimary,
    handleNoticeSecondary,
    leaveGame,
    restartMatch,
    playAgain
  } = usePoolNotices({
    matchRef, notice, onBack, onPlayAgain, onRestart, replayRef, scheduleAiTurn, setNotice, setReplayActive
  });

  usePoolEngine({
    canvasRef, matchRef, animationRef, pointerRef, aimRef, powerRef, spinRef, aiSpinRef,
    chargeRef, replayRef, aiTimerRef, draggingCueRef, placementValid, setNotice, setReplayActive, resolveShot
  });

  const {
    handlePointerMove,
    handlePointerDown,
    handlePointerUp,
    handlePointerCancel,
    handleSpinPointerDown,
    handleSpinPointerMove,
    handleSpinPointerUp,
    handleSpinKeyDown
  } = usePoolInput({
    canvasRef, matchRef, aimRef, powerRef, spinRef, chargeRef, spinPointerRef, pointerRef,
    draggingCueRef, ui, notice, replayActive, setPower, setChargingShot, setHandPosition,
    setPlacementValid, setDraggingCue, setSpinX, setSpinY, performShot, publish
  });

  const ballCount = matchRef.current?.balls.length ?? 16;
  const activeSpin = ui.turn === 1 ? aiSpin : { x: spinX, y: spinY };
  const spinLocked = ui.turn !== 0 || ui.shotActive || ui.ballInHand || ui.winner !== null || Boolean(notice) || replayActive || chargingShot;

  return <PoolMatchView
    activeSpin={activeSpin}
    ballCount={ballCount}
    canvasRef={canvasRef}
    chargingShot={chargingShot}
    difficulty={difficulty}
    draggingCue={draggingCue}
    handleNoticePrimary={handleNoticePrimary}
    handleNoticeSecondary={handleNoticeSecondary}
    handlePointerCancel={handlePointerCancel}
    handlePointerDown={handlePointerDown}
    handlePointerMove={handlePointerMove}
    handlePointerUp={handlePointerUp}
    handleSpinKeyDown={handleSpinKeyDown}
    handleSpinPointerDown={handleSpinPointerDown}
    handleSpinPointerMove={handleSpinPointerMove}
    handleSpinPointerUp={handleSpinPointerUp}
    handPosition={handPosition}
    trainingError={trainingError}
    leaveGame={leaveGame}
    matchRef={matchRef}
    notice={notice}
    onDashboard={onDashboard}
    placementValid={placementValid}
    playAgain={playAgain}
    power={power}
    replayActive={replayActive}
    restart={restartMatch}
    skipReplay={skipReplay}
    spinLocked={spinLocked}
    spinX={spinX}
    spinY={spinY}
    startReplay={startReplay}
    ui={ui}
  />;
}
export default function EightBallPool({ onBack, onDashboard }) {
  const [difficultyId, setDifficultyId] = useState(null);
  const [matchNumber, setMatchNumber] = useState(0);
  const { training, trainingError, trainingLoading, recordCompletedMatch } = usePoolTraining();
  if (!difficultyId) {
    return (
      <DifficultySetup
        difficulties={DIFFICULTIES}
        onBack={onBack}
        onStart={setDifficultyId}
        trainingError={trainingError}
        trainingLoading={trainingLoading}
      />
    );
  }
  const difficulty = DIFFICULTIES.find((level) => level.id === difficultyId);
  return (
    <EightBallPoolMatch
      difficulty={difficulty}
      key={`${difficultyId}-${matchNumber}`}
      onBack={onBack}
      onDashboard={onDashboard}
      onMatchComplete={recordCompletedMatch}
      onPlayAgain={() => setMatchNumber((current) => current + 1)}
      onRestart={() => setDifficultyId(null)}
      training={training}
      trainingError={trainingError}
    />
  );
}
