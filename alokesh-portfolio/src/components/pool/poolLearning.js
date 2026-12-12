function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

export function getAdaptiveAiDifficulty(difficulty, training) {
  const aiShots = Math.max(0, Number(training?.novaShots) || 0);
  if (aiShots < 3) return difficulty;

  const maturity = Math.min(1, aiShots / 24);
  const aiSuccessRate = clamp(Number(training.novaSuccessRate) || 0, 0, 1);
  const playerSuccessRate = clamp(Number(training.playerSuccessRate) || 0, 0, 1);
  const pressure = Math.max(0, playerSuccessRate - 0.25) * 0.3;
  const accuracyMultiplier = clamp(
    1 - maturity * ((aiSuccessRate - 0.45) * 0.55 + pressure),
    0.65,
    1.25
  );
  const variationMultiplier = clamp(1 - maturity * (aiSuccessRate - 0.4) * 0.28, 0.75, 1.2);
  return {
    ...difficulty,
    accuracy: clamp(difficulty.accuracy * accuracyMultiplier, 0.004, 0.3),
    powerVariation: clamp(difficulty.powerVariation * variationMultiplier, 0.02, 0.5)
  };
}

export function getRecommendedAiPower(plan, training) {
  const baseline = clamp(0.34 + plan.distance / 1900 + plan.pocketDistance / 3500, 0.22, 0.95);
  const range = plan.distance < 260 ? "short" : plan.distance < 560 ? "medium" : "long";
  const practice = training?.aiPowerByRange?.[range];
  if (!practice || practice.successes < 2 || !Number.isFinite(practice.meanSuccessfulPower)) {
    return baseline;
  }
  const confidence = Math.min(0.65, practice.successes / 8);
  return clamp(
    baseline * (1 - confidence) + practice.meanSuccessfulPower * confidence,
    0.22,
    0.95
  );
}

export function createShotTrainingRecord(shot, player, foulReason) {
  const frames = Array.isArray(shot.frames) ? shot.frames : [];
  const stride = Math.max(1, Math.ceil(frames.length / 8));
  const trajectory = frames
    .filter((_, index) => index % stride === 0)
    .slice(0, 8)
    .map((frame) => frame.map((ball) => [
      ball.number,
      Math.round(ball.x * 2),
      Math.round(ball.y * 2),
      Math.round(ball.angle * 100)
    ]));
  return {
    actor: player === 1 ? "nova" : "player",
    angle: shot.angle,
    power: shot.power,
    spinX: shot.spin.x,
    spinY: shot.spin.y,
    distance: shot.distance,
    pocketDistance: shot.pocketDistance,
    firstHit: shot.firstHit,
    pocketed: [...shot.pocketed],
    foul: foulReason,
    trajectory
  };
}
