import { useEffect } from "react";

export default function usePoolNotices({
  matchRef,
  notice,
  onBack,
  onPlayAgain,
  onRestart,
  replayRef,
  scheduleAiTurn,
  setNotice,
  setReplayActive
}) {
  const startReplay = (frames = notice?.replayFrames) => {
    if (!frames?.length) return;
    replayRef.current = { frames, index: 0, ticks: 0 };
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
    if (!match) return;
    match.pausedForNotice = false;
    if (match.turn === 1 && !match.winner) scheduleAiTurn();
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

  const leaveGame = () => {
    const match = matchRef.current;
    if (match && !match.winner && match.hasStarted) {
      match.pausedForNotice = true;
      setNotice({ kind: "leave", title: "LEAVE THIS MATCH?", message: "Your match progress will be lost. Nothing is saved when you leave." });
      return;
    }
    onBack();
  };

  const restartMatch = () => {
    const match = matchRef.current;
    if (match?.hasStarted && !match.winner) {
      match.pausedForNotice = true;
      setNotice({ kind: "restart", title: "START A NEW RACK?", message: "Your current match progress will be lost." });
      return;
    }
    onRestart();
  };

  const playAgain = () => {
    setNotice(null);
    onPlayAgain();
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

  return {
    startReplay,
    skipReplay,
    handleNoticePrimary,
    handleNoticeSecondary,
    leaveGame,
    restartMatch,
    playAgain
  };
}
