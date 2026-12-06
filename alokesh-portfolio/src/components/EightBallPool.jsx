import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Hand, Info, RotateCcw, X } from "lucide-react";
import Matter from "matter-js";

const WIDTH = 1000;
const HEIGHT = 520;
const BALL_RADIUS = 13;
const FELT = { left: 70, right: 930, top: 70, bottom: 450 };
const POCKETS = [
  { x: 70, y: 70 }, { x: 500, y: 70 }, { x: 930, y: 70 },
  { x: 70, y: 450 }, { x: 500, y: 450 }, { x: 930, y: 450 }
];
const BALL_COLORS = {
  1: "#f5d431", 2: "#2871cf", 3: "#d74439", 4: "#7a4aa2", 5: "#ec812b", 6: "#389452", 7: "#8f2637",
  8: "#17191d", 9: "#f5d431", 10: "#2871cf", 11: "#d74439", 12: "#7a4aa2", 13: "#ec812b", 14: "#389452", 15: "#8f2637"
};
const DIFFICULTIES = [
  { id: "beginner", name: "Beginner", description: "Relaxed pace, forgiving aim.", accuracy: 0.2, powerVariation: 0.28, spin: 0.12 },
  { id: "intermediate", name: "Intermediate", description: "A steadier aim and smarter shot choices.", accuracy: 0.09, powerVariation: 0.19, spin: 0.3 },
  { id: "hardcore", name: "Hardcore", description: "Tighter angles, stronger position play.", accuracy: 0.045, powerVariation: 0.12, spin: 0.58 },
  { id: "expert", name: "Expert", description: "Precise pocket planning with confident English.", accuracy: 0.015, powerVariation: 0.07, spin: 0.82 }
];
const { Bodies, Body, Engine, Events, World } = Matter;

function createTable(engine) {
  const walls = [
    Bodies.rectangle(285, 62, 370, 18, { isStatic: true, label: "rail" }),
    Bodies.rectangle(715, 62, 370, 18, { isStatic: true, label: "rail" }),
    Bodies.rectangle(285, 458, 370, 18, { isStatic: true, label: "rail" }),
    Bodies.rectangle(715, 458, 370, 18, { isStatic: true, label: "rail" }),
    Bodies.rectangle(62, 260, 18, 320, { isStatic: true, label: "rail" }),
    Bodies.rectangle(938, 260, 18, 320, { isStatic: true, label: "rail" })
  ];
  World.add(engine.world, walls);
  return walls;
}

function createBall(number, x, y) {
  return {
    number,
    body: Bodies.circle(x, y, BALL_RADIUS, {
      label: `ball-${number}`,
      restitution: 0.94,
      friction: 0.025,
      frictionAir: 0.012,
      density: 0.0025,
      slop: 0.02
    })
  };
}

function createRack(engine) {
  const balls = [createBall(0, 260, 260)];
  const rackNumbers = [1, 12, 8, 15, 3, 10, 6, 14, 2, 9, 7, 11, 4, 13, 5];
  let index = 0;
  for (let column = 0; column < 5; column += 1) {
    for (let row = 0; row <= column; row += 1) {
      const number = rackNumbers[index];
      balls.push(createBall(number, 700 + column * 25.6, 260 + (row - column / 2) * 28));
      index += 1;
    }
  }
  World.add(engine.world, balls.map(({ body }) => body));
  return balls;
}

function planAiShot(match, difficulty) {
  const cue = match.balls.find((ball) => ball.number === 0);
  if (!cue) return null;
  const group = match.groups[1];
  const groupCleared = group && remainingFor(match, group) === 0;
  const targets = match.balls.filter((ball) => ball.number > 0 && ball.number !== 8 &&
    (!group || (!groupCleared && groupForBall(ball.number) === group)));
  if (groupCleared) {
    const eight = match.balls.find((ball) => ball.number === 8);
    if (eight) targets.push(eight);
  }
  if (!targets.length) return null;

  const cuePosition = cue.body.position;
  if (difficulty.id === "beginner") {
    targets.sort((a, b) => {
      const first = a.body.position;
      const second = b.body.position;
      return Math.hypot(first.x - cuePosition.x, first.y - cuePosition.y) -
        Math.hypot(second.x - cuePosition.x, second.y - cuePosition.y);
    });
    const target = targets[0].body.position;
    return {
      angle: Math.atan2(target.y - cuePosition.y, target.x - cuePosition.x),
      distance: Math.hypot(target.x - cuePosition.x, target.y - cuePosition.y),
      pocketDistance: 300
    };
  }

  let bestShot = null;
  for (const ball of targets) {
    const target = ball.body.position;
    for (const pocket of POCKETS) {
      const pocketX = pocket.x - target.x;
      const pocketY = pocket.y - target.y;
      const pocketDistance = Math.hypot(pocketX, pocketY);
      if (pocketDistance < 1) continue;
      const directionX = pocketX / pocketDistance;
      const directionY = pocketY / pocketDistance;
      const ghostX = target.x - directionX * BALL_RADIUS * 2;
      const ghostY = target.y - directionY * BALL_RADIUS * 2;
      const cueDistance = Math.hypot(ghostX - cuePosition.x, ghostY - cuePosition.y);
      const score = cueDistance + pocketDistance * 0.72;
      if (!bestShot || score < bestShot.score) {
        bestShot = {
          angle: Math.atan2(ghostY - cuePosition.y, ghostX - cuePosition.x),
          distance: cueDistance,
          pocketDistance,
          score
        };
      }
    }
  }
  return bestShot;
}

function rayCircleDistance(origin, direction, center, radius) {
  const offsetX = center.x - origin.x;
  const offsetY = center.y - origin.y;
  const along = offsetX * direction.x + offsetY * direction.y;
  if (along <= 0) return null;
  const perpendicularSquared = offsetX * offsetX + offsetY * offsetY - along * along;
  const remainingSquared = radius * radius - perpendicularSquared;
  if (remainingSquared < 0) return null;
  const distance = along - Math.sqrt(remainingSquared);
  return distance >= 0 ? distance : null;
}

function rayBoardDistance(origin, direction) {
  const bounds = {
    left: FELT.left + BALL_RADIUS,
    right: FELT.right - BALL_RADIUS,
    top: FELT.top + BALL_RADIUS,
    bottom: FELT.bottom - BALL_RADIUS
  };
  const distances = [];
  if (direction.x > 0) distances.push((bounds.right - origin.x) / direction.x);
  if (direction.x < 0) distances.push((bounds.left - origin.x) / direction.x);
  if (direction.y > 0) distances.push((bounds.bottom - origin.y) / direction.y);
  if (direction.y < 0) distances.push((bounds.top - origin.y) / direction.y);
  return Math.min(...distances.filter((distance) => distance > 0));
}

function nearestBallDistance(origin, direction, balls, excludedNumbers, maxDistance) {
  let distance = maxDistance;
  for (const ball of balls) {
    if (excludedNumbers.includes(ball.number)) continue;
    const candidate = rayCircleDistance(origin, direction, ball.body.position, BALL_RADIUS * 2);
    if (candidate !== null && candidate < distance) distance = candidate;
  }
  return distance;
}

function drawTable(context, match, aimAngle, power, ballInHand, replayFrame, spin, handPreview, placementValid, charging) {
  context.clearRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = "#141a1d";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = "#54351f";
  context.fillRect(28, 28, 944, 464);
  context.fillStyle = "#2c1e15";
  context.fillRect(43, 43, 914, 434);
  context.fillStyle = "#146447";
  context.fillRect(FELT.left, FELT.top, FELT.right - FELT.left, FELT.bottom - FELT.top);
  context.strokeStyle = "rgba(214,255,231,.12)";
  context.lineWidth = 2;
  context.strokeRect(82, 82, 836, 356);

  for (const pocket of POCKETS) {
    context.fillStyle = "rgba(0,0,0,.52)";
    context.beginPath();
    context.ellipse(pocket.x + 1, pocket.y + 4, 33, 30, 0, 0, Math.PI * 2);
    context.fill();
    const rim = context.createRadialGradient(pocket.x - 6, pocket.y - 7, 9, pocket.x, pocket.y, 33);
    rim.addColorStop(0, "#dfc18d");
    rim.addColorStop(.48, "#7b5734");
    rim.addColorStop(.74, "#33251b");
    rim.addColorStop(1, "#b18a58");
    context.fillStyle = rim;
    context.beginPath();
    context.arc(pocket.x, pocket.y, 31, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "rgba(241,211,164,.8)";
    context.lineWidth = 1.4;
    context.stroke();
    const gradient = context.createRadialGradient(pocket.x - 2, pocket.y - 3, 1, pocket.x, pocket.y, 24);
    gradient.addColorStop(0, "#010404");
    gradient.addColorStop(.72, "#030706");
    gradient.addColorStop(1, "#0b1110");
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(pocket.x, pocket.y, 23, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "rgba(0,0,0,.8)";
    context.lineWidth = 2;
    context.stroke();
    context.strokeStyle = "rgba(255,230,186,.25)";
    context.lineWidth = 1;
    context.beginPath();
    context.arc(pocket.x, pocket.y, 19, Math.PI * 1.05, Math.PI * 1.85);
    context.stroke();
  }

  for (const [x, y] of [[37, 37], [963, 37], [37, 483], [963, 483]]) {
    const corner = context.createRadialGradient(x - 2, y - 2, 1, x, y, 9);
    corner.addColorStop(0, "#e5c28a");
    corner.addColorStop(.35, "#765332");
    corner.addColorStop(1, "#231911");
    context.fillStyle = corner;
    context.beginPath();
    context.arc(x, y, 8, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "rgba(248,218,170,.62)";
    context.lineWidth = 1;
    context.stroke();
  }

  for (let marker = 0; marker < 5; marker += 1) {
    const x = 178 + marker * 164;
    context.fillStyle = "rgba(229,219,168,.58)";
    context.beginPath();
    context.arc(x, 62, 2.2, 0, Math.PI * 2);
    context.arc(x, 458, 2.2, 0, Math.PI * 2);
    context.fill();
  }

  const ballsToDraw = replayFrame || match.balls.map((ball) => ({
    number: ball.number,
    x: handPreview && ball.number === 0 ? handPreview.x : ball.body.position.x,
    y: handPreview && ball.number === 0 ? handPreview.y : ball.body.position.y,
    angle: ball.body.angle
  }));
  if (!replayFrame && handPreview) {
    context.save();
    context.strokeStyle = placementValid ? "rgba(189,255,104,.9)" : "rgba(255,116,104,.9)";
    context.fillStyle = placementValid ? "rgba(189,255,104,.12)" : "rgba(255,116,104,.12)";
    context.lineWidth = 2;
    context.beginPath();
    context.arc(handPreview.x, handPreview.y, BALL_RADIUS + 5, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.restore();
  }
  for (const ball of ballsToDraw) {
    const { x, y } = ball;
    const base = BALL_COLORS[ball.number] || "#f4f3e8";
    context.fillStyle = "rgba(0,0,0,.32)";
    context.beginPath();
    context.ellipse(x + 2, y + 6, BALL_RADIUS * .92, BALL_RADIUS * .55, 0, 0, Math.PI * 2);
    context.fill();
    const gradient = context.createRadialGradient(x - 5, y - 6, 1, x, y, BALL_RADIUS + 1);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.2, ball.number === 0 ? "#fff" : base);
    gradient.addColorStop(0.72, ball.number === 0 ? "#dfe8e7" : base);
    gradient.addColorStop(1, ball.number === 0 ? "#929e9d" : "#171d1c");
    context.save();
    context.shadowColor = "rgba(0,0,0,.52)";
    context.shadowBlur = 7;
    context.shadowOffsetY = 3;
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, BALL_RADIUS, 0, Math.PI * 2);
    context.fill();
    context.restore();
    if (ball.number > 8) {
      context.save();
      context.translate(x, y);
      context.rotate(ball.angle || 0);
      context.beginPath();
      context.arc(0, 0, BALL_RADIUS - .3, 0, Math.PI * 2);
      context.clip();
      const stripe = context.createLinearGradient(0, -5, 0, 5);
      stripe.addColorStop(0, "#fffef4");
      stripe.addColorStop(.5, "#dedfd5");
      stripe.addColorStop(1, "#aaa99f");
      context.fillStyle = stripe;
      context.fillRect(-BALL_RADIUS, -5, BALL_RADIUS * 2, 10);
      context.restore();
    }
    if (ball.number !== 0) {
      context.fillStyle = "#f7f6ec";
      context.beginPath();
      context.arc(x, y, 6, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#171b1b";
      context.font = "800 8px Manrope, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(String(ball.number), x, y + 0.3);
    } else {
      context.strokeStyle = "#b9c9c4";
      context.lineWidth = 1;
      context.beginPath();
      context.arc(x, y, 7, 0, Math.PI * 2);
      context.stroke();
    }
    context.fillStyle = "rgba(255,255,255,.8)";
    context.beginPath();
    context.ellipse(x - 4.5, y - 6, 2.6, 1.4, -.6, 0, Math.PI * 2);
    context.fill();
  }

  if (!replayFrame && !match.shotActive && match.turn === 0 && !ballInHand && !match.winner) {
    const cue = match.balls.find((ball) => ball.number === 0)?.body.position;
    if (cue) {
      const sideSpin = spin?.x || 0;
      const topSpin = spin?.y || 0;
      const directionAngle = aimAngle + sideSpin * .035;
      const direction = { x: Math.cos(directionAngle), y: Math.sin(directionAngle) };
      const perpendicular = { x: -direction.y, y: direction.x };
      let target = null;
      let impactDistance = rayBoardDistance(cue, direction);
      for (const ball of match.balls) {
        if (ball.number === 0) continue;
        const distance = rayCircleDistance(cue, direction, ball.body.position, BALL_RADIUS * 2);
        if (distance !== null && distance < impactDistance) {
          target = ball;
          impactDistance = distance;
        }
      }
      const contactX = cue.x + direction.x * impactDistance;
      const contactY = cue.y + direction.y * impactDistance;
      context.save();
      context.setLineDash([6, 7]);
      context.strokeStyle = `rgba(226,255,232,${0.48 + power * 0.28})`;
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(cue.x, cue.y);
      context.lineTo(contactX, contactY);
      context.stroke();
      context.restore();
      if (target) {
        const targetPosition = target.body.position;
        const normalLength = Math.hypot(targetPosition.x - contactX, targetPosition.y - contactY) || 1;
        const normal = {
          x: (targetPosition.x - contactX) / normalLength,
          y: (targetPosition.y - contactY) / normalLength
        };
        const objectDistance = nearestBallDistance(
          targetPosition,
          normal,
          match.balls,
          [0, target.number],
          Math.min(190, rayBoardDistance(targetPosition, normal))
        );
        context.save();
        context.setLineDash([4, 6]);
        context.strokeStyle = "rgba(189,255,104,.82)";
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(targetPosition.x, targetPosition.y);
        context.lineTo(targetPosition.x + normal.x * objectDistance, targetPosition.y + normal.y * objectDistance);
        context.stroke();

        const projection = direction.x * normal.x + direction.y * normal.y;
        let cueExit = {
          x: direction.x - projection * normal.x + normal.x * topSpin * .45 - perpendicular.x * sideSpin * .16,
          y: direction.y - projection * normal.y + normal.y * topSpin * .45 - perpendicular.y * sideSpin * .16
        };
        const exitLength = Math.hypot(cueExit.x, cueExit.y);
        if (exitLength > .05) {
          cueExit = { x: cueExit.x / exitLength, y: cueExit.y / exitLength };
          const cueExitDistance = Math.min(105, rayBoardDistance({ x: contactX, y: contactY }, cueExit));
          context.setLineDash([3, 5]);
          context.strokeStyle = "rgba(125,218,255,.82)";
          context.lineWidth = 1.5;
          context.beginPath();
          context.moveTo(contactX, contactY);
          context.lineTo(contactX + cueExit.x * cueExitDistance, contactY + cueExit.y * cueExitDistance);
          context.stroke();
        }

        context.setLineDash([]);
        context.strokeStyle = "rgba(239,255,222,.78)";
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(contactX, contactY, BALL_RADIUS * .92, 0, Math.PI * 2);
        context.stroke();
        context.restore();
      } else {
        const guideDistance = Math.min(220, impactDistance);
        context.save();
        context.setLineDash([4, 7]);
        context.strokeStyle = "rgba(226,255,232,.5)";
        context.lineWidth = 1.5;
        context.beginPath();
        context.moveTo(cue.x, cue.y);
        context.lineTo(cue.x + direction.x * guideDistance, cue.y + direction.y * guideDistance);
        context.stroke();
        context.restore();
      }

      const strikeX = cue.x + spin.x * BALL_RADIUS * .5;
      const strikeY = cue.y - spin.y * BALL_RADIUS * .5;
      const pullback = charging ? 5 + power * 125 : 0;
      const stickLength = 310;
      const stickTipX = strikeX - direction.x * pullback;
      const stickTipY = strikeY - direction.y * pullback;
      const stickStartX = stickTipX - direction.x * stickLength;
      const stickStartY = stickTipY - direction.y * stickLength;
      const cueStickGradient = context.createLinearGradient(stickStartX, stickStartY, stickTipX, stickTipY);
      cueStickGradient.addColorStop(0, "#52351e");
      cueStickGradient.addColorStop(.12, "#d5ad74");
      cueStickGradient.addColorStop(.82, "#e5d1a7");
      cueStickGradient.addColorStop(.93, "#7b5533");
      cueStickGradient.addColorStop(1, "#f5f0d8");
      context.strokeStyle = "rgba(0,0,0,.52)";
      context.lineWidth = 12;
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(stickStartX, stickStartY);
      context.lineTo(stickTipX, stickTipY);
      context.stroke();
      context.strokeStyle = cueStickGradient;
      context.lineWidth = 9;
      context.beginPath();
      context.moveTo(stickStartX, stickStartY);
      context.lineTo(stickTipX, stickTipY);
      context.stroke();
      const ferruleX = stickTipX - direction.x * 11;
      const ferruleY = stickTipY - direction.y * 11;
      context.strokeStyle = "#f4ecd3";
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(ferruleX, ferruleY);
      context.lineTo(stickTipX, stickTipY);
      context.stroke();
      context.fillStyle = "rgba(189,255,104,.95)";
      context.beginPath();
      context.arc(strikeX, strikeY, 2.3, 0, Math.PI * 2);
      context.fill();
    }
  }
}

function groupLabel(group) {
  return group === "solids" ? "SOLIDS" : group === "stripes" ? "STRIPES" : "OPEN TABLE";
}

function groupForBall(number) {
  return number >= 1 && number <= 7 ? "solids" : "stripes";
}

function remainingFor(match, group) {
  if (!group) return 7;
  return match.balls.filter((ball) => ball.number !== 0 && ball.number !== 8 && groupForBall(ball.number) === group).length;
}

function getCuePlacement(match, point) {
  const x = Math.max(FELT.left + BALL_RADIUS, Math.min(FELT.right - BALL_RADIUS, point.x));
  const y = Math.max(FELT.top + BALL_RADIUS, Math.min(FELT.bottom - BALL_RADIUS, point.y));
  const nearPocket = POCKETS.some((pocket) => Math.hypot(pocket.x - x, pocket.y - y) < 33);
  const overlapsBall = match.balls.some((ball) => ball.number !== 0 &&
    Math.hypot(ball.body.position.x - x, ball.body.position.y - y) < BALL_RADIUS * 2 + 2);
  return nearPocket || overlapsBall ? null : { x, y };
}

function DifficultySetup({ onBack, onStart }) {
  const [selected, setSelected] = useState(null);
  return (
    <main className="pool-screen pool-setup">
      <header className="pool-header">
        <button className="leisure-back" onClick={onBack} type="button"><ArrowLeft size={16} /> GAMES</button>
        <a className="leisure-wordmark" href="#pool-setup" onClick={(event) => event.preventDefault()}>ALO<span>.</span>DEV <small>/ 8-BALL</small></a>
        <span className="pool-header-status"><i /> AI CHALLENGE</span>
      </header>
      <section className="difficulty-content" id="pool-setup">
        <p className="pool-eyebrow">CHOOSE YOUR CHALLENGE / 01</p>
        <h1>How sharp is your <span>game?</span></h1>
        <p className="difficulty-description">Pick an AI opponent. Higher levels plan tighter pocket angles, tune power, and use cue spin.</p>
        <div className="difficulty-options">
          {DIFFICULTIES.map((difficulty, index) => (
            <button
              aria-pressed={selected === difficulty.id}
              className={`difficulty-card ${selected === difficulty.id ? "difficulty-card--selected" : ""}`}
              key={difficulty.id}
              onClick={() => setSelected(difficulty.id)}
              type="button"
            >
              <span className="difficulty-index">0{index + 1} / LEVEL</span>
              <strong>{difficulty.name}</strong>
              <span>{difficulty.description}</span>
            </button>
          ))}
        </div>
        <button className="difficulty-start" disabled={!selected} onClick={() => onStart(selected)} type="button">
          START MATCH <span aria-hidden="true">↗</span>
        </button>
        <p className="difficulty-note">LOCAL MATCH · NO SCORES OR MATCH DATA ARE SAVED</p>
      </section>
      <footer className="leisure-footer"><span>8-BALL POOL</span><span>SELECT A LEVEL TO CONTINUE</span></footer>
    </main>
  );
}

function PoolNotice({ notice, onPrimary, onSecondary, onReplay }) {
  if (!notice || notice.replaying) return null;
  const isExit = notice.kind === "leave" || notice.kind === "restart";
  const canReplay = notice.replayFrames?.length > 0;
  return (
    <div className="pool-notice-backdrop">
      <section aria-labelledby="pool-notice-title" aria-modal="true" className={`pool-notice pool-notice--${notice.kind}`} role="dialog">
        <button aria-label="Close notice" className="pool-notice-close" onClick={onSecondary} type="button"><X size={17} /></button>
        <p className="pool-notice-kicker">{notice.kind === "foul" ? "MATCH NOTICE / FOUL" : notice.kind === "result" ? "MATCH RESULT" : "MATCH CONTROL"}</p>
        <h2 id="pool-notice-title">{notice.title}</h2>
        <p className="pool-notice-message">{notice.message}</p>
        {notice.kind === "foul" && <p className="pool-notice-rule">Ball in hand is awarded to {notice.turn === 0 ? "you" : "the AI opponent"}.</p>}
        <div className="pool-notice-actions">
          {isExit ? (
            <>
              <button className="pool-notice-secondary" onClick={onSecondary} type="button">{notice.kind === "leave" ? "KEEP PLAYING" : "CANCEL"}</button>
              <button className="pool-notice-primary pool-notice-primary--danger" onClick={onPrimary} type="button">{notice.kind === "leave" ? "LEAVE MATCH" : "START NEW RACK"}</button>
            </>
          ) : canReplay ? (
            <>
              <button className="pool-notice-secondary" onClick={onPrimary} type="button">SKIP REPLAY</button>
              <button className="pool-notice-primary" onClick={onReplay} type="button">WATCH REPLAY <span>↗</span></button>
            </>
          ) : (
            <button className="pool-notice-primary" onClick={onPrimary} type="button">CONTINUE <span>↗</span></button>
          )}
        </div>
      </section>
    </div>
  );
}

function EightBallPoolMatch({ onBack, onRestart, difficulty }) {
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

  const performShot = useCallback((angle, strength, spin = { x: 0, y: 0 }) => {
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
      frames: [],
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
    if (!current || current.turn !== 1 || current.winner || current.shotActive || current.pausedForNotice) return;
    const cue = current.balls.find((ball) => ball.number === 0);
    if (!cue) return;
    if (current.ballInHand) {
      let position = null;
      for (let x = 140; x <= 860 && !position; x += 38) {
        for (let y = 110; y <= 410 && !position; y += 38) {
          const clearOfBalls = current.balls.every((ball) => ball.number === 0 ||
            Math.hypot(ball.body.position.x - x, ball.body.position.y - y) > BALL_RADIUS * 2 + 3);
          const clearOfPockets = POCKETS.every((pocket) => Math.hypot(pocket.x - x, pocket.y - y) > 33);
          if (clearOfBalls && clearOfPockets) position = [x, y];
        }
      }
      if (position) {
        Body.setPosition(cue.body, { x: position[0], y: position[1] });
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
    const wrongFirstHit = shot.firstHit !== null && ownGroup &&
      (shot.startingGroupCount > 0 ? groupForBall(shot.firstHit) !== ownGroup : shot.firstHit !== 8);
    const noContact = shot.firstHit === null;
    const noRailOrPocket = !shot.railContact && shot.pocketed.length === 0;
    const foulReason = shot.scratch ? "Scratch — ball in hand." :
      noContact ? "No ball contacted — ball in hand." :
        wrongFirstHit ? "Wrong group hit first — ball in hand." :
          noRailOrPocket ? "No ball reached a rail — ball in hand." : "";
    const foul = Boolean(foulReason);
    match.pocketed.push(...shot.pocketed);

    if (eightPocketed) {
      const won = !foul && ownGroup && shot.startingGroupCount === 0;
      match.winner = won ? player : 1 - player;
      match.shotActive = false;
      match.ballInHand = false;
      match.pausedForNotice = true;
      publish({
        shotActive: false,
        ballInHand: false,
        winner: match.winner,
        pocketed: [...match.pocketed],
        message: won ? (player === 0 ? "You cleared the table. Game won!" : "The AI cleared the table. Better luck next rack.") : "The 8-ball went down too early or on a foul — game over.",
        aiComment: won ? "Brilliant finish. That's the rack." : "That 8-ball ended the match.",
        foul: won ? "" : "ILLEGAL 8-BALL"
      });
      match.shot = null;
      setNotice((current) => current?.kind === "leave" || current?.kind === "restart" ? current : ({
        kind: "result",
        title: won ? (player === 0 ? "VICTORY" : "AI VICTORY") : "MATCH OVER",
        message: won ? (player === 0 ? "You cleared your group and legally pocketed the 8-ball." : "The AI cleared its group and legally pocketed the 8-ball.") : "The 8-ball was pocketed before the table was cleared or on a foul.",
        replayFrames: shot.frames,
        turn: match.turn
      }));
      return;
    }

    if (!foul && !ownGroup) {
      const firstGroupBall = shot.pocketed.find((number) => number !== 8);
      if (firstGroupBall) {
        const group = groupForBall(firstGroupBall);
        match.groups[player] = group;
        match.groups[1 - player] = group === "solids" ? "stripes" : "solids";
      }
    }

    if (foul) {
      match.turn = 1 - player;
      match.ballInHand = true;
    } else {
      match.ballInHand = false;
      const assignedGroup = match.groups[player];
      const sankOwnBall = shot.pocketed.some((number) => number !== 8 && assignedGroup && groupForBall(number) === assignedGroup);
      if (!sankOwnBall) match.turn = 1 - player;
    }
    match.shotActive = false;
    match.shot = null;
    match.pausedForNotice = foul;
    const aiComment = player === 0
      ? foul ? "I'll take ball in hand. Let me see what opens up." : match.turn === 0 ? "Nice pocket. You're putting me under pressure." : "My turn. I'm looking for a clean line."
      : foul ? "That one slipped. You have ball in hand." : match.turn === 1 ? "Found one. I'll keep the table moving." : "Couldn't sink one. Your table now.";
    publish({
      turn: match.turn,
      groups: [...match.groups],
      shotActive: false,
      ballInHand: match.ballInHand,
      pocketed: [...match.pocketed],
      foul: foul ? "FOUL" : "",
      message: foul ? foulReason : match.turn === player ? "Pocketed! Take another shot." :
        match.turn === 0 ? "Your turn." : "Your opponent is up.",
      aiComment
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

  const startReplay = () => {
    if (!notice?.replayFrames?.length) return;
    replayRef.current = { frames: notice.replayFrames, index: 0, ticks: 0 };
    setReplayActive(true);
    setNotice((current) => current ? { ...current, replaying: true } : current);
  };

  const skipReplay = () => {
    replayRef.current = null;
    setReplayActive(false);
    setNotice((current) => current ? { ...current, replaying: false, replayFrames: null } : null);
  };

  const resumeMatch = () => {
    const match = matchRef.current;
    if (match) {
      match.pausedForNotice = false;
      if (match.turn === 1 && !match.winner) scheduleAiTurn();
    }
  };

  const handleNoticePrimary = () => {
    if (notice?.kind === "leave") {
      setNotice(null);
      onBack();
      return;
    }
    if (notice?.kind === "restart") {
      setNotice(null);
      onRestart();
      return;
    }
    resumeMatch();
    setNotice(null);
  };

  const handleNoticeSecondary = () => {
    if (notice?.kind === "leave" || notice?.kind === "restart") {
      resumeMatch();
      setNotice(null);
      return;
    }
    handleNoticePrimary();
  };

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
            match.shot.frames.push(match.balls.map((ball) => ({
              number: ball.number,
              x: ball.body.position.x,
              y: ball.body.position.y,
              angle: ball.body.angle
            })));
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
        if (context) drawTable(
          context,
          match,
          aimRef.current,
          chargeRef.current?.power ?? powerRef.current,
          match.ballInHand,
          replayFrame,
          match.turn === 1 ? aiSpinRef.current : spinRef.current,
          draggingCueRef.current ? pointerRef.current : null,
          placementValid,
          Boolean(chargeRef.current)
        );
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
    aimRef.current = Math.atan2(
      point.y - (match.balls.find((ball) => ball.number === 0)?.body.position.y ?? point.y),
      point.x - (match.balls.find((ball) => ball.number === 0)?.body.position.x ?? point.x)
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

    const point = canvasPosition(event);
    const position = getCuePlacement(match, point);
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

  const leaveGame = () => {
    const match = matchRef.current;
    if (match && !match.winner && match.hasStarted) {
      match.pausedForNotice = true;
      setNotice({ kind: "leave", title: "LEAVE THIS MATCH?", message: "Your match progress will be lost. Nothing is saved when you leave." });
      return;
    }
    onBack();
  };

  const restart = () => {
    const match = matchRef.current;
    if (match && match.hasStarted && !match.winner) {
      match.pausedForNotice = true;
      setNotice({ kind: "restart", title: "START A NEW RACK?", message: "Your current match progress will be lost." });
      return;
    }
    onRestart();
  };

  useEffect(() => {
    const handleBeforeUnload = (event) => {
      const match = matchRef.current;
      if (match && !match.winner && match.hasStarted) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const ballCount = matchRef.current?.balls.length ?? 16;
  const activeSpin = ui.turn === 1 ? aiSpin : { x: spinX, y: spinY };
  const spinLocked = ui.turn !== 0 || ui.shotActive || ui.ballInHand || ui.winner !== null || Boolean(notice) || replayActive || chargingShot;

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
            <div className="pool-title-actions">
              <aside aria-label="Shot controls" className="pool-controls">
                <div className="control-panel-title"><span>SHOT CONTROLS</span><span>01 — 03</span></div>
                <div className="spin-control">
                  <div className="control-label">
                    <span>CUE CONTACT</span>
                    <span className="pool-spin-tools">
                      <span className="spin-state">{ui.turn === 1 ? "NOVA'S AIM" : spinX || spinY ? "ENGLISH ON" : "CENTER"}</span>
                      <button aria-describedby="pool-spin-tooltip" aria-label="Spin control information" className="pool-info" type="button">
                        <Info size={12} />
                        <span className="pool-info-tooltip" id="pool-spin-tooltip" role="tooltip">Drag the point around the cue ball: left/right applies side spin, while up/down sets follow or backspin. Spin nudges the cue and changes the cue-ball path after contact. NOVA selects its own point each turn.</span>
                      </button>
                    </span>
                  </div>
                  <div
                    aria-label={ui.turn === 1 ? "NOVA's selected cue-ball contact point" : "Cue-ball contact point. Drag to apply side, top, or back spin. Use arrow keys to adjust."}
                    aria-disabled={spinLocked}
                    className={`spin-pad ${spinLocked ? "spin-pad--disabled" : ""}`}
                    onKeyDown={handleSpinKeyDown}
                    onPointerCancel={handleSpinPointerUp}
                    onPointerDown={handleSpinPointerDown}
                    onPointerMove={handleSpinPointerMove}
                    onPointerUp={handleSpinPointerUp}
                    role="application"
                    tabIndex={0}
                  >
                    <span className="spin-pad-cross spin-pad-cross--horizontal" /><span className="spin-pad-cross spin-pad-cross--vertical" />
                    <span className="spin-pad-dot" style={{ left: `${50 + activeSpin.x * 35}%`, top: `${50 - activeSpin.y * 35}%` }} />
                  </div>
                  <span className="spin-slider-label">{ui.turn === 1 ? "AI SELECTS ITS OWN SPIN" : "DRAG THE POINT ON THE BALL"}</span>
                </div>
                <div className="pool-difficulty-meta"><span>AI DIFFICULTY</span><strong>{difficulty.name.toUpperCase()}</strong></div>
                <div className="pool-match-meta"><span>OBJECT BALLS</span><strong>{Math.max(0, ballCount - 1)} / 15</strong></div>
              </aside>
              <button className="pool-icon-button" onClick={restart} type="button" aria-label="Restart match"><RotateCcw size={17} /></button>
            </div>
          </div>
          <div className="pool-scoreboard">
            <div className={`pool-player ${ui.turn === 0 && !ui.winner ? "pool-player--active" : ""}`}>
              <span className="pool-player-dot" />
              <div><small>PLAYER 01</small><strong>You</strong><span className={`pool-group-badge ${ui.groups[0] ? `pool-group-badge--${ui.groups[0]}` : ""}`}>{groupLabel(ui.groups[0])} · {Math.max(0, remainingFor(matchRef.current || { balls: [] }, ui.groups[0]))} LEFT</span></div>
            </div>
            <div className="pool-vs">VS</div>
            <div className={`pool-player pool-player--ai ${ui.turn === 1 && !ui.winner ? "pool-player--active" : ""}`}>
              <div><small>AI OPPONENT · {difficulty.name.toUpperCase()}</small><strong>NOVA</strong><span className={`pool-group-badge ${ui.groups[1] ? `pool-group-badge--${ui.groups[1]}` : ""}`}>{groupLabel(ui.groups[1])} · {Math.max(0, remainingFor(matchRef.current || { balls: [] }, ui.groups[1]))} LEFT</span></div>
              <span className="pool-player-dot" />
            </div>
          </div>
          <div aria-atomic="true" aria-live="polite" className="pool-ai-comment">
            <span className="pool-ai-comment-label"><i /> NOVA / TABLE TALK</span>
            <p>{ui.aiComment}</p>
          </div>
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
              role="img"
              width={WIDTH}
            />
            <div aria-label={`Shot power ${power}%`} aria-valuemax="100" aria-valuemin="0" aria-valuenow={power} className={`pool-power-meter ${chargingShot ? "pool-power-meter--charging" : ""}`} role="meter">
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
          <div className="pool-return">
            <div className="pool-return-label"><span>POCKET RETURN</span><span>{ui.pocketed.length} / 15</span></div>
            <div aria-label={`${ui.pocketed.length} pocketed balls`} className="pool-return-pipe">
              {ui.pocketed.length === 0 ? <span className="pool-return-empty">POCKETED BALLS WILL COLLECT HERE</span> : ui.pocketed.map((number, index) => (
                <span
                  aria-label={`${number} ball${number > 8 ? ", stripe" : number === 8 ? ", eight ball" : ", solid"}`}
                  className={`pool-return-ball ${number > 8 ? "pool-return-ball--stripe" : ""}`}
                  key={`${number}-${index}`}
                  style={{ "--return-ball-color": BALL_COLORS[number] }}
                  title={`${number}${number > 8 ? " stripe" : number === 8 ? " eight ball" : " solid"}`}
                >{number}</span>
              ))}
            </div>
          </div>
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
      <footer className="leisure-footer"><span>NO MATCH DATA IS SAVED</span><span>GAME IN PROGRESS? LEAVING WILL LOSE YOUR MATCH</span></footer>
      <PoolNotice
        notice={notice}
        onPrimary={handleNoticePrimary}
        onReplay={startReplay}
        onSecondary={handleNoticeSecondary}
      />
    </main>
  );
}

export default function EightBallPool({ onBack }) {
  const [difficultyId, setDifficultyId] = useState(null);
  if (!difficultyId) {
    return <DifficultySetup onBack={onBack} onStart={setDifficultyId} />;
  }
  const difficulty = DIFFICULTIES.find((level) => level.id === difficultyId);
  return (
    <EightBallPoolMatch
      difficulty={difficulty}
      key={difficultyId}
      onBack={onBack}
      onRestart={() => setDifficultyId(null)}
    />
  );
}
