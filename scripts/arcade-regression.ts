import assert from 'node:assert/strict';
import { worldToView, viewToWorld, viewRect, turnHeading } from '../src/game/isometricView';
import type { QuarterTurn } from '../src/game/isometricView';
import { CabinetEffects, cabinetImpact } from '../src/minigames/cabinetEffects';
import type { MicrogameEngine, MicrogameStatus } from '../src/minigames/types';

for(const heading of [0,1,2,3] as QuarterTurn[]){
  for(let y=0;y<24;y++)for(let x=0;x<24;x++){
    const v=worldToView(x+.5,y+.5,heading,24);
    const p=viewToWorld(v.x,v.y,heading,24);
    assert.deepEqual(p,{x:x+.5,y:y+.5});
    const tile=viewRect(x,y,1,1,heading,24);
    assert.equal(tile.x,Math.floor(v.x));assert.equal(tile.y,Math.floor(v.y));
    assert.equal(tile.w,1);assert.equal(tile.h,1);
  }
  const box=viewRect(4,7,2,3,heading,24);
  assert.equal(box.w,heading%2?3:2);
  assert.equal(box.h,heading%2?2:3);
}
let h:QuarterTurn=0;
for(let i=0;i<4;i++)h=turnHeading(h,1);
assert.equal(h,0);
assert.equal(turnHeading(0,-1),3);

let st:MicrogameStatus={score:0,level:1,hudRight:'',isOver:false,summary:''};
const game:MicrogameEngine={width:480,height:360,reset(){},update(){},render(){},onAction(){},getStatus(){return st;}};
const fx=new CabinetEffects('#38bdf8',96);
let fills=0,arcs=0,labels=0;
const ctx=new Proxy({} as CanvasRenderingContext2D,{get(_t,key){
  if(key==='measureText')return ()=>({width:36});
  if(key==='fillRect')return ()=>fills++;
  if(key==='arc')return ()=>arcs++;
  if(key==='fillText')return ()=>labels++;
  return ()=>{};
},set(){return true;}});
fx.reset(game);
for(let i=0;i<100;i++)cabinetImpact(game,240,180,'#fbbf24',2.5);
st={...st,score:500};
fx.step(game,st,.016,false);fx.draw(ctx);
assert(fills>0 && fills<=97 && arcs>0 && arcs<=12 && labels===1,'bounded particle and ring burst');
fx.reset(game);fills=arcs=labels=0;fx.draw(ctx);
assert.equal(fills+arcs+labels,0,'restart clears presentation state');
cabinetImpact(game,240,180,'#fbbf24',2.5);
st={...st,score:700};
fx.step(game,st,.016,true);fx.draw(ctx);
assert.equal(arcs,0,'reduced motion suppresses rings');
assert.equal(labels,1,'reduced motion retains score feedback');
assert(fills<=1,'reduced motion suppresses particles');
console.log('PASS 2304 inverse cell projections, rotated rectangles, bounded effects and reset/reduced motion');
