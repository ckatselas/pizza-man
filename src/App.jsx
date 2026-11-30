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

  const padDown = (dir) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    wake();
    const g = gameRef.current;
    if (g && (g.state === 'title' || g.state === 'gameover')) g.press();
    steer(dir);
    setActive(dir);
  };
  const padUp = (e) => {
    e.stopPropagation();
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
            {paused ? 'RESUME' : 'PAUSE'}
          </button>
          <button className="pill" onPointerDown={btn(toggleMute)} aria-label="Sound">
            {muted ? 'SOUND OFF' : 'SOUND ON'}
          </button>
        </div>
        {touch ? (
          <div className="dpad">
            {['up', 'left', 'right', 'down'].map((d) => (
              <button
                key={d}
                className={`pad ${d} ${active === d ? 'on' : ''}`}
                onPointerDown={padDown(d)}
                onPointerUp={padUp}
                onPointerCancel={padUp}
                onPointerLeave={padUp}
                aria-label={d}
              >
                <span className="arrow" />
              </button>
            ))}
            <div className="pad-center" />
          </div>
        ) : (
          <p className="hint">ARROWS / WASD TO MOVE · ENTER TO START · P PAUSE · M MUTE</p>
        )}
      </div>
    </div>
  );
}
