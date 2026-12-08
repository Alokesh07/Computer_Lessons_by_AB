import { useEffect, useRef } from "react";

export function CelebrationCanvas({ actionRef, active, autoShow, onSparkCount }) {
  const canvasRef = useRef(null);
  const stateRef = useRef({ particles: [], rockets: [], frame: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const state = stateRef.current;
    let width = 0;
    let height = 0;
    let last = 0;
    let autoElapsed = 0;
    let counterElapsed = 0;

    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    function burst(x = Math.random() * width, y = Math.random() * height * 0.55 + height * 0.08) {
      const colors = ["#8bffdf", "#d0ff81", "#ffcb75", "#d5a5ff", "#ff89b8"];
      const count = Math.min(64, 900 - state.particles.length);
      for (let index = 0; index < count; index++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 3.8 + 0.7;
        state.particles.push({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: Math.random() * 0.015 + 0.01,
          color: colors[Math.floor(Math.random() * colors.length)],
          size: Math.random() * 2 + 0.7
        });
      }
    }

    function launch() {
      if (state.rockets.length >= 5) return;
      state.rockets.push({
        x: Math.random() * width,
        y: height + 5,
        tx: Math.random() * width,
        ty: Math.random() * height * 0.45 + 40,
        speed: 5
      });
    }

    function render(time) {
      const delta = last ? Math.min(time - last, 45) : 16;
      last = time;
      autoElapsed += delta;
      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 1;

      state.rockets.forEach((rocket, index) => {
        const angle = Math.atan2(rocket.ty - rocket.y, rocket.tx - rocket.x);
        const previousX = rocket.x;
        const previousY = rocket.y;
        rocket.x += Math.cos(angle) * rocket.speed;
        rocket.y += Math.sin(angle) * rocket.speed;
        ctx.strokeStyle = "#caff91";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(previousX, previousY);
        ctx.lineTo(rocket.x, rocket.y);
        ctx.stroke();
        if (Math.hypot(rocket.tx - rocket.x, rocket.ty - rocket.y) < 10) {
          state.rockets.splice(index, 1);
          burst(rocket.tx, rocket.ty);
        }
      });

      for (let index = state.particles.length - 1; index >= 0; index--) {
        const particle = state.particles[index];
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.vx *= 0.985;
        particle.vy = particle.vy * 0.985 + 0.025;
        particle.alpha -= particle.decay;
        ctx.globalAlpha = Math.max(particle.alpha, 0);
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
        if (particle.alpha <= 0) state.particles.splice(index, 1);
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      counterElapsed += delta;
      if (counterElapsed > 200) {
        onSparkCount(state.particles.length);
        counterElapsed = 0;
      }
      if (autoShow && !reducedMotion && autoElapsed > 1100) {
        launch();
        autoElapsed = 0;
      }
      if (active) state.frame = requestAnimationFrame(render);
    }

    function handleClick(event) {
      burst(event.clientX, event.clientY);
    }

    resize();
    actionRef.current = { burst, launch };
    if (active) state.frame = requestAnimationFrame(render);
    canvas.addEventListener("pointerdown", handleClick);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(state.frame);
      actionRef.current = null;
      canvas.removeEventListener("pointerdown", handleClick);
      window.removeEventListener("resize", resize);
    };
  }, [active, autoShow, onSparkCount]);

  return <canvas aria-label="Click to create a celebration burst" className="festival-canvas" ref={canvasRef} />;
}

export function Diya({ onLight }) {
  return (
    <button aria-label="Light the festival diya" className="festival-diya" onClick={onLight} type="button">
      <span className="diya-aura" />
      <svg viewBox="0 0 220 220" aria-hidden="true">
        <defs>
          <radialGradient id="celebrationGlow"><stop stopColor="#e9ffad" /><stop offset=".55" stopColor="#c6ff6a" stopOpacity=".55" /><stop offset="1" stopColor="#c6ff6a" stopOpacity="0" /></radialGradient>
          <linearGradient id="celebrationFlame" x1="110" x2="110" y1="35" y2="124" gradientUnits="userSpaceOnUse"><stop stopColor="white" /><stop offset=".45" stopColor="#d7ff8a" /><stop offset="1" stopColor="#ffbf70" /></linearGradient>
          <linearGradient id="celebrationBowl" x1="38" x2="184" y1="139" y2="188" gradientUnits="userSpaceOnUse"><stop stopColor="#a94b92" /><stop offset=".5" stopColor="#d8ff8a" /><stop offset="1" stopColor="#7646ab" /></linearGradient>
        </defs>
        <ellipse className="flame-halo" cx="110" cy="82" fill="url(#celebrationGlow)" rx="44" ry="55" />
        <path className="flame-shape" d="M110 32c20 34 27 57 0 88-26-31-19-54 0-88Z" fill="url(#celebrationFlame)" />
        <path d="M110 55c11 19 13 34 0 52-13-18-11-33 0-52Z" fill="white" />
        <ellipse cx="110" cy="190" fill="#080b12" fillOpacity=".55" rx="77" ry="11" />
        <path d="M33 140c2 48 152 48 154 0-32 13-54 18-77 18s-45-5-77-18Z" fill="url(#celebrationBowl)" stroke="#d7ff8a" strokeWidth="2" />
        <path d="M53 154q57 25 114 0M69 168q41 16 82 0" fill="none" stroke="#a8f3ff" strokeDasharray="4 6" />
        <circle cx="110" cy="169" r="5" fill="#fff" />
      </svg>
      <span>CLICK TO IGNITE</span>
    </button>
  );
}

