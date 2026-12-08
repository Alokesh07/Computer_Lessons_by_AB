import { useCallback, useEffect, useState } from "react";
import AgentAssistant from "./components/assistant/AgentAssistant.jsx";
import AmbientCanvas from "./components/shared/AmbientCanvas.jsx";
import LeisureLobby from "./components/shared/LeisureLobby.jsx";
import DiwaliWebapp from "./components/festivals/DiwaliWebapp.jsx";
import FestivalOverlay, { getFestivalTheme } from "./components/festivals/FestivalOverlay.jsx";
import ObservanceOverlay from "./components/festivals/ObservanceOverlay.jsx";
import PatrioticOverlay from "./components/festivals/PatrioticOverlay.jsx";
import EightBallPool from "./components/pool/EightBallPool.jsx";
import Portfolio from "./components/portfolio/Portfolio.jsx";
import { useIndianFestivals } from "./hooks/useIndianFestivals.js";
import { useReveal } from "./hooks/useReveal.js";

function FestivalExperience({ event, theme, onClose }) {
  if (!event) return null;

  switch (theme) {
    case "diwali":
      return <DiwaliWebapp event={event} onClose={onClose} />;
    case "patriotic":
      return <PatrioticOverlay event={event} onClose={onClose} />;
    case "observance":
      return <ObservanceOverlay event={event} onClose={onClose} />;
    default:
      return <FestivalOverlay event={event} onClose={onClose} />;
  }
}

export default function App() {
  const { activeFestival, error, upcoming, status } = useIndianFestivals();
  const [festivalExperience, setFestivalExperience] = useState(null);
  const [screen, setScreen] = useState("welcome");
  useReveal(screen === "portfolio");

  useEffect(() => {
    const scrollProgress = document.querySelector(".scroll-progress span");
    if (!scrollProgress) return undefined;

    function updateProgress() {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const percentage = scrollable > 0 ? (window.scrollY / scrollable) * 100 : 0;
      scrollProgress.style.width = `${percentage}%`;
    }

    updateProgress();
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress);
    return () => {
      window.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
    };
  }, []);

  useEffect(() => {
    if (!activeFestival) return;
    const dismissalKey = `festival-overlay-dismissed:${activeFestival.id}`;
    if (sessionStorage.getItem(dismissalKey) !== "true") {
      setFestivalExperience(activeFestival);
    }
  }, [activeFestival]);

  const closeFestival = useCallback(() => {
    if (festivalExperience && activeFestival?.id === festivalExperience.id) {
      sessionStorage.setItem(`festival-overlay-dismissed:${festivalExperience.id}`, "true");
    }
    setFestivalExperience(null);
  }, [activeFestival, festivalExperience]);

  const festivalTheme = festivalExperience ? getFestivalTheme(festivalExperience.name) : null;

  const openFestival = useCallback(() => {
    const event = activeFestival || upcoming[0];
    if (event) setFestivalExperience(event);
  }, [activeFestival, upcoming]);

  return (
    <>
      <AmbientCanvas />
      {screen === "welcome" && (
        <section className="entry-screen">
          <div className="entry-topline"><span>ALOKESH<span className="entry-accent">.</span>DEV</span><span>CHOOSE YOUR EXPERIENCE</span></div>
          <div className="entry-content">
            <p className="entry-eyebrow">WELCOME / 01</p>
            <h1>A little code.<br /><span>A little play.</span></h1>
            <p className="entry-description">Step into my portfolio, or take a break and play a game.</p>
            <div className="entry-options">
              <button className="entry-option entry-option--portfolio" onClick={() => setScreen("portfolio")} type="button">
                <span className="entry-option-index">01 / PORTFOLIO</span>
                <strong>Explore my work</strong>
                <span className="entry-option-note">Projects, experience & more <span aria-hidden="true">↗</span></span>
              </button>
              <button className="entry-option entry-option--leisure" onClick={() => setScreen("lobby")} type="button">
                <span className="entry-option-index">02 / LEISURE</span>
                <strong>Take a break</strong>
                <span className="entry-option-note">Games, starting with 8-ball <span aria-hidden="true">↗</span></span>
              </button>
            </div>
          </div>
          <div className="entry-footer"><span>BUILT WITH INTENT</span><span>DESIGNED TO EXPLORE</span></div>
        </section>
      )}
      {screen === "portfolio" && (
        <>
          <Portfolio
            festivalStatus={status}
            festivals={upcoming}
            onOpenFestival={openFestival}
          />
          {status === "error" && (
            <output className="calendar-error">
              Indian festival calendar could not sync: {error}
            </output>
          )}
          <FestivalExperience event={festivalExperience} onClose={closeFestival} theme={festivalTheme} />
          <button className="experience-switch" onClick={() => setScreen("welcome")} type="button">LEISURE / HOME</button>
        </>
      )}
      {screen === "lobby" && <LeisureLobby onBack={() => setScreen("welcome")} onPlay={() => setScreen("pool")} />}
      {screen === "pool" && <EightBallPool onBack={() => setScreen("lobby")} onDashboard={() => setScreen("welcome")} />}
      {(screen === "portfolio" || screen === "lobby") && <AgentAssistant />}
    </>
  );
}
