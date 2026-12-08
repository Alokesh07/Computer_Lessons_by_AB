import { BALL_COLORS, BALL_RADIUS, FELT, HEIGHT, POCKETS, WIDTH, nearestBallDistance, rayBoardDistance, rayCircleDistance } from "./poolGame.js";

export function drawPoolTable(context, match, options) {
  const { aimAngle, power, ballInHand, replayFrame, spin, handPreview, placementValid, charging } = options;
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

