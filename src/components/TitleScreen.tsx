import React, { useEffect, useRef, useState } from 'react';
import { FACILITIES, MINIGAME_LIST } from '../game/catalog';
import { drawFacilitySprite } from '../game/sprites';
import { hasAutosave, parseImportedState } from '../game/storage';
import { GameState } from '../game/types';
import { Play, FolderOpen, Upload } from 'lucide-react';
import { SecretSparkle } from './SecretSparkle';
import { FullscreenButton } from './FullscreenButton';

interface TitleScreenProps {
  onNewGame: (arcadeName: string) => void;
  onContinue: () => void;
  onImport: (state: GameState) => void;
  onOpenDev: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onNewGame,
  onContinue,
  onImport,
  onOpenDev,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [arcadeName, setArcadeName] = useState('The Eternal Arcade');
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const canContinue = hasAutosave();

  // Animated isometric showcase backdrop
  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    let lastDraw = -Infinity;
    const compact = window.matchMedia('(pointer: coarse), (max-width: 767px)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const showcaseDefs = [
      FACILITIES.find((f) => f.id === 'star_vanguard')!,
      FACILITIES.find((f) => f.id === 'neon_breaker')!,
      FACILITIES.find((f) => f.id === 'beat_pulse')!,
      FACILITIES.find((f) => f.id === 'turbo_apex')!,
      FACILITIES.find((f) => f.id === 'claw_crane')!,
      FACILITIES.find((f) => f.id === 'vr_pod_arena')!,
    ].filter(Boolean);

    const draw = (now: number) => {
      if (document.hidden || (compact.matches && now - lastDraw < 30)) {
        rafId = window.requestAnimationFrame(draw);
        return;
      }
      lastDraw = now;
      const t = reduced.matches ? 0 : (now - start) / 1000;
      const canvas = canvasRef.current;
      if (canvas) {
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const grad = ctx.createLinearGradient(0, 0, 0, h);
          grad.addColorStop(0, '#070a16');
          grad.addColorStop(0.55, '#12132e');
          grad.addColorStop(1, '#090c1a');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);

          // Perspective neon floor grid
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.lineWidth = 1;
          const horizon = h * 0.56;
          for (let i = -14; i <= 14; i++) {
            ctx.beginPath();
            ctx.moveTo(w / 2 + i * 32, horizon);
            ctx.lineTo(w / 2 + i * 150, h);
            ctx.stroke();
          }
          for (let r = 0; r < 10; r++) {
            const p = ((r + (t * 0.4) % 1) / 10);
            const y = horizon + p * p * (h - horizon);
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
          }

          // Floating animated isometric cabinets flanking the title
          const scale = w < 640 ? 0.95 : 1.3;
          showcaseDefs.forEach((def, idx) => {
            const side = idx % 2 === 0 ? -1 : 1;
            const row = Math.floor(idx / 2);
            const cx = w / 2 + side * (Math.min(w * 0.36, 300) + row * 48);
            const cy = h * 0.42 + row * 95 + Math.sin(t * 2 + idx) * 6;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.scale(scale, scale);
            drawFacilitySprite(ctx, def, 0, 0, {
              active: true,
              broken: false,
              golden: idx === 5,
              level: 3,
              time: t,
              nightFactor: 0.9,
              wTiles: def.width,
              hTiles: def.height,
            });
            ctx.restore();
          });
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handleImportSubmit = () => {
    const res = parseImportedState(importText);
    if (!res.state) {
      setImportError(res.error || 'Could not parse save file.');
      return;
    }
    setImportError('');
    onImport(res.state);
  };

  return (
    <div className="arcade-title relative w-full h-full flex items-center justify-center overflow-hidden p-4">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />

      <div className="absolute top-3 right-3 z-20"><FullscreenButton /></div>
      <div className="arcade-title-card relative z-10 w-full max-w-md rounded-2xl bg-[#0e1424]/92 border border-white/15 p-6 sm:p-8 shadow-2xl backdrop-blur-md">
        <div className="text-center space-y-2 mb-6">
          <p className="text-xs font-medium tracking-widest text-amber-400">
            Isometric Arcade Management · {MINIGAME_LIST.length} Playable Microgames
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl tracking-tight text-white [text-wrap:balance]">
            The Eternal Arcade
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Revive a struggling three-machine storefront into a glowing 24×24 neon entertainment empire—and step up to play your own cabinets anytime.
          </p>
        </div>

        {!showImport ? (
          <div className="space-y-3">
            {canContinue && (
              <button
                type="button"
                onClick={onContinue}
                className="w-full h-12 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-lg shadow-amber-500/20"
              >
                <FolderOpen className="w-4 h-4" />
                <span>Continue Saved Arcade</span>
              </button>
            )}

            <div className="space-y-2 pt-1">
              <label className="block text-xs text-slate-400">
                Arcade Marquee Name
              </label>
              <input
                type="text"
                value={arcadeName}
                maxLength={24}
                onChange={(e) => setArcadeName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#090d18] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400"
                placeholder="The Eternal Arcade"
              />
              <button
                type="button"
                onClick={() => onNewGame(arcadeName.trim() || 'The Eternal Arcade')}
                className={`w-full h-11 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${
                  canContinue
                    ? 'bg-slate-800 hover:bg-slate-700 text-white border border-white/10'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold shadow-lg shadow-amber-500/20'
                }`}
              >
                <Play className="w-4 h-4" />
                <span>Start New Arcade</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="w-full h-10 rounded-xl bg-transparent hover:bg-white/5 border border-white/10 text-xs font-medium text-slate-300 flex items-center justify-center gap-2 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import Save JSON</span>
            </button>

            <div className="pt-3 border-t border-white/10 flex items-center justify-center gap-2 text-[11px] text-slate-400">
              <SecretSparkle onUnlock={onOpenDev} />
              <span>{MINIGAME_LIST.length} Playable Games · {FACILITIES.length} Facilities · 5 Tiers · 100% Offline</span>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block text-xs text-slate-300 font-medium">
              Paste Exported Save JSON
            </label>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={6}
              placeholder='{"format":"THE_ETERNAL_ARCADE_SAVE",...}'
              className="w-full p-2.5 rounded-lg bg-[#090d18] border border-white/15 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-400"
            />
            {importError && <p className="text-xs text-rose-400">{importError}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleImportSubmit}
                className="flex-1 h-10 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors"
              >
                Load Save
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowImport(false);
                  setImportError('');
                }}
                className="px-4 h-10 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors"
              >
                Back
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
