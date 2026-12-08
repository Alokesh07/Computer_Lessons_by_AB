import { useEffect, useRef, useState } from "react";
import { ArrowLeft, X } from "lucide-react";

export function DifficultySetup({ difficulties, onBack, onStart, trainingLoading, trainingError }) {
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
          {difficulties.map((difficulty, index) => (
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
        <button className="difficulty-start" disabled={!selected || trainingLoading} onClick={() => onStart(selected)} type="button">
          START MATCH <span aria-hidden="true">↗</span>
        </button>
        <p className="difficulty-note">LOCAL MATCH · COMPLETED SHOTS TRAIN NOVA ON THIS DEVICE</p>
        {trainingError && <p className="pool-training-error" role="status">{trainingError}</p>}
      </section>
      <footer className="leisure-footer"><span>8-BALL POOL</span><span>SELECT A LEVEL TO CONTINUE</span></footer>
    </main>
  );
}

function ConfettiShower() {
  const colors = ["#bdff68", "#ffd166", "#6ee7d8", "#ff7b72", "#b89bff", "#fff4d6"];
  return (
    <div aria-hidden="true" className="pool-confetti">
      {Array.from({ length: 72 }, (_, index) => (
        <i
          key={index}
          style={{
            left: `${(index * 47) % 100}%`,
            animationDelay: `${(index % 16) * .12}s`,
            animationDuration: `${3.2 + (index % 7) * .28}s`,
            backgroundColor: colors[index % colors.length],
            "--confetti-drift": `${((index % 9) - 4) * 18}px`,
            "--confetti-spin": `${(index % 2 ? 1 : -1) * (480 + (index % 6) * 110)}deg`
          }}
        />
      ))}
    </div>
  );
}

function NoticeActions({ notice, onPrimary, onSecondary, onReplay, onPlayAgain, onDashboard }) {
  const isExit = notice.kind === "leave" || notice.kind === "restart";
  if (isExit) {
    return (
      <>
        <button className="pool-notice-secondary" onClick={onSecondary} type="button">{notice.kind === "leave" ? "KEEP PLAYING" : "CANCEL"}</button>
        <button className="pool-notice-primary pool-notice-primary--danger" onClick={onPrimary} type="button">{notice.kind === "leave" ? "LEAVE MATCH" : "START NEW RACK"}</button>
      </>
    );
  }
  if (notice.kind === "result") {
    return (
      <>
        <button className="pool-notice-primary" onClick={onPlayAgain} type="button">PLAY AGAIN <span>↗</span></button>
        <button className="pool-notice-secondary" onClick={onDashboard} type="button">DASHBOARD</button>
      </>
    );
  }
  if (notice.replayFrames?.length) {
    return (
      <>
        <button className="pool-notice-secondary" onClick={onPrimary} type="button">SKIP REPLAY</button>
        <button className="pool-notice-primary" onClick={onReplay} type="button">WATCH REPLAY <span>↗</span></button>
      </>
    );
  }
  return <button className="pool-notice-primary" onClick={onPrimary} type="button">CONTINUE <span>↗</span></button>;
}

function noticeKicker(kind) {
  if (kind === "foul") return "MATCH NOTICE / FOUL";
  if (kind === "result") return "MATCH RESULT";
  return "MATCH CONTROL";
}

export function PoolNotice({ notice, onPrimary, onSecondary, onReplay, onPlayAgain, onDashboard }) {
  const dialogRef = useRef(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !notice || notice.replaying) return undefined;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [notice]);

  if (!notice || notice.replaying) return null;
  const isResult = notice.kind === "result";
  return (
    <dialog
      aria-labelledby="pool-notice-title"
      aria-modal="true"
      className={`pool-notice-backdrop ${isResult ? "pool-notice-backdrop--result" : ""}`}
      onCancel={(event) => {
        event.preventDefault();
        onSecondary();
      }}
      ref={dialogRef}
    >
      {isResult && <ConfettiShower />}
      <section className={`pool-notice pool-notice--${notice.kind}`}>
        {!isResult && <button aria-label="Close notice" className="pool-notice-close" onClick={onSecondary} type="button"><X size={17} /></button>}
        <p className="pool-notice-kicker">{noticeKicker(notice.kind)}</p>
        <h2 id="pool-notice-title">{notice.title}</h2>
        <p className="pool-notice-message">{notice.message}</p>
        {notice.kind === "foul" && <p className="pool-notice-rule">Ball in hand is awarded to {notice.turn === 0 ? "you" : "the AI opponent"}.</p>}
        <div className="pool-notice-actions">
          <NoticeActions
            notice={notice}
            onDashboard={onDashboard}
            onPlayAgain={onPlayAgain}
            onPrimary={onPrimary}
            onReplay={onReplay}
            onSecondary={onSecondary}
          />
        </div>
        {isResult && notice.fullReplayFrames?.length > 0 && (
          <button className="pool-full-replay" onClick={() => onReplay(notice.fullReplayFrames)} type="button">WATCH FULL MATCH REPLAY <span>↗</span></button>
        )}
      </section>
    </dialog>
  );
}
