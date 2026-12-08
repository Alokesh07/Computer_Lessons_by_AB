import Matter from "matter-js";

export const WIDTH = 1000;
export const HEIGHT = 520;
export const BALL_RADIUS = 13;
export const MAX_MATCH_REPLAY_FRAMES = 12000;
export const FELT = { left: 70, right: 930, top: 70, bottom: 450 };
export const POCKETS = [
  { x: 70, y: 70 }, { x: 500, y: 70 }, { x: 930, y: 70 },
  { x: 70, y: 450 }, { x: 500, y: 450 }, { x: 930, y: 450 }
];
export const BALL_COLORS = {
  1: "#f5d431", 2: "#2871cf", 3: "#d74439", 4: "#7a4aa2", 5: "#ec812b", 6: "#389452", 7: "#8f2637",
  8: "#17191d", 9: "#f5d431", 10: "#2871cf", 11: "#d74439", 12: "#7a4aa2", 13: "#ec812b", 14: "#389452", 15: "#8f2637"
};
export const DIFFICULTIES = [
  { id: "beginner", name: "Beginner", description: "Relaxed pace, forgiving aim.", accuracy: 0.2, powerVariation: 0.28, spin: 0.12 },
  { id: "intermediate", name: "Intermediate", description: "A steadier aim and smarter shot choices.", accuracy: 0.09, powerVariation: 0.19, spin: 0.3 },
  { id: "hardcore", name: "Hardcore", description: "Tighter angles, stronger position play.", accuracy: 0.045, powerVariation: 0.12, spin: 0.58 },
  { id: "expert", name: "Expert", description: "Precise pocket planning with confident English.", accuracy: 0.015, powerVariation: 0.07, spin: 0.82 }
];

const { Bodies, World } = Matter;

export function createTable(engine) {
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

export function createBall(number, x, y) {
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

export function createRack(engine) {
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

export function groupForBall(number) {
  return number >= 1 && number <= 7 ? "solids" : "stripes";
}

export function groupLabel(group) {
  if (group === "solids") return "SOLIDS";
  if (group === "stripes") return "STRIPES";
  return "OPEN TABLE";
}

export function remainingFor(match, group) {
  if (!group) return 7;
  return match.balls.filter((ball) => ball.number !== 0 && ball.number !== 8 && groupForBall(ball.number) === group).length;
}

function getAiTargets(match) {
  const group = match.groups[1];
  const groupCleared = group && remainingFor(match, group) === 0;
  const targets = match.balls.filter((ball) => ball.number > 0 && ball.number !== 8 &&
    (!group || (!groupCleared && groupForBall(ball.number) === group)));
  if (groupCleared) {
    const eight = match.balls.find((ball) => ball.number === 8);
    if (eight) targets.push(eight);
  }
  return targets;
}

function getBeginnerPlan(targets, cuePosition) {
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

function getPocketPlan(targets, cuePosition) {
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

export function planAiShot(match, difficulty) {
  const cue = match.balls.find((ball) => ball.number === 0);
  if (!cue) return null;
  const targets = getAiTargets(match);
  if (!targets.length) return null;
  if (difficulty.id === "beginner") return getBeginnerPlan(targets, cue.body.position);
  return getPocketPlan(targets, cue.body.position);
}

export function rayCircleDistance(origin, direction, center, radius) {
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

export function rayBoardDistance(origin, direction) {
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

export function nearestBallDistance(origin, direction, balls, excludedNumbers, maxDistance) {
  let distance = maxDistance;
  for (const ball of balls) {
    if (excludedNumbers.includes(ball.number)) continue;
    const candidate = rayCircleDistance(origin, direction, ball.body.position, BALL_RADIUS * 2);
    if (candidate !== null && candidate < distance) distance = candidate;
  }
  return distance;
}

export function snapshotBalls(balls) {
  return balls.map((ball) => ({
    number: ball.number,
    x: ball.body.position.x,
    y: ball.body.position.y,
    angle: ball.body.angle
  }));
}

export function recordShotReplay(match, shot) {
  shot.frames.push(snapshotBalls(match.balls));
  match.fullReplayFrames.push(...shot.frames);
  if (match.fullReplayFrames.length > MAX_MATCH_REPLAY_FRAMES) {
    match.fullReplayFrames.splice(0, match.fullReplayFrames.length - MAX_MATCH_REPLAY_FRAMES);
  }
}

export function getCuePlacement(match, point) {
  const x = Math.max(FELT.left + BALL_RADIUS, Math.min(FELT.right - BALL_RADIUS, point.x));
  const y = Math.max(FELT.top + BALL_RADIUS, Math.min(FELT.bottom - BALL_RADIUS, point.y));
  const nearPocket = POCKETS.some((pocket) => Math.hypot(pocket.x - x, pocket.y - y) < 33);
  const overlapsBall = match.balls.some((ball) => ball.number !== 0 &&
    Math.hypot(ball.body.position.x - x, ball.body.position.y - y) < BALL_RADIUS * 2 + 2);
  return nearPocket || overlapsBall ? null : { x, y };
}

export function findAiCuePlacement(match) {
  for (let x = 140; x <= 860; x += 38) {
    for (let y = 110; y <= 410; y += 38) {
      const clearOfBalls = match.balls.every((ball) => ball.number === 0 ||
        Math.hypot(ball.body.position.x - x, ball.body.position.y - y) > BALL_RADIUS * 2 + 3);
      const clearOfPockets = POCKETS.every((pocket) => Math.hypot(pocket.x - x, pocket.y - y) > 33);
      if (clearOfBalls && clearOfPockets) return { x, y };
    }
  }
  return null;
}
