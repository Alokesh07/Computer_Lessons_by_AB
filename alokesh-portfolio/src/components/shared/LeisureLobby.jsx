import { ArrowLeft, ArrowUpRight, CircleDot } from "lucide-react";

export default function LeisureLobby({ onBack, onPlay }) {
  return (
    <main className="leisure-screen">
      <header className="leisure-header">
        <button className="leisure-back" onClick={onBack} type="button"><ArrowLeft size={16} /> BACK TO CHOICES</button>
        <a className="leisure-wordmark" href="#games" onClick={(event) => event.preventDefault()}>ALO<span>.</span>DEV <small>/ LEISURE</small></a>
        <span className="leisure-header-note">A LITTLE BREAK FROM THE BUILD</span>
      </header>
      <section className="lobby-content" id="games">
        <p className="pool-eyebrow">SIDE QUESTS / 01</p>
        <h1>Pick your <span>game.</span></h1>
        <p className="lobby-description">A small collection for a change of pace. More games are on the way.</p>
        <button className="game-card" onClick={onPlay} type="button">
          <span className="game-card-art" aria-hidden="true">
            <span className="game-table"><i /><i /><i /><i /><i /><i /></span>
            <span className="game-ball game-ball--eight">8</span>
            <span className="game-cue" />
          </span>
          <span className="game-card-copy">
            <span className="game-card-tag"><CircleDot size={13} /> PLAYER VS AI <span>AVAILABLE NOW</span></span>
            <strong>8-Ball Pool</strong>
            <span>Call your shots. Clear your group. Sink the 8.</span>
            <span className="game-card-action">PLAY A MATCH <ArrowUpRight size={16} /></span>
          </span>
        </button>
        <div className="coming-soon-card"><span>02</span><strong>More games soon</strong><span>THE ARCADE IS JUST GETTING STARTED</span></div>
      </section>
      <footer className="leisure-footer"><span>LEISURE MODE</span><span>NO SCORES SAVED · JUST FOR FUN</span></footer>
    </main>
  );
}
