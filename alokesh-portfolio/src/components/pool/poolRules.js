import { groupForBall } from "./poolGame.js";

export function getFoulReason(shot, ownGroup) {
  if (shot.scratch) return "Scratch — ball in hand.";
  if (shot.firstHit === null) return "No ball contacted — ball in hand.";
  if (ownGroup && shot.startingGroupCount > 0 && groupForBall(shot.firstHit) !== ownGroup) {
    return "Wrong group hit first — ball in hand.";
  }
  if (ownGroup && shot.startingGroupCount === 0 && shot.firstHit !== 8) {
    return "Wrong group hit first — ball in hand.";
  }
  if (!shot.railContact && shot.pocketed.length === 0) return "No ball reached a rail — ball in hand.";
  return "";
}

export function getEightBallResult(player, ownGroup, shot, foul) {
  const won = !foul && Boolean(ownGroup) && shot.startingGroupCount === 0;
  const winner = won ? player : 1 - player;
  let title = "MATCH OVER";
  let message = "The 8-ball was pocketed before the table was cleared or on a foul.";
  let playerMessage = "The 8-ball went down too early or on a foul — game over.";
  let aiComment = "That 8-ball ended the match.";

  if (won && player === 0) {
    title = "VICTORY";
    message = "You cleared your group and legally pocketed the 8-ball.";
    playerMessage = "You cleared the table. Game won!";
    aiComment = "Brilliant finish. That's the rack.";
  } else if (won) {
    title = "AI VICTORY";
    message = "The AI cleared its group and legally pocketed the 8-ball.";
    playerMessage = "The AI cleared the table. Better luck next rack.";
    aiComment = "Brilliant finish. That's the rack.";
  }
  return { won, winner, title, message, playerMessage, aiComment };
}

export function assignGroupsAfterPocket(match, shot, player, ownGroup) {
  if (ownGroup) return;
  const firstGroupBall = shot.pocketed.find((number) => number !== 8);
  if (!firstGroupBall) return;
  const group = groupForBall(firstGroupBall);
  match.groups[player] = group;
  match.groups[1 - player] = group === "solids" ? "stripes" : "solids";
}

export function updateTurnAfterShot(match, player, foul) {
  if (foul) {
    match.turn = 1 - player;
    match.ballInHand = true;
    return;
  }
  match.ballInHand = false;
  const assignedGroup = match.groups[player];
  const sankOwnBall = match.shot.pocketed.some((number) =>
    number !== 8 && assignedGroup && groupForBall(number) === assignedGroup);
  if (!sankOwnBall) match.turn = 1 - player;
}

export function getAiComment(player, turn, foul) {
  if (player === 0) {
    if (foul) return "I'll take ball in hand. Let me see what opens up.";
    return turn === 0 ? "Nice pocket. You're putting me under pressure." : "My turn. I'm looking for a clean line.";
  }
  if (foul) return "That one slipped. You have ball in hand.";
  return turn === 1 ? "Found one. I'll keep the table moving." : "Couldn't sink one. Your table now.";
}

export function getTurnMessage(match, player, foul, foulReason) {
  if (foul) return foulReason;
  if (match.turn === player) return "Pocketed! Take another shot.";
  return match.turn === 0 ? "Your turn." : "Your opponent is up.";
}
