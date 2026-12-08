import Matter from "matter-js";
import { HEIGHT, WIDTH, getCuePlacement } from "./poolGame.js";

const { Body, World } = Matter;

export default function usePoolInput({
  canvasRef,
  matchRef,
  aimRef,
  powerRef,
  spinRef,
  chargeRef,
  spinPointerRef,
  pointerRef,
  draggingCueRef,
  ui,
  notice,
  replayActive,
  setPower,
  setChargingShot,
  setHandPosition,
  setPlacementValid,
  setDraggingCue,
  setSpinX,
  setSpinY,
  performShot,
  publish
}) {
  const canvasPosition = (event) => {
    const bounds = canvasRef.current.getBoundingClientRect();
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * WIDTH,
      y: ((event.clientY - bounds.top) / bounds.height) * HEIGHT
    };
  };

  const handlePointerMove = (event) => {
    const point = canvasPosition(event);
    pointerRef.current = point;
    const match = matchRef.current;
    if (chargeRef.current) {
      const charge = chargeRef.current;
      const pullback = Math.max(0,
        (charge.start.x - point.x) * Math.cos(charge.angle) +
        (charge.start.y - point.y) * Math.sin(charge.angle));
      charge.power = Math.min(1, pullback / 120);
      powerRef.current = charge.power;
      setPower(Math.round(charge.power * 100));
      return;
    }
    if (match?.ballInHand && match.turn === 0 && draggingCueRef.current) {
      setHandPosition(point);
      setPlacementValid(Boolean(getCuePlacement(match, point)));
      return;
    }
    const cue = match?.balls.find((ball) => ball.number === 0);
    if (cue && !match.shotActive && !match.ballInHand) {
      aimRef.current = Math.atan2(point.y - cue.body.position.y, point.x - cue.body.position.x);
    }
  };

  const handlePointerDown = (event) => {
    if (event.button !== 0) return;
    const match = matchRef.current;
    if (!match || notice || replayActive || match.winner || match.shotActive || match.turn !== 0) return;
    const point = canvasPosition(event);
    if (match.ballInHand) {
      const cue = match.balls.find((ball) => ball.number === 0);
      if (!cue) return;
      if (Math.hypot(cue.body.position.x - point.x, cue.body.position.y - point.y) > 40) return;
      draggingCueRef.current = true;
      setDraggingCue(true);
      setHandPosition(point);
      setPlacementValid(Boolean(getCuePlacement(match, point)));
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    pointerRef.current = point;
    const cue = match.balls.find((ball) => ball.number === 0);
    aimRef.current = Math.atan2(
      point.y - (cue?.body.position.y ?? point.y),
      point.x - (cue?.body.position.x ?? point.x)
    );
    chargeRef.current = { angle: aimRef.current, start: point, power: 0 };
    setChargingShot(true);
    setPower(0);
    powerRef.current = 0;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerUp = (event) => {
    const match = matchRef.current;
    if (!match) return;
    if (chargeRef.current) {
      const point = canvasPosition(event);
      const charge = chargeRef.current;
      const pullback = Math.max(0,
        (charge.start.x - point.x) * Math.cos(charge.angle) +
        (charge.start.y - point.y) * Math.sin(charge.angle));
      const normalizedPower = Math.max(.1, Math.min(1, pullback / 120));
      chargeRef.current = null;
      setChargingShot(false);
      powerRef.current = normalizedPower;
      setPower(Math.round(normalizedPower * 100));
      performShot(charge.angle, .1 + normalizedPower * .85, spinRef.current);
      return;
    }
    if (!draggingCueRef.current) return;

    const position = getCuePlacement(match, canvasPosition(event));
    draggingCueRef.current = false;
    setDraggingCue(false);
    setHandPosition(null);
    setPlacementValid(true);
    if (!position) {
      publish({ message: "Invalid spot. Keep the cue ball clear of pockets and other balls." });
      return;
    }

    const cue = match.balls.find((ball) => ball.number === 0);
    if (!cue) return;
    if (!Matter.Composite.allBodies(match.engine.world).includes(cue.body)) World.add(match.engine.world, cue.body);
    Body.setPosition(cue.body, position);
    Body.setVelocity(cue.body, { x: 0, y: 0 });
    match.ballInHand = false;
    publish({ ballInHand: false, message: "Ball placed. Take your shot." });
  };

  const handlePointerCancel = () => {
    chargeRef.current = null;
    setChargingShot(false);
    draggingCueRef.current = false;
    setDraggingCue(false);
    setHandPosition(null);
    setPlacementValid(true);
  };

  const setPlayerSpin = (x, y) => {
    const length = Math.hypot(x, y);
    const scale = length > 1 ? 1 / length : 1;
    const next = { x: x * scale, y: y * scale };
    spinRef.current = next;
    setSpinX(next.x);
    setSpinY(next.y);
  };

  const spinPositionFromPointer = (event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    const y = 1 - ((event.clientY - bounds.top) / bounds.height) * 2;
    setPlayerSpin(x, y);
  };

  const handleSpinPointerDown = (event) => {
    if (ui.turn !== 0 || ui.shotActive || ui.ballInHand || ui.winner !== null || notice || replayActive) return;
    spinPointerRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    spinPositionFromPointer(event);
  };

  const handleSpinPointerMove = (event) => {
    if (spinPointerRef.current === event.pointerId) spinPositionFromPointer(event);
  };

  const handleSpinPointerUp = (event) => {
    if (spinPointerRef.current === event.pointerId) spinPointerRef.current = null;
  };

  const handleSpinKeyDown = (event) => {
    if (ui.turn !== 0 || ui.shotActive || ui.ballInHand || ui.winner !== null || notice || replayActive) return;
    const step = event.shiftKey ? .2 : .08;
    const delta = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step]
    }[event.key];
    if (!delta) return;
    event.preventDefault();
    setPlayerSpin(spinRef.current.x + delta[0], spinRef.current.y + delta[1]);
  };

  return {
    handlePointerMove,
    handlePointerDown,
    handlePointerUp,
    handlePointerCancel,
    handleSpinPointerDown,
    handleSpinPointerMove,
    handleSpinPointerUp,
    handleSpinKeyDown
  };
}
