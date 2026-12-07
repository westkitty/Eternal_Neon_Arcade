import assert from 'node:assert/strict';
import { MINIGAME_LIST, FACILITIES, FACILITY_MAP } from '../src/game/catalog';
import { createMicrogameInstance } from '../src/minigames/registry';
import { audioEngine } from '../src/game/audio';
import type { MicrogameAction, MicrogameInputState } from '../src/minigames/types';

const idle:MicrogameInputState={left:false,right:false,up:false,down:false,action:false,lane0:false,lane1:false,lane2:false,lane3:false};
const tick=(g:ReturnType<typeof createMicrogameInstance>,n:number,i=idle)=>{for(let k=0;k<n;k++)g.update(1/60,i);};
audioEngine.silentProbe(()=>{
  assert.equal(MINIGAME_LIST.length,47);
  assert.equal(new Set(MINIGAME_LIST.map(g=>g.id)).size,47);
  assert.equal(FACILITIES.filter(f=>f.minigameId).length,47);
  for(const m of MINIGAME_LIST){assert.equal(FACILITY_MAP[m.facilityId]?.minigameId,m.id,m.title);const game=createMicrogameInstance(m.id);assert(game);game.reset();assert.equal(game.getStatus().isOver,false);}
  const stacker=createMicrogameInstance('skyline_stacker');tick(stacker,Math.round(240/169*60));stacker.onAction('fire');assert.equal(stacker.getStatus().level,2);assert(stacker.getStatus().score>0);
  const warehouse=createMicrogameInstance('warehouse_wizard');
  const moves:MicrogameAction[]=['right','up','left','right','up','up','left','left','down','right','down','down','left','up'];
  for(const a of moves)warehouse.onAction(a);assert.equal(warehouse.getStatus().level,2);assert(warehouse.getStatus().score>0);
  const moon=createMicrogameInstance('moon_courier');tick(moon,18,{...idle,right:true});assert(moon.getStatus().score>0);
  // Controlled state fixtures exercise the original cargo, tower, catch and cup rules, not full natural playthroughs.
  const salvage=createMicrogameInstance('meteor_salvage');const ss=salvage as unknown as {ship:{x:number;y:number};scrap:{x:number;y:number}[]};ss.ship.x=ss.scrap[0].x;ss.ship.y=ss.scrap[0].y;tick(salvage,1);ss.ship.x=360;ss.ship.y=240;tick(salvage,1);assert(salvage.getStatus().score>=40);
  const garden=createMicrogameInstance('garden_guardians');garden.onAction('fire');const gg=garden as unknown as {enemies:{x:number;hp:number;max:number}[];towers:unknown[]};assert.equal(gg.towers.length,1);gg.enemies=[{x:125,hp:1,max:1}];tick(garden,1);assert(garden.getStatus().score>=20);
  const fishing=createMicrogameInstance('sunset_fishing');const ff=fishing as unknown as {timer:number;meter:number;target:number};fishing.onAction('fire');ff.timer=0;tick(fishing,1);ff.meter=ff.target;fishing.onAction('fire');assert(fishing.getStatus().score>=100);
  const golf=createMicrogameInstance('pocket_putt');golf.onAction('fire');const pg=golf as unknown as {ball:{x:number;y:number;vx:number;vy:number};cup:number[]};assert(pg.ball.vx>0);pg.ball={x:pg.cup[0],y:pg.cup[1],vx:0,vy:0};tick(golf,1);assert.equal(golf.getStatus().level,2);assert(golf.getStatus().score>0);
  console.log('PASS all 47 registered engines and corresponding buildable cabinet definitions; seven Platinum core interaction fixtures');
});
