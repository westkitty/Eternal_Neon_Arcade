import React, { useEffect, useRef, useState } from 'react';
import { COMBO_MAP, FACILITY_MAP, GRID_SIZE } from '../game/catalog';
import { ArcadeSimulationEngine } from '../game/engine';
import {
  CameraState,
  findFacilityAtTile,
  HoverBuildPreview,
  renderArcadeScene,
  screenToGridTile,
  rotateCameraView,
} from '../game/renderer';
import { Minus, Plus, RotateCw, RotateCcw, LocateFixed, X } from 'lucide-react';
import { HEADINGS, QuarterTurn } from '../game/isometricView';
import { FullscreenButton } from './FullscreenButton';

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
  const cameraRef = useRef<CameraState>({ x: 0, y: 18, zoom: 1.05, heading: 0 });
  const [heading, setHeading] = useState<QuarterTurn>(0);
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
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const multiGestureRef = useRef(false);
  const cameraInitializedRef = useRef(false);
  const [touchTarget, setTouchTarget] = useState<{ x: number; y: number } | null>(null);
  const isCompact = () => window.matchMedia('(max-width: 767px), (pointer: coarse) and (max-width: 1024px)').matches;
  const getDefaultCamera = (width: number, height: number): CameraState => {
    if (!isCompact()) return { x: 0, y: 18, zoom: 1.05 };
    const zoom = Math.max(0.55, Math.min(1.05, width / 680, height / 540));
    return { x: 0, y: height * 0.32 - 336 * zoom, zoom };
  };

  // Determine active placement defId (build new or relocate existing)
  const relocatingFac = relocateFacilityUid
    ? engine.state.facilities.find((f) => f.uid === relocateFacilityUid) || null
    : null;
  const activePlacementDefId = relocatingFac ? relocatingFac.defId : buildDefId;

  useEffect(() => {
    hoverTileRef.current = null;
    setTouchTarget(null);
    setHoverCombos([]);
  }, [activePlacementDefId, relocateFacilityUid]);

  useEffect(() => {
    if (inputDisabled) {
      pointersRef.current.clear();
      dragRef.current.active = false;
      multiGestureRef.current = false;
      keysDownRef.current.clear();
    }
  }, [inputDisabled]);

  // The simulation clock is independent of the floor rendering budget.
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let animTime = 0;
    let lastDraw = -Infinity;
    const canvas = canvasRef.current;
    let width = canvas?.clientWidth || 0;
    let height = canvas?.clientHeight || 0;
    const ctx = canvas?.getContext('2d');
    const resize = () => {
      if (!canvas) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!cameraInitializedRef.current && width && height) {
        cameraRef.current = getDefaultCamera(width, height);
        cameraInitializedRef.current = true;
      }
      lastDraw = -Infinity;
    };
    const observer = canvas ? new ResizeObserver(resize) : null;
    if (canvas) observer?.observe(canvas);
    resize();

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

      // Retain simulation speed while skipping covered or background rendering.
      if (!document.hidden) engine.step(dt);
      const compact = isCompact();
      if (canvas && ctx && width > 0 && height > 0 && !document.hidden &&
          !inputDisabled && (!compact || now - lastDraw >= 30)) {
        lastDraw = now;
        const dpr = Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2);
        const targetW = Math.max(1, Math.floor(width * dpr));
        const targetH = Math.max(1, Math.floor(height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        {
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
            width,
            height,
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
      observer?.disconnect();
    };
  }, [engine, selectedFacilityUid, activePlacementDefId, relocateFacilityUid, rotation, inputDisabled]);

  // Keyboard pan & build shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (inputDisabled) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      keysDownRef.current.add(e.code);
      if (e.code === 'KeyQ' || e.code === 'KeyE') {
        e.preventDefault();
        if (!e.repeat) turnView(e.code === 'KeyQ' ? -1 : 1);
      } else if (e.code === 'KeyR' && activePlacementDefId) {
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
    cam.zoom = Math.max(isCompact() ? 0.35 : 0.55, Math.min(2.0, cam.zoom));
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

  const getPinch = () => {
    const points = Array.from(pointersRef.current.values());
    if (points.length < 2) return null;
    const [a, b] = points;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  };

  const startDrag = (x: number, y: number, moved = false) => {
    dragRef.current = { active: true, startX: x, startY: y, camX: cameraRef.current.x, camY: cameraRef.current.y, moved };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (inputDisabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pointers = pointersRef.current;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size > 1) {
      multiGestureRef.current = true;
      dragRef.current.active = false;
      return;
    }
    multiGestureRef.current = false;
    startDrag(e.clientX, e.clientY);
    if (e.pointerType === 'mouse' && !touchTarget) updateHover(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (inputDisabled) return;
    const pointers = pointersRef.current;
    if (!pointers.has(e.pointerId)) {
      if (pointers.size === 0 && e.pointerType === 'mouse' && !touchTarget) updateHover(e.clientX, e.clientY);
      return;
    }
    const before = getPinch();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const after = getPinch();
    if (before && after && before.distance > 1) {
      const rect = e.currentTarget.getBoundingClientRect();
      const cam = cameraRef.current;
      const oldZoom = cam.zoom;
      const baseX = rect.left + rect.width / 2;
      const baseY = rect.top + rect.height * 0.18;
      cam.zoom *= after.distance / before.distance;
      clampCamera(cam);
      const ratio = cam.zoom / oldZoom;
      cam.x = after.x - baseX - (before.x - baseX - cam.x) * ratio;
      cam.y = after.y - baseY - (before.y - baseY - cam.y) * ratio;
      clampCamera(cam);
      return;
    }
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > (e.pointerType === 'touch' ? 10 : 6)) dragRef.current.moved = true;
      if (dragRef.current.moved) {
        cameraRef.current.x = dragRef.current.camX + dx;
        cameraRef.current.y = dragRef.current.camY + dy;
        clampCamera(cameraRef.current);
      }
    }
    if (e.pointerType === 'mouse' && !touchTarget) updateHover(e.clientX, e.clientY);
  };

  const finishPointer = (pointerId: number) => {
    const pointers = pointersRef.current;
    if (!pointers.delete(pointerId)) return false;
    const wasTap = !multiGestureRef.current && !dragRef.current.moved;
    if (pointers.size) {
      const remaining = pointers.values().next().value;
      if (remaining) startDrag(remaining.x, remaining.y, true);
    } else {
      dragRef.current.active = false;
      multiGestureRef.current = false;
    }
    return wasTap;
  };

  const placeAt = (gx: number, gy: number) => {
    if (!activePlacementDefId || inputDisabled) return;
    const res = relocateFacilityUid
      ? engine.relocateFacility(relocateFacilityUid, gx, gy, rotation)
      : engine.placeFacility(activePlacementDefId, gx, gy, rotation);
    if (res.ok) {
      setTouchTarget(null);
      hoverTileRef.current = null;
      setHoverCombos([]);
    }
    onPlaced(res);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!finishPointer(e.pointerId) || inputDisabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const { gx, gy } = screenToGridTile(e.clientX, e.clientY, rect, cameraRef.current);
    if (activePlacementDefId) {
      if (e.pointerType !== 'mouse' || isCompact()) {
        if (gx >= 0 && gy >= 0 && gx < GRID_SIZE && gy < GRID_SIZE) {
          updateHover(e.clientX, e.clientY);
          setTouchTarget({ x: gx, y: gy });
        } else {
          hoverTileRef.current = null;
          setTouchTarget(null);
          setHoverCombos([]);
        }
      } else {
        placeAt(gx, gy);
      }
      return;
    }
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
    const canvas = canvasRef.current;
    if (canvas) cameraRef.current = { ...getDefaultCamera(canvas.clientWidth, canvas.clientHeight), heading: cameraRef.current.heading ?? 0 };
  };

  const turnView = (delta: number) => {
    const canvas = canvasRef.current;
    if (!canvas || inputDisabled || pointersRef.current.size) return;
    cameraRef.current = rotateCameraView(cameraRef.current, canvas.clientWidth, canvas.clientHeight, delta);
    clampCamera(cameraRef.current);
    setHeading(cameraRef.current.heading ?? 0);
    // A chosen touch target is a world tile and remains selected across a turn.
    if (!touchTarget) {
      hoverTileRef.current = null;
      setHoverCombos([]);
    }
  };

  const activeDef = activePlacementDefId ? FACILITY_MAP[activePlacementDefId] : null;

  const targetCheck = touchTarget && activePlacementDefId
    ? engine.canPlaceFacility(activePlacementDefId, touchTarget.x, touchTarget.y, rotation, relocateFacilityUid || undefined)
    : null;
  const canConfirm = Boolean(targetCheck?.ok && (relocateFacilityUid || (activeDef && engine.state.cash >= activeDef.cost)));

  return (
    <div className="arcade-floor relative w-full h-full overflow-hidden">
      <canvas
        ref={canvasRef}
        data-testid="arcade-floor"
        data-heading={HEADINGS[heading]}
        aria-label="Arcade floor. Drag to pan, pinch to zoom, Q and E rotate view, tap cabinets to inspect."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={(e) => { finishPointer(e.pointerId); }}
        onLostPointerCapture={(e) => { finishPointer(e.pointerId); }}
        onWheel={handleWheel}
        className={`block w-full h-full touch-none ${
          activePlacementDefId ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* Active Placement Mode Bar */}
      {activeDef && (
        <div className="arcade-placement pointer-events-auto absolute top-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-4 py-2 rounded-lg bg-[#141b29]/95 border border-amber-400/40 shadow-lg text-xs">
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
          <div className={'arcade-confirm ' + (touchTarget ? 'has-target' : '')}>
            <span className="text-slate-300 text-[11px]" aria-live="polite">
              {!touchTarget ? 'Tap a tile, then confirm' : !targetCheck?.ok ? (targetCheck?.reason || 'Choose another tile') : !canConfirm ? 'Not enough cash' : 'Ready to place'}
            </span>
            <button type="button" data-testid="confirm-placement" disabled={!canConfirm}
              onClick={() => touchTarget && placeAt(touchTarget.x, touchTarget.y)}
              className="rounded-md bg-amber-500 px-3 text-slate-950 font-bold disabled:opacity-40">
              {relocateFacilityUid ? 'Move here' : 'Place here'}
            </button>
          </div>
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
      <div className="arcade-camera pointer-events-auto absolute right-3 bottom-20 z-10 grid grid-cols-2 gap-1.5">
        <button type="button" aria-label="Rotate view counterclockwise" title="Turn view left (Q)"
          onClick={() => turnView(-1)} className="arcade-camera-button w-10 h-10 flex items-center justify-center rounded-lg bg-[#141b29]/90 border border-white/10 text-slate-200">
          <RotateCcw className="w-4 h-4" />
        </button>
        <button type="button" aria-label="Rotate view clockwise" title="Turn view right (E)"
          onClick={() => turnView(1)} className="arcade-camera-button w-10 h-10 flex items-center justify-center gap-0.5 rounded-lg bg-[#141b29]/90 border border-amber-400/50 text-amber-200">
          <RotateCw className="w-3.5 h-3.5" /><span data-testid="view-heading" aria-live="polite" className="text-[11px] font-bold">{HEADINGS[heading]}</span>
        </button>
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
        <FullscreenButton />
      </div>
    </div>
  );
};
