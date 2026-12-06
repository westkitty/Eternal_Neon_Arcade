import React, { useEffect, useRef, useState } from 'react';
import { COMBO_MAP, FACILITY_MAP, GRID_SIZE } from '../game/catalog';
import { ArcadeSimulationEngine } from '../game/engine';
import {
  CameraState,
  findFacilityAtTile,
  HoverBuildPreview,
  renderArcadeScene,
  screenToGridTile,
} from '../game/renderer';
import { Minus, Plus, RotateCw, LocateFixed, X } from 'lucide-react';

interface ArcadeCanvasProps {
  engine: ArcadeSimulationEngine;
  selectedFacilityUid: string | null;
  onSelectFacility: (uid: string | null) => void;
  buildDefId: string | null;
  relocateFacilityUid: string | null;
  rotation: 0 | 1;
  onRotate: () => void;
  onCancelBuild: () => void;
  onPlaced: (result: { ok: boolean; error?: string }) => void;
  inputDisabled: boolean;
}

export const ArcadeCanvas: React.FC<ArcadeCanvasProps> = ({
  engine,
  selectedFacilityUid,
  onSelectFacility,
  buildDefId,
  relocateFacilityUid,
  rotation,
  onRotate,
  onCancelBuild,
  onPlaced,
  inputDisabled,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<CameraState>({ x: 0, y: 18, zoom: 1.05 });
  const hoverTileRef = useRef<{ x: number; y: number } | null>(null);
  const [hoverCombos, setHoverCombos] = useState<string[]>([]);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, camX: 0, camY: 0, moved: false });
  const keysDownRef = useRef<Set<string>>(new Set());

  // Determine active placement defId (build new or relocate existing)
  const relocatingFac = relocateFacilityUid
    ? engine.state.facilities.find((f) => f.uid === relocateFacilityUid) || null
    : null;
  const activePlacementDefId = relocatingFac ? relocatingFac.defId : buildDefId;

  // Main animation & simulation loop (cleanly pauses when inputDisabled/modal paused)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let animTime = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      animTime += dt;

      // Keyboard camera pan when not inside a minigame
      if (!inputDisabled) {
        const panSpeed = 340 * dt;
        const keys = keysDownRef.current;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) cameraRef.current.x += panSpeed;
        if (keys.has('KeyD') || keys.has('ArrowRight')) cameraRef.current.x -= panSpeed;
        if (keys.has('KeyW') || keys.has('ArrowUp')) cameraRef.current.y += panSpeed;
        if (keys.has('KeyS') || keys.has('ArrowDown')) cameraRef.current.y -= panSpeed;
        clampCamera(cameraRef.current);
      }

      // Advance simulation engine
      engine.step(dt);

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        const targetW = Math.max(1, Math.floor(rect.width * dpr));
        const targetH = Math.max(1, Math.floor(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);

          let preview: HoverBuildPreview | null = null;
          if (activePlacementDefId && hoverTileRef.current) {
            const { x, y } = hoverTileRef.current;
            const check = engine.canPlaceFacility(
              activePlacementDefId,
              x,
              y,
              rotation,
              relocateFacilityUid || undefined
            );
            const comboIds = engine.getPotentialCombosAt(activePlacementDefId, x, y, rotation);
            preview = {
              defId: activePlacementDefId,
              gx: x,
              gy: y,
              rotation,
              canPlace: check.ok,
              comboIds,
              isRelocate: Boolean(relocateFacilityUid),
            };
          }

          renderArcadeScene(
            ctx,
            rect.width,
            rect.height,
            engine,
            cameraRef.current,
            selectedFacilityUid,
            hoverTileRef.current,
            preview,
            animTime
          );
          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [engine, selectedFacilityUid, activePlacementDefId, relocateFacilityUid, rotation, inputDisabled]);

  // Keyboard pan & build shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (inputDisabled) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      keysDownRef.current.add(e.code);
      if (e.code === 'KeyR' && activePlacementDefId) {
        e.preventDefault();
        onRotate();
      } else if (e.code === 'Escape') {
        if (activePlacementDefId) {
          onCancelBuild();
        } else if (selectedFacilityUid) {
          onSelectFacility(null);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDownRef.current.delete(e.code);
    };
    const onBlur = () => {
      keysDownRef.current.clear();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [inputDisabled, activePlacementDefId, selectedFacilityUid, onRotate, onCancelBuild, onSelectFacility]);

  const clampCamera = (cam: CameraState) => {
    cam.x = Math.max(-720, Math.min(720, cam.x));
    cam.y = Math.max(-520, Math.min(460, cam.y));
    cam.zoom = Math.max(0.55, Math.min(2.0, cam.zoom));
  };

  const updateHover = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const { gx, gy } = screenToGridTile(clientX, clientY, rect, cameraRef.current);
    if (gx >= 0 && gx < GRID_SIZE && gy >= 0 && gy < GRID_SIZE) {
      hoverTileRef.current = { x: gx, y: gy };
      if (activePlacementDefId) {
        const combos = engine.getPotentialCombosAt(activePlacementDefId, gx, gy, rotation);
        setHoverCombos((prev) =>
          prev.join(',') === combos.join(',') ? prev : combos
        );
      } else if (hoverCombos.length > 0) {
        setHoverCombos([]);
      }
    } else {
      hoverTileRef.current = null;
      if (hoverCombos.length > 0) setHoverCombos([]);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (inputDisabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      camX: cameraRef.current.x,
      camY: cameraRef.current.y,
      moved: false,
    };
    updateHover(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (inputDisabled) return;
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 6) {
        dragRef.current.moved = true;
      }
      if (dragRef.current.moved) {
        cameraRef.current.x = dragRef.current.camX + dx;
        cameraRef.current.y = dragRef.current.camY + dy;
        clampCamera(cameraRef.current);
      }
    }
    updateHover(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (inputDisabled) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasMoved) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const { gx, gy } = screenToGridTile(e.clientX, e.clientY, rect, cameraRef.current);

    if (activePlacementDefId) {
      if (relocateFacilityUid) {
        const res = engine.relocateFacility(relocateFacilityUid, gx, gy, rotation);
        onPlaced(res);
      } else {
        const res = engine.placeFacility(activePlacementDefId, gx, gy, rotation);
        onPlaced(res);
      }
      return;
    }

    // Select facility under cursor (check exact tile, then small vertical tolerance for tall cabinets)
    let hit = findFacilityAtTile(engine.state.facilities, gx, gy);
    if (!hit) {
      const above = screenToGridTile(e.clientX, e.clientY + 18, rect, cameraRef.current);
      hit = findFacilityAtTile(engine.state.facilities, above.gx, above.gy);
    }
    onSelectFacility(hit ? hit.uid : null);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (inputDisabled) return;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    cameraRef.current.zoom *= factor;
    clampCamera(cameraRef.current);
  };

  const adjustZoom = (delta: number) => {
    cameraRef.current.zoom += delta;
    clampCamera(cameraRef.current);
  };

  const recenterCamera = () => {
    cameraRef.current = { x: 0, y: 18, zoom: 1.05 };
  };

  const activeDef = activePlacementDefId ? FACILITY_MAP[activePlacementDefId] : null;

  return (
    <div className="relative w-full h-full overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        onWheel={handleWheel}
        className={`block w-full h-full touch-none ${
          activePlacementDefId ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* Active Placement Mode Bar */}
      {activeDef && (
        <div className="pointer-events-auto absolute top-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-4 py-2 rounded-lg bg-[#141b29]/95 border border-amber-400/40 shadow-lg text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-amber-300">
              {relocateFacilityUid ? `Relocating: ${activeDef.name}` : `Placing: ${activeDef.name}`}
            </span>
            {!relocateFacilityUid && (
              <span className="text-slate-400 font-mono-num">${activeDef.cost}</span>
            )}
          </div>
          {hoverCombos.length > 0 && (
            <span className="text-emerald-300 font-medium">
              Combo: {hoverCombos.map((id) => COMBO_MAP[id]?.name).join(' + ')}
            </span>
          )}
          <div className="flex items-center gap-1.5 ml-1">
            <button
              type="button"
              onClick={onRotate}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors whitespace-nowrap"
              title="Rotate (R)"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Rotate</span>
            </button>
            <button
              type="button"
              onClick={onCancelBuild}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-rose-950/80 hover:bg-rose-900 text-rose-200 transition-colors whitespace-nowrap"
              title="Cancel (Esc)"
            >
              <X className="w-3.5 h-3.5" />
              <span>Done</span>
            </button>
          </div>
        </div>
      )}

      {/* Subtle Bottom-Right Camera Zoom Controls */}
      <div className="pointer-events-auto absolute right-3 bottom-20 z-10 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => adjustZoom(0.18)}
          aria-label="Zoom in"
          className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#141b29]/90 hover:bg-[#1e293b] border border-white/10 text-slate-200 transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => adjustZoom(-0.18)}
          aria-label="Zoom out"
          className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#141b29]/90 hover:bg-[#1e293b] border border-white/10 text-slate-200 transition-colors"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={recenterCamera}
          aria-label="Center arcade floor"
          className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#141b29]/90 hover:bg-[#1e293b] border border-white/10 text-slate-200 transition-colors"
        >
          <LocateFixed className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
