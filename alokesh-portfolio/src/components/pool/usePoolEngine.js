import { useEffect, useRef } from "react";
import Matter from "matter-js";
import { POCKETS, createBall, createRack, createTable, snapshotBalls } from "./poolGame.js";
import { drawPoolTable } from "./PoolTableRenderer.js";

const { Body, Engine, Events, World } = Matter;

export default function usePoolEngine({
  canvasRef,
  matchRef,
  animationRef,
  pointerRef,
  aimRef,
  powerRef,
  spinRef,
  aiSpinRef,
  chargeRef,
  replayRef,
  aiTimerRef,
  draggingCueRef,
  placementValid,
  setNotice,
  setReplayActive,
  resolveShot
}) {
  const placementValidRef = useRef(placementValid);
  placementValidRef.current = placementValid;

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
      id: globalThis.crypto?.randomUUID?.() || `match-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      trainingShots: [],
      trainingSubmitted: false,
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
            if (!match.shot.distance) {
              match.shot.distance = Math.hypot(
                object.body.position.x - match.shot.cueStart.x,
                object.body.position.y - match.shot.cueStart.y
              );
            }
            if (!match.shot.pocketDistance) {
              match.shot.pocketDistance = Math.min(...POCKETS.map((pocket) =>
                Math.hypot(object.body.position.x - pocket.x, object.body.position.y - pocket.y)
              ));
            }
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
          placementValid: placementValidRef.current,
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
}
