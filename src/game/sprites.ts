import { ActiveCustomer, CustomerProfile, FacilityDef, StaffMember } from './types';

export const TILE_W = 56;
export const TILE_H = 28;

export function gridToIso(gx: number, gy: number): { x: number; y: number } {
  return {
    x: (gx - gy) * (TILE_W / 2),
    y: (gx + gy) * (TILE_H / 2),
  };
}

export function isoToGrid(sx: number, sy: number): { x: number; y: number } {
  const gx = (sx / (TILE_W / 2) + sy / (TILE_H / 2)) / 2;
  const gy = (sy / (TILE_H / 2) - sx / (TILE_W / 2)) / 2;
  return { x: gx, y: gy };
}

// Helper: draw isometric box with top, left, right faces centered around tile footprint (cx, cy) = bottom corner of footprint
function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  h: number,
  topColor: string,
  leftColor: string,
  rightColor: string,
  strokeColor = 'rgba(0,0,0,0.45)'
): void {
  // Bottom diamond corners: N(cx, cy - ry*2), E(cx + rx, cy - ry), S(cx, cy), W(cx - rx, cy - ry)
  const nX = cx;
  const nY = cy - ry * 2;
  const eX = cx + rx;
  const eY = cy - ry;
  const sX = cx;
  const sY = cy;
  const wX = cx - rx;
  const wY = cy - ry;

  // Left face (W -> S)
  ctx.fillStyle = leftColor;
  ctx.beginPath();
  ctx.moveTo(wX, wY - h);
  ctx.lineTo(sX, sY - h);
  ctx.lineTo(sX, sY);
  ctx.lineTo(wX, wY);
  ctx.closePath();
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Right face (S -> E)
  ctx.fillStyle = rightColor;
  ctx.beginPath();
  ctx.moveTo(sX, sY - h);
  ctx.lineTo(eX, eY - h);
  ctx.lineTo(eX, eY);
  ctx.lineTo(sX, sY);
  ctx.closePath();
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Top face
  ctx.fillStyle = topColor;
  ctx.beginPath();
  ctx.moveTo(nX, nY - h);
  ctx.lineTo(eX, eY - h);
  ctx.lineTo(sX, sY - h);
  ctx.lineTo(wX, wY - h);
  ctx.closePath();
  ctx.fill();
  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function shadeHex(hex: string, pct: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + pct));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + pct));
  const b = Math.max(0, Math.min(255, (num & 255) + pct));
  return `rgb(${r},${g},${b})`;
}

export interface FacilityDrawOpts {
  active: boolean;
  broken: boolean;
  golden: boolean;
  level: number;
  time: number;
  nightFactor: number;
  wTiles: number;
  hTiles: number;
}

export function drawFacilitySprite(
  ctx: CanvasRenderingContext2D,
  def: FacilityDef,
  cx: number,
  cy: number, // bottom-most corner of the isometric footprint
  opts: FacilityDrawOpts
): void {
  const { active, broken, golden, time, nightFactor, wTiles, hTiles } = opts;
  const pal = golden
    ? {
        primary: '#b45309',
        secondary: '#451a03',
        accent: '#fde047',
        screen: def.palette.screen,
      }
    : def.palette;

  const primaryTop = shadeHex(pal.primary, 26);
  const primaryLeft = pal.primary;
  const primaryRight = shadeHex(pal.primary, -26);
  const pulse = 0.72 + Math.sin(time * 5.2 + cx * 0.1) * 0.28;
  const screenGlow = broken ? '#1e293b' : pal.screen;

  // Floor neon glow pool at dusk/night or while actively played
  if (!broken && (nightFactor > 0.25 || active)) {
    const glowStrength = Math.max(active ? 0.26 : 0, nightFactor * 0.34) * pulse;
    const rad = Math.max(wTiles, hTiles) * 26;
    const grad = ctx.createRadialGradient(cx, cy - 10, 2, cx, cy - 10, rad);
    grad.addColorStop(0, `${pal.accent}${Math.round(glowStrength * 255).toString(16).padStart(2, '0')}`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 10, rad, rad * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  switch (def.spriteKind) {
    case 'upright_shooter':
    case 'upright_breaker':
    case 'upright_maze':
    case 'upright_puzzle':
    case 'upright_fighter':
    case 'upright_coop': {
      const isWide = def.spriteKind === 'upright_coop' || def.spriteKind === 'upright_fighter';
      const rx = isWide ? 22 : 17;
      const ry = isWide ? 11 : 8.5;
      // Cabinet base plinth
      drawIsoBox(ctx, cx, cy - 2, rx, ry, 18, primaryTop, primaryLeft, primaryRight);
      // Upper CRT housing (slightly stepped back)
      drawIsoBox(ctx, cx - 2, cy - 20, rx - 2, ry - 1, 20, shadeHex(pal.primary, 32), primaryLeft, primaryRight);
      // Glowing marquee hood on top
      drawIsoBox(ctx, cx - 2, cy - 40, rx - 1, ry, 7, pal.accent, pal.accent, shadeHex(pal.accent, -35));
      // Glowing CRT screen on right-facing front face
      ctx.fillStyle = broken ? '#0f172a' : '#090d16';
      ctx.beginPath();
      ctx.moveTo(cx + 1, cy - 21);
      ctx.lineTo(cx + rx - 4, cy - 21 - (ry - 3));
      ctx.lineTo(cx + rx - 4, cy - 36 - (ry - 3));
      ctx.lineTo(cx + 1, cy - 36);
      ctx.closePath();
      ctx.fill();

      if (!broken) {
        ctx.fillStyle = screenGlow;
        ctx.globalAlpha = active ? 0.95 : 0.72 + Math.sin(time * 4 + cx) * 0.12;
        ctx.beginPath();
        ctx.moveTo(cx + 3, cy - 23);
        ctx.lineTo(cx + rx - 6, cy - 23 - (ry - 4));
        ctx.lineTo(cx + rx - 6, cy - 34 - (ry - 4));
        ctx.lineTo(cx + 3, cy - 34);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;

        // Animated pixel artwork inside CRT
        ctx.fillStyle = '#ffffff';
        const px = cx + 6 + Math.floor(((Math.sin(time * 6 + cy) + 1) * 0.5) * (rx - 14));
        const py = cy - 28 - Math.floor(Math.cos(time * 5 + cx) * 2);
        ctx.fillRect(px, py, 3, 2);
        if (def.spriteKind === 'upright_breaker') {
          ctx.fillStyle = '#fde047';
          ctx.fillRect(cx + 5, cy - 32, 8, 2);
        } else if (def.spriteKind === 'upright_puzzle') {
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(cx + 6, cy - 27, 4, 4);
        }
      }

      // Control deck with joystick ball(s)
      ctx.fillStyle = pal.secondary;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 19);
      ctx.lineTo(cx + rx - 1, cy - 19 - ry);
      ctx.lineTo(cx + rx + 2, cy - 17 - ry);
      ctx.lineTo(cx + 3, cy - 17);
      ctx.closePath();
      ctx.fill();

      // Joysticks
      const sticks = def.spriteKind === 'upright_coop' ? 3 : def.spriteKind === 'upright_fighter' ? 2 : 1;
      for (let s = 0; s < sticks; s++) {
        const jx = cx + 6 + s * 4.5;
        const jy = cy - 19 - s * 2.2;
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(jx, jy - 2, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Side art stripe
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - rx + 4, cy - 10);
      ctx.lineTo(cx - 4, cy - 26);
      ctx.stroke();
      break;
    }

    case 'pinball': {
      // 4 legs
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 16, cy - 8);
      ctx.lineTo(cx - 16, cy - 18);
      ctx.moveTo(cx + 16, cy - 8);
      ctx.lineTo(cx + 16, cy - 18);
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - 12);
      ctx.stroke();
      // Slanted table body
      drawIsoBox(ctx, cx, cy - 10, 21, 10.5, 8, '#1e1b4b', primaryLeft, primaryRight);
      // Illuminated glass playfield with colorful bumpers
      ctx.fillStyle = broken ? '#1e293b' : '#312e81';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 19);
      ctx.lineTo(cx + 17, cy - 27.5);
      ctx.lineTo(cx, cy - 36);
      ctx.lineTo(cx - 17, cy - 27.5);
      ctx.closePath();
      ctx.fill();
      if (!broken) {
        const blink = Math.floor(time * 8) % 3;
        const colors = ['#f43f5e', '#facc15', '#38bdf8'];
        for (let b = 0; b < 3; b++) {
          ctx.fillStyle = colors[(b + blink) % 3];
          ctx.beginPath();
          ctx.arc(cx - 5 + b * 5, cy - 27 + (b === 1 ? -3 : 1), 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
        // Moving silver ball
        const bx = cx + Math.sin(time * 7) * 7;
        const by = cy - 26 + Math.cos(time * 9) * 3;
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(bx, by, 2.2, 2.2);
      }
      // Tall glowing backglass at the back-left corner
      drawIsoBox(ctx, cx - 9, cy - 23, 11, 5.5, 22, pal.accent, primaryLeft, pal.screen);
      break;
    }

    case 'claw_crane': {
      // Base pink/magenta cabinet
      drawIsoBox(ctx, cx, cy - 2, 19, 9.5, 16, primaryTop, primaryLeft, primaryRight);
      // Glass display cube
      drawIsoBox(
        ctx,
        cx,
        cy - 18,
        18,
        9,
        24,
        'rgba(186,230,253,0.28)',
        'rgba(186,230,253,0.18)',
        'rgba(125,211,252,0.24)',
        '#f472b6'
      );
      // Colorful pixel plushies inside
      const plushColors = ['#facc15', '#38bdf8', '#fb7185', '#34d399', '#c084fc'];
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = plushColors[i];
        ctx.beginPath();
        ctx.arc(cx - 8 + i * 4, cy - 21 - (i % 2) * 3, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Animated hanging claw gantry
      const clawX = cx + Math.sin(time * 2.2) * 6;
      const clawDrop = active ? Math.abs(Math.sin(time * 4)) * 7 : 2;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(clawX, cy - 41);
      ctx.lineTo(clawX, cy - 34 + clawDrop);
      ctx.lineTo(clawX - 3, cy - 31 + clawDrop);
      ctx.moveTo(clawX, cy - 34 + clawDrop);
      ctx.lineTo(clawX + 3, cy - 31 + clawDrop);
      ctx.stroke();
      // Top neon cap
      drawIsoBox(ctx, cx, cy - 42, 19, 9.5, 5, pal.accent, pal.primary, primaryRight);
      break;
    }

    case 'rhythm_stage': {
      // Wide low dance platform
      drawIsoBox(ctx, cx, cy - 1, 24, 12, 5, '#1e1b4b', '#312e81', '#0f172a');
      // 4 glowing directional dance pads on the platform
      const padColors = ['#38bdf8', '#f43f5e', '#facc15', '#e879f9'];
      const beatIdx = Math.floor(time * 6) % 4;
      const offsets = [
        [-7, -11],
        [7, -11],
        [0, -7],
        [0, -15],
      ];
      offsets.forEach(([ox, oy], idx) => {
        ctx.fillStyle = !broken && (idx === beatIdx || active) ? padColors[idx] : '#334155';
        ctx.fillRect(cx + ox - 3, cy + oy - 2, 6, 4);
      });
      // Rear vertical sound tower + giant display + neon truss
      drawIsoBox(ctx, cx - 7, cy - 12, 15, 7.5, 34, pal.accent, primaryLeft, primaryRight);
      if (!broken) {
        // Equalizer bars
        for (let b = 0; b < 4; b++) {
          const bh = 4 + Math.abs(Math.sin(time * 9 + b * 1.4)) * 10;
          ctx.fillStyle = padColors[b];
          ctx.fillRect(cx - 2 + b * 3, cy - 22 - bh, 2, bh);
        }
      }
      // Side handrail bars
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 6);
      ctx.lineTo(cx - 12, cy - 20);
      ctx.moveTo(cx + 10, cy - 12);
      ctx.lineTo(cx + 10, cy - 24);
      ctx.stroke();
      break;
    }

    case 'racing_rig': {
      // Racing chassis deck
      drawIsoBox(ctx, cx, cy - 2, 23, 11.5, 9, primaryTop, primaryLeft, primaryRight);
      // Hood & dual monitors at front
      drawIsoBox(ctx, cx - 6, cy - 11, 13, 6.5, 16, '#18181b', primaryLeft, '#09090b');
      if (!broken) {
        // Road horizon on screen
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(cx - 4, cy - 24, 10, 4);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(cx - 4, cy - 20, 10, 4);
      }
      // Bucket racing seat at rear
      drawIsoBox(ctx, cx + 7, cy - 9, 8, 4, 15, '#ef4444', '#b91c1c', '#7f1d1d');
      // Steering wheel
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx + 2, cy - 18, 3.2, 0, Math.PI * 2);
      ctx.stroke();
      // Rear racing spoiler
      ctx.fillStyle = pal.accent;
      ctx.fillRect(cx + 9, cy - 26, 8, 2.5);
      break;
    }

    case 'lightgun_cab': {
      drawIsoBox(ctx, cx, cy - 2, 22, 11, 14, primaryTop, primaryLeft, primaryRight);
      drawIsoBox(ctx, cx - 4, cy - 16, 17, 8.5, 24, '#0f172a', '#334155', '#1e293b');
      if (!broken) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx + 1, cy - 35, 10, 11);
        // Red targeting reticle pulsing
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.2;
        const rx = cx + 6 + Math.sin(time * 5) * 3;
        const ry = cy - 30 + Math.cos(time * 4) * 3;
        ctx.beginPath();
        ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Twin holstered light-guns
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(cx + 4, cy - 17, 4, 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cx + 10, cy - 19, 4, 2);
      break;
    }

    case 'air_hockey': {
      drawIsoBox(ctx, cx, cy - 2, 23, 11.5, 13, '#f8fafc', primaryLeft, primaryRight);
      // Glowing blue ice rink lines
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 20);
      ctx.lineTo(cx + 12, cy - 20);
      ctx.stroke();
      // Moving glowing puck
      const px = cx + Math.sin(time * 8) * 9;
      const py = cy - 20 + Math.cos(time * 11) * 4;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(px, py, 2.3, 0, Math.PI * 2);
      ctx.fill();
      // Overhead LED scoreboard arch
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy - 21);
      ctx.lineTo(cx - 11, cy - 35);
      ctx.lineTo(cx + 11, cy - 35);
      ctx.lineTo(cx + 11, cy - 21);
      ctx.stroke();
      ctx.fillStyle = broken ? '#334155' : '#f43f5e';
      ctx.fillRect(cx - 7, cy - 38, 14, 5);
      break;
    }

    case 'gashapon': {
      drawIsoBox(ctx, cx, cy - 2, 20, 10, 32, primaryTop, primaryLeft, primaryRight);
      // Capsule globes grid
      const capColors = ['#f43f5e', '#facc15', '#38bdf8', '#34d399'];
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 3; col++) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(cx + 2 + col * 5, cy - 17 - row * 10 - col * 2.2, 4, 7);
          ctx.fillStyle = capColors[(row + col) % 4];
          ctx.fillRect(cx + 2 + col * 5, cy - 14 - row * 10 - col * 2.2, 4, 3);
        }
      }
      break;
    }

    case 'vending': {
      drawIsoBox(ctx, cx, cy - 2, 18, 9, 36, '#ef4444', '#dc2626', '#991b1b');
      // Illuminated drink display glass
      ctx.fillStyle = broken ? '#1e293b' : '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy - 16);
      ctx.lineTo(cx + 15, cy - 22.5);
      ctx.lineTo(cx + 15, cy - 39.5);
      ctx.lineTo(cx + 2, cy - 33);
      ctx.closePath();
      ctx.fill();
      // Tiny colorful drink cans
      if (!broken) {
        const cans = ['#ef4444', '#38bdf8', '#facc15', '#22c55e'];
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            ctx.fillStyle = cans[(r + c) % 4];
            ctx.fillRect(cx + 4 + c * 3.5, cy - 20 - r * 4.5 - c * 1.6, 2.2, 3);
          }
        }
      }
      break;
    }

    case 'snack_bar':
    case 'boba_bar':
    case 'ticket_desk': {
      // A dedicated popcorn cart has its own striped box, glass kettle and animated kernels.
      if (def.id === 'popcorn_cart') {
        drawIsoBox(ctx, cx, cy-5, 19, 9.5, 14, '#fff1c5', '#b91c1c', '#7f1d1d');
        ctx.fillStyle='#0f172a';
        for(const off of [-13,13]) {ctx.beginPath();ctx.arc(cx+off,cy-4,5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fbbf24';ctx.fillRect(cx+off-1,cy-5,2,2);ctx.fillStyle='#0f172a';}
        for(let i=0;i<5;i++){ctx.fillStyle=i%2?'#fef3c7':'#dc2626';ctx.fillRect(cx-13+i*5,cy-16-i*.15,4,8);}
        drawIsoBox(ctx,cx,cy-21,16,8,20,'#9f1239','rgba(253,230,138,.25)','rgba(254,243,199,.35)','#fcd34d');
        ctx.fillStyle='#f59e0b';ctx.fillRect(cx-9,cy-30,18,4);
        for(let i=0;i<12;i++){ctx.fillStyle=i%3===0?'#fbbf24':'#fff3cc';ctx.fillRect(cx-10+(i*7)%20,cy-28+(i*3)%4,2.8,2.8);}
        if(!broken) for(let i=0;i<(active?8:4);i++){
          const p=(time*(active?2.8:1.6)+i*.137)%1;
          ctx.fillStyle=i%3===0?'#fde68a':'#fff7df';
          ctx.fillRect(cx-10+(i*13)%20+Math.sin(p*6.28+i)*1.6,cy-27-Math.sin(p*Math.PI)*12,2.3,2.3);
        }
        drawIsoBox(ctx,cx,cy-43,19,9.5,5,'#fef3c7','#dc2626','#991b1b');
        ctx.font='bold 6px ui-monospace, monospace';ctx.textAlign='center';ctx.fillStyle='#fef3c7';ctx.fillText('POP',cx,cy-44);
        break;
      }
      // Counter base
      drawIsoBox(ctx, cx, cy - 2, 23, 11.5, 16, '#f8fafc', primaryLeft, primaryRight);
      // Striped canopy/awning posts
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 18, cy - 18);
      ctx.lineTo(cx - 18, cy - 36);
      ctx.moveTo(cx + 18, cy - 18);
      ctx.lineTo(cx + 18, cy - 36);
      ctx.moveTo(cx, cy - 26);
      ctx.lineTo(cx, cy - 44);
      ctx.stroke();
      // Striped awning roof
      drawIsoBox(ctx, cx, cy - 34, 24, 12, 6, pal.accent, pal.primary, primaryRight);
      // Counter items (slushies / boba cups / prizes)
      const items = def.spriteKind === 'boba_bar' ? ['#f9a8d4', '#fde68a', '#67e8f9'] : ['#facc15', '#ef4444', '#38bdf8'];
      items.forEach((col, idx) => {
        ctx.fillStyle = col;
        ctx.fillRect(cx - 7 + idx * 6, cy - 23 - (idx % 2) * 2, 4, 6);
      });
      if (def.spriteKind === 'snack_bar') {
        ctx.fillStyle='#fff7df';ctx.fillRect(cx+10,cy-27,9,8);
        ctx.fillStyle='#dc2626';ctx.fillRect(cx+11,cy-26,2,7);ctx.fillRect(cx+15,cy-26,2,7);
        for(let i=0;i<5;i++){ctx.fillStyle=i%2?'#fde68a':'#fff7df';ctx.fillRect(cx+9+(i*3)%10,cy-29-(i%2)*2,3,3);}
        if(!broken) for(let i=0;i<(active?5:2);i++){const p=(time*1.8+i*.27)%1;ctx.fillStyle='#fde68a';ctx.fillRect(cx+10+(i*5)%8,cy-30-Math.sin(p*Math.PI)*7,2,2);}
      }
      break;
    }

    case 'console_sofa': {
      // Plush sofa on back-left
      drawIsoBox(ctx, cx + 4, cy - 2, 16, 8, 10, '#6366f1', '#4338ca', '#312e81');
      drawIsoBox(ctx, cx + 8, cy - 8, 11, 5.5, 14, '#818cf8', '#4f46e5', '#3730a3');
      // CRT TV stand facing sofa
      drawIsoBox(ctx, cx - 10, cy - 9, 9, 4.5, 14, '#334155', '#1e293b', '#0f172a');
      if (!broken) {
        ctx.fillStyle = '#60a5fa';
        ctx.fillRect(cx - 12, cy - 23, 7, 6);
      }
      break;
    }

    case 'pc_pods': {
      // Dual cyber desk
      drawIsoBox(ctx, cx, cy - 2, 23, 11.5, 12, '#1e293b', '#0f172a', '#09090b');
      // Twin glowing curved monitors
      drawIsoBox(ctx, cx - 6, cy - 14, 10, 5, 12, '#0e7490', '#06b6d4', '#164e63');
      drawIsoBox(ctx, cx + 6, cy - 14, 10, 5, 12, '#0e7490', '#06b6d4', '#164e63');
      if (!broken) {
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(cx - 9, cy - 25, 6, 6);
        ctx.fillStyle = '#a5f3fc';
        ctx.fillRect(cx + 3, cy - 25, 6, 6);
      }
      // RGB strip
      ctx.strokeStyle = `hsl(${(time * 90) % 360}, 90%, 60%)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 18, cy - 12);
      ctx.lineTo(cx, cy - 3);
      ctx.lineTo(cx + 18, cy - 12);
      ctx.stroke();
      break;
    }

    case 'repair_bench': {
      // Industrial steel workbench
      drawIsoBox(ctx, cx, cy - 2, 21, 10.5, 14, '#64748b', '#475569', '#334155');
      // Back pegboard with tools
      drawIsoBox(ctx, cx - 6, cy - 16, 14, 7, 18, '#334155', '#1e293b', '#0f172a');
      // Oscilloscope glowing monitor
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cx - 8, cy - 28, 7, 5);
      // Warm desk lamp glow
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(cx + 6, cy - 26, 3.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'neon_palm': {
      // Ceramic planter pot
      drawIsoBox(ctx, cx, cy - 2, 11, 5.5, 11, '#475569', '#334155', '#1e293b');
      // Palm trunk & lush green fronds
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 13);
      ctx.lineTo(cx, cy - 28);
      ctx.stroke();
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.5;
      for (let a = 0; a < 5; a++) {
        const ang = -Math.PI + (a * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 28);
        ctx.quadraticCurveTo(
          cx + Math.cos(ang) * 10,
          cy - 36,
          cx + Math.cos(ang) * 15,
          cy - 24 + Math.sin(ang) * 3
        );
        ctx.stroke();
      }
      // Glowing sunset neon arch behind palm
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy - 18, 17, Math.PI, 0);
      ctx.stroke();
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy - 18, 13, Math.PI, 0);
      ctx.stroke();
      break;
    }

    case 'trophy_case': {
      drawIsoBox(ctx, cx, cy - 2, 17, 8.5, 14, '#78350f', '#451a03', '#291002');
      drawIsoBox(
        ctx,
        cx,
        cy - 16,
        15,
        7.5,
        22,
        'rgba(254,243,199,0.22)',
        'rgba(254,243,199,0.14)',
        'rgba(251,191,36,0.18)',
        '#fbbf24'
      );
      // Gleaming golden trophy cup inside
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx, cy - 28, 5, 0, Math.PI);
      ctx.fill();
      ctx.fillRect(cx - 1.5, cy - 24, 3, 5);
      ctx.fillRect(cx - 4, cy - 19, 8, 2);
      // Sparkle star
      if (Math.sin(time * 6) > 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx + 3, cy - 33, 2.5, 2.5);
      }
      break;
    }

    case 'bowling_lane': {
      // Long 2x1 isometric alley footprint
      const rx = wTiles === 2 ? 40 : 28;
      const ry = hTiles === 2 ? 20 : 14;
      drawIsoBox(ctx, cx, cy - 2, rx, ry, 7, '#d97706', '#7c2d12', '#451a03');
      // Glowing UV gutters
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - rx + 8, cy - ry - 4);
      ctx.lineTo(cx + rx - 8, cy - ry - 4);
      ctx.stroke();
      // Pinsetter hood at far end
      drawIsoBox(ctx, cx - rx * 0.42, cy - ry * 0.9, 14, 7, 18, '#312e81', '#4338ca', '#1e1b4b');
      // White bowling pins
      ctx.fillStyle = '#f8fafc';
      for (let p = 0; p < 4; p++) {
        ctx.fillRect(cx - rx * 0.35 + p * 3.5, cy - ry * 0.65 - 6, 2, 5);
      }
      // Rolling glowing ball
      const roll = (time * 0.9) % 1;
      const bx = cx + rx * 0.35 - roll * rx * 0.65;
      const by = cy - ry * 0.85 - 2;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'mini_theater': {
      // 2x2 velvet cinema marquee building
      drawIsoBox(ctx, cx, cy - 4, 48, 24, 34, '#991b1b', '#7f1d1d', '#450a0a');
      // Illuminated theater marquee sign
      drawIsoBox(ctx, cx + 10, cy - 26, 26, 13, 10, '#fbbf24', '#f59e0b', '#b45309');
      // Glowing marquee bulbs
      const bulbPhase = Math.floor(time * 5) % 2;
      for (let b = 0; b < 6; b++) {
        ctx.fillStyle = (b + bulbPhase) % 2 === 0 ? '#fef08a' : '#f43f5e';
        ctx.fillRect(cx - 8 + b * 7, cy - 35 - (b % 2) * 2, 2.5, 2.5);
      }
      // Velvet entrance portal
      ctx.fillStyle = '#09090b';
      ctx.fillRect(cx + 8, cy - 22, 12, 14);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cx - 22, cy - 26, 14, 10);
      break;
    }

    case 'tournament_stage': {
      // 2x2 raised esports arena stage
      drawIsoBox(ctx, cx, cy - 4, 50, 25, 10, '#312e81', '#1e1b4b', '#0f172a');
      // Glowing perimeter strip
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - 48, cy - 29);
      ctx.lineTo(cx, cy - 5);
      ctx.lineTo(cx + 48, cy - 29);
      ctx.stroke();
      // Left & Right competitor desks
      drawIsoBox(ctx, cx - 18, cy - 20, 11, 5.5, 10, '#38bdf8', '#0284c7', '#0369a1');
      drawIsoBox(ctx, cx + 18, cy - 20, 11, 5.5, 10, '#f43f5e', '#e11d48', '#9f1239');
      // Giant overhead Jumbotron truss
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - 28, cy - 32);
      ctx.lineTo(cx - 28, cy - 66);
      ctx.lineTo(cx + 28, cy - 66);
      ctx.lineTo(cx + 28, cy - 32);
      ctx.stroke();
      drawIsoBox(ctx, cx, cy - 54, 24, 9, 18, '#0f172a', '#1e293b', '#09090b');
      if (!broken) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx - 14, cy - 68, 28, 11);
        ctx.fillStyle = '#facc15';
        const barW = 6 + Math.abs(Math.sin(time * 4)) * 16;
        ctx.fillRect(cx - 12, cy - 62, barW, 3);
      }
      break;
    }

    case 'vr_pod': {
      // Sleek dark circular/isometric holo base
      drawIsoBox(ctx, cx, cy - 2, 22, 11, 8, '#1e1b4b', '#0f172a', '#09090b');
      // Floating glowing cyan/magenta holo rings
      const floatY = Math.sin(time * 3.5) * 3;
      ctx.strokeStyle = broken ? '#475569' : '#22d3ee';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 22 + floatY, 16, 8, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = broken ? '#334155' : '#e879f9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 33 - floatY * 0.7, 13, 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Translucent vertical light column
      if (!broken) {
        const g = ctx.createLinearGradient(cx, cy - 42, cx, cy - 10);
        g.addColorStop(0, 'rgba(232,121,249,0.45)');
        g.addColorStop(1, 'rgba(34,211,238,0.12)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - 9, cy - 38, 18, 26);
      }
      break;
    }
  }

  // Golden collector crown shimmer
  if (golden && !broken) {
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(cx, cy - 48 - Math.sin(time * 4) * 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Broken spark/smoke & red alert icon
  if (broken) {
    const puff = (time * 1.8) % 1;
    ctx.fillStyle = `rgba(148,163,184,${(1 - puff) * 0.7})`;
    ctx.beginPath();
    ctx.arc(cx + Math.sin(time * 5) * 4, cy - 36 - puff * 18, 4 + puff * 5, 0, Math.PI * 2);
    ctx.fill();
    // Red warning diamond above broken machine
    const wy = cy - 52 + Math.sin(time * 8) * 2;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(cx, wy - 7);
    ctx.lineTo(cx + 7, wy);
    ctx.lineTo(cx, wy + 7);
    ctx.lineTo(cx - 7, wy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 1, wy - 4, 2, 5);
    ctx.fillRect(cx - 1, wy + 2.5, 2, 2);
  }
}

export function drawCustomerSprite(
  ctx: CanvasRenderingContext2D,
  customer: ActiveCustomer,
  profile: CustomerProfile | undefined,
  sx: number,
  sy: number
): void {
  const app = profile?.appearance || {
    skin: '#f1c27d',
    hair: '#1e293b',
    shirt: '#38bdf8',
    pants: '#1e293b',
    accent: '#fbbf24',
  };
  const isMoving = customer.state === 'walking' || customer.state === 'leaving';
  const isPlaying = customer.state === 'playing';
  const bob = isMoving ? Math.abs(Math.sin(customer.animPhase)) * 3 : isPlaying ? Math.sin(customer.animPhase * 1.4) * 1.5 : 0;

  // Ground drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 1, 6.5, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const legSwing = isMoving ? Math.sin(customer.animPhase) * 2.5 : 0;

  // Legs
  ctx.fillStyle = app.pants;
  ctx.fillRect(sx - 3.5, sy - 7 + legSwing * 0.5, 3, 7);
  ctx.fillRect(sx + 0.5, sy - 7 - legSwing * 0.5, 3, 7);

  // Torso/Jacket
  ctx.fillStyle = app.shirt;
  ctx.fillRect(sx - 4.5, sy - 16 - bob, 9, 9.5);
  // Jacket accent stripe
  ctx.fillStyle = app.accent;
  ctx.fillRect(sx - 1, sy - 15 - bob, 2, 7);

  // Arms animated while playing joystick!
  ctx.fillStyle = app.skin;
  const armY = isPlaying ? sy - 14 - bob + Math.sin(customer.animPhase * 2.5) * 2 : sy - 12 - bob;
  ctx.fillRect(sx - 6.5, armY, 2.2, 5);
  ctx.fillRect(sx + 4.3, armY, 2.2, 5);

  // Head
  ctx.fillStyle = app.skin;
  ctx.fillRect(sx - 4, sy - 23 - bob, 8, 7);
  // Hair cap
  ctx.fillStyle = app.hair;
  ctx.fillRect(sx - 4.5, sy - 25 - bob, 9, 3.5);
  ctx.fillRect(sx - 4.5, sy - 22 - bob, 2, 3);

  // Crisp pixel eyes
  ctx.fillStyle = '#0f172a';
  const eyeOff = customer.facing === 'se' || customer.facing === 'ne' ? 1 : -1;
  ctx.fillRect(sx - 1.5 + eyeOff, sy - 20 - bob, 1.4, 1.6);
  ctx.fillRect(sx + 1.2 + eyeOff, sy - 20 - bob, 1.4, 1.6);

  // Emote bubble (drawn procedurally, no emojis)
  if (customer.emote) {
    const ey = sy - 33 - bob;
    ctx.fillStyle = 'rgba(15,23,42,0.88)';
    ctx.beginPath();
    ctx.arc(sx, ey, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle =
      customer.emote.kind === 'angry'
        ? '#f43f5e'
        : customer.emote.kind === 'trophy'
        ? '#facc15'
        : '#38bdf8';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    if (customer.emote.kind === 'heart') {
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(sx - 2.5, ey - 2, 2, 2);
      ctx.fillRect(sx + 0.5, ey - 2, 2, 2);
      ctx.fillRect(sx - 2, ey, 4, 2);
      ctx.fillRect(sx - 1, ey + 2, 2, 1.5);
    } else if (customer.emote.kind === 'angry') {
      ctx.strokeStyle = '#f43f5e';
      ctx.beginPath();
      ctx.moveTo(sx - 2.5, ey - 2.5);
      ctx.lineTo(sx + 2.5, ey + 2.5);
      ctx.moveTo(sx + 2.5, ey - 2.5);
      ctx.lineTo(sx - 2.5, ey + 2.5);
      ctx.stroke();
    } else if (customer.emote.kind === 'trophy') {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(sx - 2.5, ey - 3, 5, 3);
      ctx.fillRect(sx - 1, ey, 2, 2.5);
    } else {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(sx, ey, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawStaffSprite(
  ctx: CanvasRenderingContext2D,
  staff: StaffMember,
  sx: number,
  sy: number
): void {
  const isMoving = staff.state === 'walking';
  const isWorking = staff.state === 'working';
  const bob = isMoving ? Math.abs(Math.sin(staff.animPhase)) * 3 : isWorking ? Math.sin(staff.animPhase * 2) * 1.5 : 0;

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 1, 7, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dark uniform trousers
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(sx - 3.5, sy - 7, 3, 7);
  ctx.fillRect(sx + 0.5, sy - 7, 3, 7);

  // Staff vest in role color
  ctx.fillStyle = staff.color;
  ctx.fillRect(sx - 5, sy - 16.5 - bob, 10, 10);
  // Crisp white collar/badge
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(sx - 2, sy - 16 - bob, 4, 2.5);

  // Head + visor cap
  ctx.fillStyle = '#f5cfa0';
  ctx.fillRect(sx - 4, sy - 23.5 - bob, 8, 7);
  ctx.fillStyle = staff.color;
  ctx.fillRect(sx - 5, sy - 26 - bob, 10, 3);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(sx - 1.5, sy - 20.5 - bob, 1.4, 1.4);
  ctx.fillRect(sx + 1.5, sy - 20.5 - bob, 1.4, 1.4);

  // Working progress halo
  if (isWorking) {
    ctx.strokeStyle = staff.color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sx, sy - 31 - bob, 4.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// Crisp thumbnail preview for Build Drawer & Cabinet Collection (no emojis!)
export function renderFacilityThumbnail(
  canvas: HTMLCanvasElement,
  def: FacilityDef,
  golden = false
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle dark radial vignette backdrop
  const bg = ctx.createRadialGradient(w / 2, h * 0.55, 4, w / 2, h * 0.55, w * 0.6);
  bg.addColorStop(0, '#1e293b');
  bg.addColorStop(1, '#0b1120');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  const scale = def.width > 1 || def.height > 1 ? 0.52 : 0.92;
  ctx.translate(w / 2, h * 0.82);
  ctx.scale(scale, scale);
  drawFacilitySprite(ctx, def, 0, 0, {
    active: true,
    broken: false,
    golden,
    level: 1,
    time: 1.4,
    nightFactor: 0.75,
    wTiles: def.width,
    hTiles: def.height,
  });
  ctx.restore();
}
