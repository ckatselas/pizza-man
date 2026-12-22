import { useEffect, useRef, useState, useCallback } from 'react';
import { Game, W, H } from './game/engine.js';
import { Synth } from './game/audio.js';

const KEYMAP = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right',
};

const isTouch = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);

export default function App() {
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const gameRef = useRef(null);
  const audioRef = useRef(null);
  const swipeRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [active, setActive] = useState(null);
  const [touch] = useState(isTouch);

  // boot: wait for the pixel font, then build the game
  useEffect(() => {
    let game;
    let cancelled = false;
    const audio = new Synth();
    audioRef.current = audio;
    setMuted(audio.muted);
    const boot = async () => {
      try {
        await Promise.race([
          document.fonts.load('8px "Press Start 2P"'),
          new Promise((r) => setTimeout(r, 2500)),
        ]);
      } catch {
        /* fall back to monospace */
      }
      if (cancelled) return;
      game = new Game(canvasRef.current, audio, (e) => {
        if (e.type === 'pause') setPaused(e.paused);
      });
      gameRef.current = game;
      fit();
      game.start();
      setReady(true);
    };
    boot();
    return () => {
      cancelled = true;
      game?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // integer pixel scaling for crisp 8-bit graphics
  const fit = useCallback(() => {
    const stage = stageRef.current;
    const game = gameRef.current;
    const canvas = canvasRef.current;
    if (!stage || !game) return;
    const dpr = window.devicePixelRatio || 1;
    const r = stage.getBoundingClientRect();
    const s = Math.max(1, Math.floor(Math.min((r.width * dpr) / W, (r.height * dpr) / H)));
    game.resize(s);
    canvas.style.width = `${(W * s) / dpr}px`;
    canvas.style.height = `${(H * s) / dpr}px`;
  }, []);

  useEffect(() => {
    const ro = new ResizeObserver(() => fit());
    if (stageRef.current) ro.observe(stageRef.current);
    window.addEventListener('orientationchange', fit);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', fit);
    };
  }, [fit]);

  // stop iOS scrolling / zooming / rubber-banding
  useEffect(() => {
    const prevent = (e) => e.preventDefault();
    document.addEventListener('touchmove', prevent, { passive: false });
    document.addEventListener('gesturestart', prevent);
    document.addEventListener('dblclick', prevent);
    return () => {
      document.removeEventListener('touchmove', prevent);
      document.removeEventListener('gesturestart', prevent);
      document.removeEventListener('dblclick', prevent);
    };
  }, []);

  // pause when the app goes to the background
  useEffect(() => {
    const onVis = () => {
      const g = gameRef.current;
      if (document.hidden) {
        if (g && (g.state === 'playing' || g.state === 'ready')) g.setPaused(true);
        audioRef.current?.suspend();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onVis);
    };
  }, []);

  const steer = useCallback((dir) => {
    gameRef.current?.input(dir);
  }, []);

  const wake = useCallback(() => {
    audioRef.current?.unlock();
  }, []);

  // iOS only allows audio to start when a finger lifts, not when it lands, so
  // unlock on these too (capture phase: the controls stop propagation).
  useEffect(() => {
    const events = ['touchend', 'click'];
    events.forEach((n) => window.addEventListener(n, wake, true));
    return () => events.forEach((n) => window.removeEventListener(n, wake, true));
  }, [wake]);

  const togglePause = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    wake();
    g.setPaused(!g.paused);
  }, [wake]);

  const toggleMute = useCallback(() => {
    const a = audioRef.current;
    wake();
    a.setMuted(!a.muted);
    setMuted(a.muted);
  }, [wake]);

  // keyboard (desktop / iPad keyboards)
  useEffect(() => {
    const down = (e) => {
      const dir = KEYMAP[e.key];
      wake();
      if (dir) {
        e.preventDefault();
        steer(dir);
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        gameRef.current?.press();
      } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') togglePause();
      else if (e.key === 'm' || e.key === 'M') toggleMute();
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [steer, wake, togglePause, toggleMute]);

  // swipe anywhere on the screen
  const onPointerDown = (e) => {
    wake();
    swipeRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
  };
  const onPointerMove = (e) => {
    const s = swipeRef.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const TH = 14;
    if (Math.abs(dx) < TH && Math.abs(dy) < TH) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
    s.x = e.clientX;
    s.y = e.clientY;
    s.moved = true;
  };
  const onPointerUp = (e) => {
    const s = swipeRef.current;
    swipeRef.current = null;
    if (s && !s.moved && e.type === 'pointerup') gameRef.current?.press();
  };

  // Pizza pad: the whole circle is one touch zone; direction comes from the
  // angle between the thumb and the centre, so you can roll your thumb around it.
  const padRef = useRef(null);
  const padPointer = useRef(null);
  const padDir = (e) => {
    const r = padRef.current.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2);
    const y = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(x, y) < r.width * 0.1) return null; // pepperoni centre = dead zone
    return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up';
  };
  const padApply = (e) => {
    const d = padDir(e);
    if (d) steer(d);
    setActive(d);
  };
  const padDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    wake();
    padPointer.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const g = gameRef.current;
    if (g && (g.state === 'title' || g.state === 'gameover')) g.press();
    padApply(e);
  };
  const padMove = (e) => {
    e.stopPropagation();
    if (padPointer.current === e.pointerId) padApply(e);
  };
  const padUp = (e) => {
    e.stopPropagation();
    if (padPointer.current === e.pointerId) padPointer.current = null;
    setActive(null);
  };
  const btn = (fn) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    fn();
  };

  return (
    <div
      className={`app ${touch ? 'touch' : 'desktop'}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="stage" ref={stageRef}>
        <canvas ref={canvasRef} width={W} height={H} />
        {!ready && <div className="loading">LOADING...</div>}
      </div>

      <div className="controls">
        <div className="buttons">
          <button className="pill" onPointerDown={btn(togglePause)} aria-label="Pause">
            {paused ? 'PLAY' : 'PAUSE'}
          </button>
          <button className="pill" onPointerDown={btn(toggleMute)} aria-label="Sound">
            SOUND
            <br />
            {muted ? 'OFF' : 'ON'}
          </button>
        </div>
        {touch ? (
          <div
            className="pizzapad"
            ref={padRef}
            onPointerDown={padDown}
            onPointerMove={padMove}
            onPointerUp={padUp}
            onPointerCancel={padUp}
          >
            <svg viewBox="0 0 200 200" aria-hidden="true">
              <circle cx="100" cy="100" r="99" fill="#9a4f12" />
              <circle cx="100" cy="100" r="93" fill="#e08a2c" />
              {[
                ['up', 'M100 100 L39 39 A86 86 0 0 1 161 39 Z'],
                ['right', 'M100 100 L161 39 A86 86 0 0 1 161 161 Z'],
                ['down', 'M100 100 L161 161 A86 86 0 0 1 39 161 Z'],
                ['left', 'M100 100 L39 161 A86 86 0 0 1 39 39 Z'],
              ].map(([d, path]) => (
                <path key={d} d={path} fill={active === d ? '#fff3a8' : '#ffd23c'} stroke="#9a4f12" strokeWidth="3" />
              ))}
              <g fill="#f0a81c">
                <rect x="70" y="62" width="4" height="4" />
                <rect x="128" y="70" width="4" height="4" />
                <rect x="136" y="128" width="4" height="4" />
                <rect x="62" y="132" width="4" height="4" />
              </g>
              <circle cx="100" cy="100" r="18" fill="#d42a1e" stroke="#8e140e" strokeWidth="3" />
              <g fill="#d42a1e" stroke="#8e140e" strokeWidth="2" strokeLinejoin="round">
                <polygon points="100,28 82,54 118,54" />
                <polygon points="172,100 146,82 146,118" />
                <polygon points="100,172 82,146 118,146" />
                <polygon points="28,100 54,82 54,118" />
              </g>
            </svg>
          </div>
        ) : (
          <p className="hint">ARROWS / WASD TO MOVE · ENTER TO START · P PAUSE · M MUTE</p>
        )}
      </div>
    </div>
  );
}
