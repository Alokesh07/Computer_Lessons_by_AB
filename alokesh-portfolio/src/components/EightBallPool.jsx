import { useCallback, useEffect, useRef, useState } from "react";
import Matter from "matter-js";
import { DifficultySetup } from "./PoolDialogs.jsx";
import { DIFFICULTIES, POCKETS, createBall, createRack, createTable, findAiCuePlacement, planAiShot, recordShotReplay, remainingFor, snapshotBalls } from "./poolGame.js";
import { drawPoolTable } from "./PoolTableRenderer.js";
import usePoolInput from "./usePoolInput.js";
import PoolMatchView from "./PoolMatchView.jsx";
import usePoolNotices from "./usePoolNotices.js";
import { assignGroupsAfterPocket, getAiComment, getEightBallResult, getFoulReason, getTurnMessage, updateTurnAfterShot } from "./poolRules.js";

const { Body, Engine, Events, World } = Matter;

function EightBallPoolMatch({ onBack, onRestart, onPlayAgain, onDashboard, difficulty }) {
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

  const performShot = useCallback((angle, strength, spin) => {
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

    const plan = planAiShot(current, difficulty);
    if (!plan) {
      current.turn = 0;
      publish({ turn: 0, message: "Your turn." });
      return;
    }
    const strength = Math.max(.22, Math.min(.95,
      .34 + plan.distance / 1900 + plan.pocketDistance / 3500 +
      (Math.random() - .5) * difficulty.powerVariation));
    const spin = {
      x: (Math.random() * 2 - 1) * difficulty.spin * .75,
      y: Math.max(-1, Math.min(1, difficulty.spin * (.22 + Math.random() * .38)))
    };
    aiSpinRef.current = spin;
    setAiSpin(spin);
    const angle = plan.angle + (Math.random() - .5) * difficulty.accuracy;
    publish({ ballInHand: false });
    performShot(angle, strength, spin);
  }, [difficulty, performShot, publish]);

  const scheduleAiTurn = useCallback(() => {
    window.clearTimeout(aiTimerRef.current);
    aiTimerRef.current = window.setTimeout(takeAiTurn, 1000);
  }, [takeAiTurn]);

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
    recordShotReplay(match, shot);

    if (eightPocketed) {
      const result = getEightBallResult(player, ownGroup, shot, foul);
      match.winner = result.winner;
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
  }, [publish, scheduleAiTurn]);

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

  useEffect(() => {
    const engine = Engine.create({ enableSleeping: false });
    engine.gravity.x = 0;
    engine.gravity.y = 0;
    engine.positionIterations = 8;
    engine.velocityIterations = 6;
    createTable(engine);
    const match = {
      engine,
      balls: createRack(engine),
      turn: 0,
      groups: [null, null],
      pocketed: [],
      fullReplayFrames: [],
      shot: null,
      shotActive: false,
      ballInHand: false,
      winner: null,
      pausedForNotice: false,
      hasStarted: false
    };
    matchRef.current = match;

    Events.on(engine, "collisionStart", ({ pairs }) => {
      if (!match.shotActive || !match.shot) return;
      for (const { bodyA, bodyB } of pairs) {
        const ballA = match.balls.find((ball) => ball.body === bodyA);
        const ballB = match.balls.find((ball) => ball.body === bodyB);
        if (ballA && ballB) {
          const cue = ballA.number === 0 ? ballA : ballB.number === 0 ? ballB : null;
          const object = cue === ballA ? ballB : cue === ballB ? ballA : null;
          if (cue && object && match.shot.firstHit === null) {
            match.shot.firstHit = object.number;
            const spin = cue.body.plugin.poolSpin || 0;
            const topSpin = cue.body.plugin.poolTopSpin || 0;
            if (spin || topSpin) {
              const vx = cue.body.velocity.x;
              const vy = cue.body.velocity.y;
              Body.setVelocity(cue.body, {
                x: vx - Math.sin(aimRef.current) * spin * 1.2 + Math.cos(aimRef.current) * topSpin * 1.1,
                y: vy + Math.cos(aimRef.current) * spin * 1.2 + Math.sin(aimRef.current) * topSpin * 1.1
              });
              cue.body.plugin.poolSpin = 0;
              cue.body.plugin.poolTopSpin = 0;
            }
          }
        } else if ((ballA && bodyB.label === "rail") || (ballB && bodyA.label === "rail")) {
          const ball = ballA || ballB;
          if (ball && match.shot.firstHit !== null) match.shot.railContact = true;
          if (ball && ball.number === 0 && ball.body.plugin.poolSpin) {
            const spin = ball.body.plugin.poolSpin;
            Body.setVelocity(ball.body, {
              x: ball.body.velocity.x + Math.sin(aimRef.current) * spin * 0.55,
              y: ball.body.velocity.y - Math.cos(aimRef.current) * spin * 0.55
            });
          }
        }
      }
    });

    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    let lastFrame = 0;
    const frame = (timestamp) => {
      if (timestamp - lastFrame >= 1000 / 60) {
        lastFrame = timestamp;
        Engine.update(engine, 1000 / 60);
        if (match.shotActive && match.shot) {
          match.shot.frameCount += 1;
          if (match.shot.frameCount % 2 === 0 && match.shot.frames.length < 720) {
            match.shot.frames.push(snapshotBalls(match.balls));
          }
          const pocketed = match.balls.filter((ball) => ball.number !== 0 && !match.shot.pocketed.includes(ball.number) &&
            POCKETS.some((pocket) => Math.hypot(ball.body.position.x - pocket.x, ball.body.position.y - pocket.y) < 22));
          for (const ball of pocketed) {
            match.shot.pocketed.push(ball.number);
            match.balls = match.balls.filter((item) => item !== ball);
            World.remove(engine.world, ball.body);
          }
          const cue = match.balls.find((ball) => ball.number === 0);
          if (cue && POCKETS.some((pocket) => Math.hypot(cue.body.position.x - pocket.x, cue.body.position.y - pocket.y) < 22)) {
            match.shot.scratch = true;
            match.balls = match.balls.filter((ball) => ball !== cue);
            World.remove(engine.world, cue.body);
          }
          const moving = match.balls.some((ball) => Math.abs(ball.body.velocity.x) > 0.13 || Math.abs(ball.body.velocity.y) > 0.13);
          if (!moving) {
            if (match.shot.scratch) {
              const cueBall = createBall(0, 260, 260);
              match.balls.push(cueBall);
              World.add(engine.world, cueBall.body);
            }
            matchRef.current = match;
            resolveShot();
          }
        }
        let replayFrame = null;
        const replay = replayRef.current;
        if (replay) {
          replayFrame = replay.frames[replay.index];
          replay.ticks += 1;
          if (replay.ticks % 2 === 0) replay.index += 1;
          if (replay.index >= replay.frames.length) {
            replayRef.current = null;
            setReplayActive(false);
            setNotice((current) => current ? { ...current, replaying: false, replayFrames: null } : null);
          }
        }
        if (context) drawPoolTable(context, match, {
          aimAngle: aimRef.current,
          power: chargeRef.current?.power ?? powerRef.current,
          ballInHand: match.ballInHand,
          replayFrame,
          spin: match.turn === 1 ? aiSpinRef.current : spinRef.current,
          handPreview: draggingCueRef.current ? pointerRef.current : null,
          placementValid,
          charging: Boolean(chargeRef.current)
        });
      }
      animationRef.current = requestAnimationFrame(frame);
    };
    animationRef.current = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(animationRef.current);
      window.clearTimeout(aiTimerRef.current);
      Events.off(engine, "collisionStart");
      Engine.clear(engine);
      matchRef.current = null;
    };
  }, [resolveShot]);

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
  if (!difficultyId) {
    return <DifficultySetup difficulties={DIFFICULTIES} onBack={onBack} onStart={setDifficultyId} />;
  }
  const difficulty = DIFFICULTIES.find((level) => level.id === difficultyId);
  return (
    <EightBallPoolMatch
      difficulty={difficulty}
      key={`${difficultyId}-${matchNumber}`}
      onBack={onBack}
      onDashboard={onDashboard}
      onPlayAgain={() => setMatchNumber((current) => current + 1)}
      onRestart={() => setDifficultyId(null)}
    />
  );
}
