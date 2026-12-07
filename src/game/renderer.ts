import { COMBO_MAP, ENTRANCE_TILE, FACILITY_MAP, GRID_SIZE } from './catalog';
import { ArcadeSimulationEngine, getFacilityFootprint } from './engine';
import {
  drawCustomerSprite,
  drawFacilitySprite,
  drawStaffSprite,
  gridToIso,
  isoToGrid,
  TILE_H,
  TILE_W,
} from './sprites';
import { PlacedFacility } from './types';
import { QuarterTurn, worldToView, viewToWorld, viewRect, turnHeading } from './isometricView';

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  heading?: QuarterTurn;
}

// Keep the same world point beneath the viewport center while snapping the view.
export function rotateCameraView(camera: CameraState, width: number, height: number, delta: number): CameraState {
  const oldHeading = camera.heading ?? 0;
  const heading = turnHeading(oldHeading, delta);
  const v = isoToGrid(-camera.x / camera.zoom, (height * 0.32 - camera.y) / camera.zoom);
  const w = viewToWorld(v.x, v.y, oldHeading, GRID_SIZE);
  const next = worldToView(w.x, w.y, heading, GRID_SIZE);
  const iso = gridToIso(next.x, next.y);
  return { ...camera, heading, x: -iso.x * camera.zoom, y: height * 0.32 - iso.y * camera.zoom };
}

export interface HoverBuildPreview {
  defId: string;
  gx: number;
  gy: number;
  rotation: 0 | 1;
  canPlace: boolean;
  comboIds: string[];
  isRelocate?: boolean;
}

// Compute smooth day-to-night lighting parameters from timeOfDay (0..1)
// 0.00 = 8 AM bright morning, 0.42 = warm golden hour, 0.65 = dusk neon, 0.85 = midnight retro neon
export function getDayNightLighting(timeOfDay: number): {
  nightFactor: number;
  skyTop: string;
  skyBottom: string;
  carpetA: string;
  carpetB: string;
  wallLeft: string;
  wallRight: string;
  tintOverlay: string;
  phaseLabel: string;
} {
  let nightFactor = 0;
  let phaseLabel = 'Morning';
  if (timeOfDay < 0.35) {
    nightFactor = 0.08;
    phaseLabel = 'Morning';
  } else if (timeOfDay < 0.55) {
    nightFactor = 0.08 + ((timeOfDay - 0.35) / 0.2) * 0.32;
    phaseLabel = 'Golden Hour';
  } else if (timeOfDay < 0.74) {
    nightFactor = 0.4 + ((timeOfDay - 0.55) / 0.19) * 0.45;
    phaseLabel = 'Neon Dusk';
  } else {
    nightFactor = 0.85 + Math.sin((timeOfDay - 0.74) * 5) * 0.06;
    phaseLabel = 'Midnight Neon';
  }

  const lerpColor = (a: [number, number, number], b: [number, number, number], t: number) => {
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return `rgb(${r},${g},${bl})`;
  };

  const t = Math.max(0, Math.min(1, nightFactor));
  const skyTop = lerpColor([28, 42, 74], [8, 10, 24], t);
  const skyBottom = lerpColor([58, 76, 118], [18, 16, 42], t);
  const carpetA = lerpColor([43, 56, 86], [22, 22, 46], t);
  const carpetB = lerpColor([36, 48, 74], [17, 17, 38], t);
  const wallLeft = lerpColor([64, 78, 112], [28, 26, 56], t);
  const wallRight = lerpColor([52, 64, 96], [22, 21, 46], t);

  const tintOverlay =
    timeOfDay >= 0.35 && timeOfDay < 0.58
      ? `rgba(245, 158, 11, ${((1 - Math.abs(timeOfDay - 0.46) / 0.12) * 0.12).toFixed(3)})`
      : `rgba(12, 16, 42, ${(t * 0.22).toFixed(3)})`;

  return {
    nightFactor: t,
    skyTop,
    skyBottom,
    carpetA,
    carpetB,
    wallLeft,
    wallRight,
    tintOverlay,
    phaseLabel,
  };
}

export function renderArcadeScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  engine: ArcadeSimulationEngine,
  camera: CameraState,
  selectedFacilityUid: string | null,
  hoverTile: { x: number; y: number } | null,
  buildPreview: HoverBuildPreview | null,
  animTime: number
): void {
  const { state } = engine;
  const heading = camera.heading ?? 0;
  const project = (x: number, y: number) => {
    const p = worldToView(x, y, heading, GRID_SIZE);
    return gridToIso(p.x, p.y);
  };
  const footprint = (x: number, y: number, w: number, h: number) => viewRect(x, y, w, h, heading, GRID_SIZE);
  const tileTop = (x: number, y: number) => {
    const p = footprint(x, y, 1, 1);
    return gridToIso(p.x, p.y);
  };
  const lighting = getDayNightLighting(state.timeOfDay);

  // Sky / backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, lighting.skyTop);
  bg.addColorStop(1, lighting.skyBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle stars in night sky backdrop
  if (lighting.nightFactor > 0.45) {
    ctx.fillStyle = `rgba(248,250,252,${((lighting.nightFactor - 0.45) * 0.7).toFixed(2)})`;
    for (let i = 0; i < 36; i++) {
      const sx = ((i * 197 + 41) % width);
      const sy = ((i * 89 + 23) % Math.max(120, height * 0.45));
      ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1.5, i % 3 === 0 ? 2 : 1.5);
    }
  }

  ctx.save();
  ctx.translate(width / 2 + camera.x, height * 0.18 + camera.y);
  ctx.scale(camera.zoom, camera.zoom);

  // 1. Draw Exterior Foundation Slab & Back Walls (x=0 and y=0 edges)
  const topCorner = gridToIso(0, 0);
  const rightCorner = gridToIso(GRID_SIZE, 0);
  const bottomCorner = gridToIso(GRID_SIZE, GRID_SIZE);
  const leftCorner = gridToIso(0, GRID_SIZE);

  // Thick isometric architectural plinth beneath the 24x24 floor
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(leftCorner.x, leftCorner.y);
  ctx.lineTo(bottomCorner.x, bottomCorner.y);
  ctx.lineTo(bottomCorner.x, bottomCorner.y + 18);
  ctx.lineTo(leftCorner.x, leftCorner.y + 18);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.moveTo(bottomCorner.x, bottomCorner.y);
  ctx.lineTo(rightCorner.x, rightCorner.y);
  ctx.lineTo(rightCorner.x, rightCorner.y + 18);
  ctx.lineTo(bottomCorner.x, bottomCorner.y + 18);
  ctx.closePath();
  ctx.fill();

  // Back-left wall (y=0, x=0..24) & Back-right wall (x=0, y=0..24)
  const wallH = 44;
  ctx.fillStyle = lighting.wallLeft;
  ctx.beginPath();
  ctx.moveTo(topCorner.x, topCorner.y - wallH);
  ctx.lineTo(leftCorner.x, leftCorner.y - wallH);
  ctx.lineTo(leftCorner.x, leftCorner.y);
  ctx.lineTo(topCorner.x, topCorner.y);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = lighting.wallRight;
  ctx.beginPath();
  ctx.moveTo(topCorner.x, topCorner.y - wallH);
  ctx.lineTo(rightCorner.x, rightCorner.y - wallH);
  ctx.lineTo(rightCorner.x, rightCorner.y);
  ctx.lineTo(topCorner.x, topCorner.y);
  ctx.closePath();
  ctx.fill();

  // Glowing horizontal neon wall molding stripes along both back walls
  const neonAlpha = 0.45 + lighting.nightFactor * 0.55;
  ctx.strokeStyle = `rgba(244, 63, 94, ${neonAlpha.toFixed(2)})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(leftCorner.x, leftCorner.y - wallH + 10);
  ctx.lineTo(topCorner.x, topCorner.y - wallH + 10);
  ctx.lineTo(rightCorner.x, rightCorner.y - wallH + 10);
  ctx.stroke();

  ctx.strokeStyle = `rgba(56, 189, 248, ${neonAlpha.toFixed(2)})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftCorner.x, leftCorner.y - wallH + 18);
  ctx.lineTo(topCorner.x, topCorner.y - wallH + 18);
  ctx.lineTo(rightCorner.x, rightCorner.y - wallH + 18);
  ctx.stroke();

  // Glowing Wall Marquee Sign ("ETERNAL ARCADE") on back wall
  const signPt = gridToIso(11, 0);
  ctx.save();
  ctx.translate(signPt.x, signPt.y - 24);
  ctx.fillStyle = '#0b1120';
  ctx.strokeStyle = `rgba(251, 191, 36, ${neonAlpha.toFixed(2)})`;
  ctx.lineWidth = 2;
  ctx.fillRect(-74, -14, 148, 22);
  ctx.strokeRect(-74, -14, 148, 22);
  ctx.fillStyle = lighting.nightFactor > 0.35 ? '#fde047' : '#fbbf24';
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(state.arcadeName.toUpperCase().slice(0, 20), 0, 1);
  ctx.restore();

  // 2. Draw 24x24 Isometric Floor Tiles (Checkered Arcade Carpet + Entrance Mat)
  for (let gy = 0; gy < GRID_SIZE; gy++) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const p = tileTop(gx, gy);
      const isEntranceZone = gx >= 10 && gx <= 13 && gy >= 21;
      const isWalkwayStrip = (gx === 11 || gx === 12) && gy >= 16;
      const isBorder = gx === 0 || gy === 0 || gx === GRID_SIZE - 1 || gy === GRID_SIZE - 1;

      if (isEntranceZone) {
        ctx.fillStyle = (gx + gy) % 2 === 0 ? '#7f1d1d' : '#991b1b';
      } else if (isWalkwayStrip) {
        ctx.fillStyle = (gx + gy) % 2 === 0 ? '#312e81' : '#3730a3';
      } else if (isBorder) {
        ctx.fillStyle = '#1e293b';
      } else {
        ctx.fillStyle = (gx + gy) % 2 === 0 ? lighting.carpetA : lighting.carpetB;
      }

      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + TILE_W / 2, p.y + TILE_H / 2);
      ctx.lineTo(p.x, p.y + TILE_H);
      ctx.lineTo(p.x - TILE_W / 2, p.y + TILE_H / 2);
      ctx.closePath();
      ctx.fill();

      // Subtle arcade carpet geometric flecks on alternating tiles
      if (!isBorder && !isEntranceZone && (gx * 7 + gy * 13) % 5 === 0) {
        ctx.fillStyle =
          (gx + gy) % 3 === 0
            ? 'rgba(56,189,248,0.12)'
            : (gx + gy) % 3 === 1
            ? 'rgba(244,63,94,0.12)'
            : 'rgba(250,204,21,0.11)';
        ctx.fillRect(p.x - 2, p.y + TILE_H / 2 - 1, 4, 2);
      }

      // Faint grid lines (more visible when building)
      if (buildPreview) {
        ctx.strokeStyle = 'rgba(148,163,184,0.18)';
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }
    }
  }

  // Glowing Entrance Welcome Mat Sign at bottom edge
  const entIso = project(ENTRANCE_TILE.x + 1, ENTRANCE_TILE.y + 0.8);
  ctx.fillStyle = `rgba(251, 191, 36, ${(0.5 + lighting.nightFactor * 0.45).toFixed(2)})`;
  ctx.font = 'bold 10px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ENTRANCE', entIso.x, entIso.y + 12);

  // 3. Hover tile highlight (non-build mode)
  if (hoverTile && !buildPreview && hoverTile.x >= 0 && hoverTile.x < GRID_SIZE && hoverTile.y >= 0 && hoverTile.y < GRID_SIZE) {
    const hp = tileTop(hoverTile.x, hoverTile.y);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(hp.x, hp.y);
    ctx.lineTo(hp.x + TILE_W / 2, hp.y + TILE_H / 2);
    ctx.lineTo(hp.x, hp.y + TILE_H);
    ctx.lineTo(hp.x - TILE_W / 2, hp.y + TILE_H / 2);
    ctx.closePath();
    ctx.stroke();
  }

  // 4. Build / Relocate Ghost Footprint + Synergy Combo Connectors
  if (buildPreview) {
    const fp = getFacilityFootprint(buildPreview.defId, buildPreview.rotation);
    for (let dx = 0; dx < fp.w; dx++) {
      for (let dy = 0; dy < fp.h; dy++) {
        const tp = tileTop(buildPreview.gx + dx, buildPreview.gy + dy);
        ctx.fillStyle = buildPreview.canPlace
          ? 'rgba(16, 185, 129, 0.34)'
          : 'rgba(244, 63, 94, 0.38)';
        ctx.strokeStyle = buildPreview.canPlace ? '#34d399' : '#fb7185';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(tp.x, tp.y);
        ctx.lineTo(tp.x + TILE_W / 2, tp.y + TILE_H / 2);
        ctx.lineTo(tp.x, tp.y + TILE_H);
        ctx.lineTo(tp.x - TILE_W / 2, tp.y + TILE_H / 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Highlight potential combo partners with glowing gold lines!
    if (buildPreview.comboIds.length > 0 && buildPreview.canPlace) {
      const originIso = project(buildPreview.gx + fp.w / 2, buildPreview.gy + fp.h / 2);
      for (const other of state.facilities) {
        const hasMatch = buildPreview.comboIds.some((cid) => {
          const c = COMBO_MAP[cid];
          return (
            c &&
            ((c.facilityA === buildPreview.defId && c.facilityB === other.defId) ||
              (c.facilityB === buildPreview.defId && c.facilityA === other.defId))
          );
        });
        if (!hasMatch) continue;
        const ofp = getFacilityFootprint(other.defId, other.rotation);
        const destIso = project(other.x + ofp.w / 2, other.y + ofp.h / 2);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(originIso.x, originIso.y);
        ctx.lineTo(destIso.x, destIso.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  // 5. Depth-sorted renderables (Facilities + Customers + Staff)
  type RenderItem = { depth: number; draw: () => void };
  const items: RenderItem[] = [];

  for (const fac of state.facilities) {
    const def = FACILITY_MAP[fac.defId];
    if (!def) continue;
    const fp = getFacilityFootprint(fac.defId, fac.rotation);
    const v = footprint(fac.x, fac.y, fp.w, fp.h);
    const depth = v.x + v.w + v.y + v.h - 1;
    const bottomPt = gridToIso(v.x + v.w, v.y + v.h);

    items.push({
      depth,
      draw: () => {
        // Selected glow ring under facility
        if (fac.uid === selectedFacilityUid) {
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2.2;
          const topPt = gridToIso(v.x, v.y);
          const rightPt = gridToIso(v.x + v.w, v.y);
          const leftPt = gridToIso(v.x, v.y + v.h);
          ctx.beginPath();
          ctx.moveTo(topPt.x, topPt.y);
          ctx.lineTo(rightPt.x, rightPt.y);
          ctx.lineTo(bottomPt.x, bottomPt.y);
          ctx.lineTo(leftPt.x, leftPt.y);
          ctx.closePath();
          ctx.stroke();
        }

        drawFacilitySprite(ctx, def, bottomPt.x, bottomPt.y, {
          active: fac.activeUsers.length > 0,
          broken: fac.broken,
          golden: fac.goldenSkin,
          level: fac.level,
          time: animTime,
          nightFactor: lighting.nightFactor,
          wTiles: v.w,
          hTiles: v.h,
        });

        // Playable cabinet crisp subtle indicator pip on marquee
        if (def.minigameId && !fac.broken) {
          const py = bottomPt.y - 54;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
          ctx.fillRect(bottomPt.x - 12, py - 6, 24, 11);
          ctx.strokeStyle = def.palette.accent;
          ctx.lineWidth = 1;
          ctx.strokeRect(bottomPt.x - 12, py - 6, 24, 11);
          ctx.fillStyle = def.palette.accent;
          ctx.font = 'bold 7px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('PLAY', bottomPt.x, py + 2);
        }

        // Readable Queue & Capacity Gauge above busy or selected machines
        if (
          def.capacity > 0 &&
          (fac.activeUsers.length > 0 || fac.queue.length > 0 || fac.uid === selectedFacilityUid)
        ) {
          drawCapacityIndicator(ctx, fac, def.capacity, bottomPt.x, bottomPt.y - (def.minigameId ? 65 : 54));
        }
      },
    });
  }

  for (const cust of state.customers) {
    const pos = project(cust.x + 0.5, cust.y + 0.5);
    const faces = ['se', 'sw', 'nw', 'ne'] as const;
    const facing = faces[(faces.indexOf(cust.facing) + heading + 4) % 4];
    items.push({
      depth: pos.y / (TILE_H / 2) - 0.45,
      draw: () => {
        drawCustomerSprite(
          ctx,
          heading === 0 ? cust : { ...cust, facing },
          state.customerProfiles[cust.profileId],
          pos.x,
          pos.y
        );
      },
    });
  }

  for (const st of state.staff) {
    const pos = project(st.x + 0.5, st.y + 0.5);
    items.push({
      depth: pos.y / (TILE_H / 2) - 0.44,
      draw: () => {
        drawStaffSprite(ctx, st, pos.x, pos.y);
      },
    });
  }

  // Ghost sprite preview on top when placing
  if (buildPreview) {
    const def = FACILITY_MAP[buildPreview.defId];
    if (def) {
      const fp = getFacilityFootprint(buildPreview.defId, buildPreview.rotation);
      const v = footprint(buildPreview.gx, buildPreview.gy, fp.w, fp.h);
      const bottomPt = gridToIso(v.x + v.w, v.y + v.h);
      items.push({
        depth: v.x + v.w + v.y + v.h,
        draw: () => {
          ctx.save();
          ctx.globalAlpha = buildPreview.canPlace ? 0.8 : 0.45;
          drawFacilitySprite(ctx, def, bottomPt.x, bottomPt.y, {
            active: true,
            broken: false,
            golden: state.goldenCabinetIds.includes(def.id),
            level: 1,
            time: animTime,
            nightFactor: lighting.nightFactor,
            wTiles: v.w,
            hTiles: v.h,
          });
          ctx.restore();
        },
      });
    }
  }

  items.sort((a, b) => a.depth - b.depth);
  for (const it of items) {
    it.draw();
  }

  // 6. Floating Coin & Combo Popups
  for (const pop of engine.popups) {
    const p = project(pop.x, pop.y);
    const prog = pop.age / pop.duration;
    const py = p.y - 26 - prog * 28;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - prog * prog);
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#090d16';
    ctx.fillText(pop.text, p.x + 1, py + 1);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, p.x, py);
    ctx.restore();
  }

  ctx.restore();

  // 7. Gentle Day-to-Night Screen Atmospheric Wash
  ctx.fillStyle = lighting.tintOverlay;
  ctx.fillRect(0, 0, width, height);
}

function drawCapacityIndicator(
  ctx: CanvasRenderingContext2D,
  fac: PlacedFacility,
  capacity: number,
  cx: number,
  cy: number
): void {
  const showQueue = fac.queue.length > 0;
  const barW = Math.max(26, capacity * 8 + (showQueue ? 18 : 6));
  ctx.fillStyle = 'rgba(11, 15, 25, 0.85)';
  ctx.fillRect(cx - barW / 2, cy - 6, barW, 11);
  ctx.strokeStyle = fac.queue.length >= 3 ? '#f43f5e' : 'rgba(148,163,184,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - barW / 2, cy - 6, barW, 11);

  const startX = cx - barW / 2 + 4;
  for (let i = 0; i < capacity; i++) {
    ctx.fillStyle = i < fac.activeUsers.length ? '#34d399' : '#334155';
    ctx.fillRect(startX + i * 7, cy - 3, 5, 5);
  }
  if (showQueue) {
    ctx.fillStyle = fac.queue.length >= 3 ? '#fb7185' : '#fbbf24';
    ctx.font = 'bold 8px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`+${fac.queue.length}`, startX + capacity * 7 + 2, cy + 2);
  }
}

// Hit test screen coordinates -> facility or grid tile
export function screenToGridTile(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  camera: CameraState
): { gx: number; gy: number } {
  const localX = (clientX - rect.left - (rect.width / 2 + camera.x)) / camera.zoom;
  const localY = (clientY - rect.top - (rect.height * 0.18 + camera.y)) / camera.zoom;
  const raw = isoToGrid(localX, localY);
  const world = viewToWorld(raw.x, raw.y, camera.heading ?? 0, GRID_SIZE);
  return { gx: Math.floor(world.x), gy: Math.floor(world.y) };
}

export function findFacilityAtTile(
  facilities: PlacedFacility[],
  gx: number,
  gy: number
): PlacedFacility | null {
  for (const f of facilities) {
    const fp = getFacilityFootprint(f.defId, f.rotation);
    if (gx >= f.x && gx < f.x + fp.w && gy >= f.y && gy < f.y + fp.h) {
      return f;
    }
  }
  return null;
}
