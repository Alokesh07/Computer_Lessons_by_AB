import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const maximumMatches = 100;
const maximumShotsPerMatch = 80;
const difficultyIds = new Set(["beginner", "intermediate", "hardcore", "expert"]);
const distanceRanges = ["short", "medium", "long"];

export class PoolMatchValidationError extends Error {}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function numberOrNull(value, minimum, maximum) {
  return typeof value === "number" && Number.isFinite(value)
    ? clamp(value, minimum, maximum)
    : null;
}

function normalizeTrajectory(trajectory) {
  if (trajectory === undefined) return [];
  if (!Array.isArray(trajectory) || trajectory.length > 8) {
    throw new PoolMatchValidationError("Match recording contains too many trajectory frames.");
  }
  return trajectory.map((frame) => {
    if (!Array.isArray(frame) || frame.length > 16) {
      throw new PoolMatchValidationError("Match recording contains an invalid trajectory frame.");
    }
    return frame.map((ball) => {
      if (
        !Array.isArray(ball) || ball.length !== 4 ||
        !Number.isInteger(ball[0]) || ball[0] < 0 || ball[0] > 15 ||
        !Number.isInteger(ball[1]) || ball[1] < -1000 || ball[1] > 3000 ||
        !Number.isInteger(ball[2]) || ball[2] < -1000 || ball[2] > 3000 ||
        !Number.isInteger(ball[3]) || ball[3] < -700 || ball[3] > 700
      ) {
        throw new PoolMatchValidationError("Match recording contains invalid ball trajectory data.");
      }
      return [...ball];
    });
  });
}

function normalizeShot(shot) {
  if (!shot || typeof shot !== "object") return null;
  const power = numberOrNull(shot.power, 0, 1);
  const angle = numberOrNull(shot.angle, -Math.PI, Math.PI);
  const spinX = numberOrNull(shot.spinX, -1, 1);
  const spinY = numberOrNull(shot.spinY, -1, 1);
  const distance = numberOrNull(shot.distance, 0, 2000);
  const pocketDistance = numberOrNull(shot.pocketDistance, 0, 2000);
  const validFirstHit = shot.firstHit === null ||
    (Number.isInteger(shot.firstHit) && shot.firstHit >= 0 && shot.firstHit <= 15);
  if (
    power === null || angle === null || spinX === null || spinY === null ||
    distance === null || pocketDistance === null || !validFirstHit ||
    !["player", "nova"].includes(shot.actor) ||
    !Array.isArray(shot.pocketed) || !shot.pocketed.every((number) =>
      Number.isInteger(number) && number >= 0 && number <= 15
    ) || typeof shot.foul !== "string"
  ) return null;
  const pocketed = [...new Set(shot.pocketed)].slice(0, 16);
  return {
    actor: shot.actor,
    angle,
    power,
    spinX,
    spinY,
    distance,
    pocketDistance,
    firstHit: shot.firstHit,
    pocketed,
    foul: shot.foul.slice(0, 140),
    success: pocketed.length > 0 && !shot.foul,
    trajectory: normalizeTrajectory(shot.trajectory)
  };
}

function normalizeMatch(match) {
  if (!match || typeof match !== "object") throw new PoolMatchValidationError("Match recording must be an object.");
  if (typeof match.matchId !== "string" || !/^[\w-]{1,80}$/.test(match.matchId)) {
    throw new PoolMatchValidationError("Match recording has an invalid ID.");
  }
  if (!difficultyIds.has(match.difficulty)) throw new PoolMatchValidationError("Match recording has an invalid difficulty.");
  if (!["player", "nova"].includes(match.winner)) throw new PoolMatchValidationError("Match recording has an invalid winner.");
  if (!Array.isArray(match.shots) || match.shots.length === 0 || match.shots.length > maximumShotsPerMatch) {
    throw new PoolMatchValidationError(`Match recording must contain between 1 and ${maximumShotsPerMatch} shots.`);
  }
  const shots = match.shots.map(normalizeShot);
  if (shots.some((shot) => shot === null)) throw new PoolMatchValidationError("Match recording contains an invalid shot.");
  return {
    matchId: match.matchId,
    difficulty: match.difficulty,
    winner: match.winner,
    createdAt: new Date().toISOString(),
    shots
  };
}

function distanceRange(distance) {
  if (distance < 260) return "short";
  if (distance < 560) return "medium";
  return "long";
}

function createTrainingProfile(matches) {
  const profile = {
    matchCount: matches.length,
    playerShots: 0,
    playerSuccessRate: 0,
    playerFoulRate: 0,
    novaShots: 0,
    novaSuccessRate: 0,
    aiPowerByRange: Object.fromEntries(distanceRanges.map((range) => [range, {
      attempts: 0,
      successes: 0,
      meanSuccessfulPower: null
    }]))
  };
  let playerSuccesses = 0;
  let playerFouls = 0;
  let novaSuccesses = 0;
  const successfulPowerTotals = Object.fromEntries(distanceRanges.map((range) => [range, 0]));

  for (const match of matches) {
    for (const shot of match.shots) {
      if (shot.actor === "player") {
        profile.playerShots += 1;
        if (shot.success) playerSuccesses += 1;
        if (shot.foul) playerFouls += 1;
        continue;
      }

      profile.novaShots += 1;
      if (shot.success) novaSuccesses += 1;
      const range = distanceRange(shot.distance);
      const model = profile.aiPowerByRange[range];
      model.attempts += 1;
      if (shot.success) {
        model.successes += 1;
        successfulPowerTotals[range] += shot.power;
      }
    }
  }

  if (profile.playerShots) {
    profile.playerSuccessRate = playerSuccesses / profile.playerShots;
    profile.playerFoulRate = playerFouls / profile.playerShots;
  }
  if (profile.novaShots) profile.novaSuccessRate = novaSuccesses / profile.novaShots;
  for (const range of distanceRanges) {
    const model = profile.aiPowerByRange[range];
    if (model.successes) model.meanSuccessfulPower = successfulPowerTotals[range] / model.successes;
  }
  return profile;
}

export function createPoolMatchMemory(root) {
  const storageDirectory = path.join(root, ".local-data");
  const storagePath = path.join(storageDirectory, "pool-match-history.json");
  let records = null;
  let writeQueue = Promise.resolve();

  async function loadRecords() {
    if (records) return records;
    try {
      const content = await readFile(storagePath, "utf8");
      const parsed = JSON.parse(content);
      if (!Array.isArray(parsed)) throw new Error("Pool match history has an invalid format.");
      records = parsed.slice(-maximumMatches);
    } catch (error) {
      if (error?.code === "ENOENT") {
        records = [];
      } else {
        throw error;
      }
    }
    return records;
  }

  async function persistRecords(nextRecords) {
    await mkdir(storageDirectory, { recursive: true });
    const temporaryPath = `${storagePath}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporaryPath, JSON.stringify(nextRecords), { encoding: "utf8", flag: "wx" });
      await rename(temporaryPath, storagePath);
    } catch (error) {
      await rm(temporaryPath, { force: true });
      throw error;
    }
  }

  async function getTrainingProfile() {
    await writeQueue;
    return createTrainingProfile(await loadRecords());
  }

  function recordMatch(input) {
    const operation = writeQueue.then(async () => {
      const match = normalizeMatch(input);
      const current = await loadRecords();
      if (current.some((record) => record.matchId === match.matchId)) {
        return createTrainingProfile(current);
      }
      const next = [...current, match].slice(-maximumMatches);
      await persistRecords(next);
      records = next;
      return createTrainingProfile(next);
    });
    writeQueue = operation.then(() => undefined, () => undefined);
    return operation;
  }

  return { getTrainingProfile, recordMatch };
}

export { createTrainingProfile, normalizeMatch };
