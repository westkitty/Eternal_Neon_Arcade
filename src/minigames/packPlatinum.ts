// Gameplay ports from the Platinum Edition's EXTRA registry.
// Original 720x480 rule coordinates are projected into the shared 480x360 cabinet.
import { audioEngine } from '../game/audio';
import { cabinetImpact } from './cabinetEffects';
import { GAME_W, GAME_H, MicrogameEngine, MicrogameInputState, MicrogameAction, MicrogameStatus } from './types';

const W=720,H=480;
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const rect=(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,color:string)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
const circle=(c:CanvasRenderingContext2D,x:number,y:number,r:number,color:string)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();};
const txt=(c:CanvasRenderingContext2D,s:string,x:number,y:number,color='#e2e8f0',size=16)=>{c.fillStyle=color;c.font='bold '+size+'px ui-monospace, monospace';c.textAlign='center';c.fillText(s,x,y);};
const line=(c:CanvasRenderingContext2D,x:number,y:number,a:number,b:number,color:string,w=2)=>{c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();};
abstract class PlatinumGame implements MicrogameEngine {
  readonly width=GAME_W;readonly height=GAME_H;
  protected score=0;protected level=1;protected over=false;protected elapsed=0;
  protected abstract title:string;protected abstract accent:string;protected abstract info():string;
  protected abstract paint(c:CanvasRenderingContext2D):void;
  abstract reset():void;abstract update(dt:number,input:MicrogameInputState):void;abstract onAction(a:MicrogameAction):void;
  protected base(){this.score=0;this.level=1;this.over=false;this.elapsed=0;}
  protected impact(x:number,y:number,strength=1,color=this.accent){cabinetImpact(this,x*GAME_W/W,y*GAME_H/H,color,strength);}
  protected end(){this.over=true;}
  protected tick(dt:number){this.elapsed+=dt;}
  getStatus():MicrogameStatus{return {score:this.score,level:this.level,hudRight:this.info(),isOver:this.over,summary:this.info()};}
  render(c:CanvasRenderingContext2D){
    c.save();c.scale(GAME_W/W,GAME_H/H);
    const bg=c.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#10192f');bg.addColorStop(1,'#080d1b');c.fillStyle=bg;c.fillRect(0,0,W,H);
    this.paint(c);
    rect(c,0,0,W,36,'#081020');rect(c,0,36,W,2,this.accent);txt(c,this.title,W/2,24,this.accent,21);
    c.restore();
  }
}

export class SkylineStackerGame extends PlatinumGame {
  protected title='SKYLINE STACKER';protected accent='#67e8f9';
  private layers:{x:number;w:number}[]=[];private x=0;private w=240;private dir=1;
  constructor(){super();this.reset();}
  reset(){this.base();this.layers=[{x:240,w:240}];this.x=0;this.w=240;this.dir=1;}
  info(){return 'Floor '+Math.min(18,this.level)+'/18 · Width '+Math.round(this.w);}
  update(dt:number,_i:MicrogameInputState){if(this.over)return;this.tick(dt);this.x+=this.dir*(155+this.level*14)*dt;if(this.x<0){this.x=0;this.dir=1;}if(this.x+this.w>W){this.x=W-this.w;this.dir=-1;}}
  onAction(a:MicrogameAction){if(this.over||a!=='fire')return;const p=this.layers[this.layers.length-1];let left=Math.max(this.x,p.x),overlap=Math.min(this.x+this.w,p.x+p.w)-left;const y=440-this.layers.length*20;
    if(overlap<6){this.impact(this.x+this.w/2,y,2,'#fb7185');this.end();audioEngine.playSfx('error');return;}
    const perfect=Math.abs(this.x-p.x)<5;if(perfect){left=p.x;overlap=p.w;this.score+=50;}else this.score+=Math.round(overlap/4);
    this.impact(left+overlap/2,y,perfect?2.1:1.1,perfect?'#fde68a':this.accent);
    this.layers.push({x:left,w:overlap});this.w=overlap;this.x=0;this.dir=1;this.level++;
    audioEngine.playSfx(perfect?'combo':'drop');if(this.level>=18){this.score+=300;this.end();audioEngine.playSfx('fanfare');}
  }
  onClick(){this.onAction('fire');}
  paint(c:CanvasRenderingContext2D){
    for(let n=0;n<13;n++){const x=n*60,y=330+(n*37)%95;rect(c,x,y,48,440-y,'#152543');rect(c,x+6,y+10,3,440-y-12,'#365073');}
    txt(c,'LINE UP · DROP THE FLOOR',360,65,'#dce9ff',15);
    for(let i=0;i<this.layers.length;i++){const b=this.layers[i],y=440-i*20;rect(c,b.x,y,b.w,17,i%2?'#a855f7':'#0e7490');rect(c,b.x+2,y+2,Math.max(0,b.w-4),3,'#e0f2fe');}
    if(!this.over){const y=440-this.layers.length*20;rect(c,this.x,y,this.w,17,'#67e8f9');rect(c,this.x,y+13,this.w,3,'#e0f2fe');}
    txt(c,'Overhang is lost. Build 18 floors!',360,469,'#c1d4d9',14);
  }
}

const WLEVELS=[['#######','#     #','# .$. #','#  $  #','#  @  #','#######'],['########','#      #','# .  . #','# $  $ #','#   @  #','#      #','########'],['########','#      #','# .  . #','# $  $ #','#  @   #','#      #','########']];
type Pos={x:number;y:number};const key=(x:number,y:number)=>x+','+y;
export class WarehouseWizardGame extends PlatinumGame {
  protected title='WAREHOUSE WIZARD';protected accent='#fbbf24';
  private walls=new Set<string>();private goals=new Set<string>();private boxes=new Set<string>();private p:Pos={x:0,y:0};private undo:{p:Pos;boxes:string[]}[]=[];private rows=0;private cols=0;private moves=0;
  constructor(){super();this.reset();}
  reset(){this.base();this.moves=0;this.load();}
  private load(){const rows=WLEVELS[this.level-1];this.rows=rows.length;this.cols=rows[0].length;this.walls.clear();this.goals.clear();this.boxes.clear();this.undo=[];rows.forEach((row,y)=>[...row].forEach((v,x)=>{const k=key(x,y);if(v==='#')this.walls.add(k);if(v==='.')this.goals.add(k);if(v==='$')this.boxes.add(k);if(v==='@')this.p={x,y};}));}
  info(){return 'Board '+Math.min(3,this.level)+'/3 · Moves '+this.moves;}
  update(_dt:number,_i:MicrogameInputState){}
  onAction(a:MicrogameAction){if(this.over)return;if(a==='rotate'||a==='fire'){const u=this.undo.pop();if(u){this.p=u.p;this.boxes=new Set(u.boxes);audioEngine.playSfx('click');}return;}
    const dx=Number(a==='right')-Number(a==='left'),dy=Number(a==='down')-Number(a==='up');if(!dx&&!dy)return;
    const x=this.p.x+dx,y=this.p.y+dy,k=key(x,y),next=key(x+dx,y+dy);if(this.walls.has(k)||x<0||y<0||x>=this.cols||y>=this.rows)return;
    if(this.boxes.has(k)&&(this.walls.has(next)||this.boxes.has(next)))return;
    this.undo.push({p:{...this.p},boxes:[...this.boxes]});if(this.undo.length>100)this.undo.shift();
    if(this.boxes.has(k)){this.boxes.delete(k);this.boxes.add(next);audioEngine.playSfx('drop');if(this.goals.has(next))this.impact((W-this.cols*46)/2+(x+dx+.5)*46,75+(y+dy+.5)*46,1.4);}
    this.p={x,y};this.moves++;if([...this.goals].every(k=>this.boxes.has(k))){this.score+=Math.max(100,400-this.moves*5);this.level++;this.moves=0;this.impact(360,220,2);audioEngine.playSfx('fanfare');if(this.level>WLEVELS.length){this.score+=300;this.end();}else this.load();}
  }
  onClick(nx:number,ny:number){const x=Math.floor((nx*W-(W-this.cols*46)/2)/46),y=Math.floor((ny*H-75)/46);const dx=x-this.p.x,dy=y-this.p.y;if(Math.abs(dx)+Math.abs(dy)===1)this.onAction(dx===1?'right':dx===-1?'left':dy===1?'down':'up');}
  paint(c:CanvasRenderingContext2D){const sz=46,ox=(W-this.cols*sz)/2,oy=75;
    for(let y=0;y<this.rows;y++)for(let x=0;x<this.cols;x++){const k=key(x,y),px=ox+x*sz,py=oy+y*sz;rect(c,px,py,44,44,this.walls.has(k)?'#48526b':'#283e45');if(this.walls.has(k))rect(c,px+3,py+3,38,4,'#74839e');if(this.goals.has(k)){circle(c,px+22,py+22,11,'#134e4a');circle(c,px+22,py+22,5,'#5eead4');}if(this.boxes.has(k)){rect(c,px+5,py+5,34,34,this.goals.has(k)?'#4ade80':'#b77935');rect(c,px+9,py+9,26,26,this.goals.has(k)?'#15803d':'#fbbf24');line(c,px+9,py+9,px+35,py+35,'#78350f',3);}if(this.p.x===x&&this.p.y===y){rect(c,px+11,py+8,22,28,'#22d3ee');rect(c,px+14,py+10,16,10,'#e0f2fe');}}
    txt(c,this.info(),360,425,'#fff0b7');txt(c,'Move / push · Undo reverses last move',360,458,'#aabfce',14);
  }
}

type Platform={x:number;y:number;w:number};type Hazard={x:number;y:number;base:number;range:number};
export class MoonCourierGame extends PlatinumGame {
  protected title='MOON COURIER';protected accent='#a78bfa';
  private lives=3;private inv=0;private platforms:Platform[]=[];private coins:Pos[]=[];private player={x:50,y:395,vx:0,vy:0,on:false};private door={x:610,y:189};private hazards:Hazard[]=[];
  constructor(){super();this.reset();}
  reset(){this.base();this.lives=3;this.stage();}
  private stage(){this.platforms=[{x:0,y:420,w:720},{x:145,y:355,w:115},{x:305,y:290,w:135},{x:495,y:225,w:160}];this.coins=[{x:95,y:392},{x:200,y:327},{x:365,y:262},{x:565,y:197}];this.player={x:50,y:395,vx:0,vy:0,on:false};this.hazards=[{x:280,y:400,base:280,range:120},{x:360,y:270,base:360,range:50}];this.inv=1;}
  info(){return 'Stage '+Math.min(3,this.level)+'/3 · Lives '+this.lives+' · Cargo '+(4-this.coins.length)+'/4';}
  onAction(a:MicrogameAction){if(!this.over&&(a==='fire'||a==='up')&&this.player.on){this.player.vy=-340;this.player.on=false;this.impact(this.player.x+7,this.player.y+24,.55);audioEngine.playSfx('click');}}
  update(dt:number,i:MicrogameInputState){if(this.over)return;this.tick(dt);const p=this.player;p.vx=(Number(i.right)-Number(i.left))*180;p.vy=Math.min(450,p.vy+750*dt);const previous=p.y;p.x=clamp(p.x+p.vx*dt,10,700);p.y+=p.vy*dt;p.on=false;for(const a of this.platforms){if(p.x+12>a.x&&p.x<a.x+a.w&&previous+24<=a.y+3&&p.y+24>=a.y&&p.vy>=0){p.y=a.y-24;p.vy=0;p.on=true;}}
    this.inv=Math.max(0,this.inv-dt);this.coins=this.coins.filter(v=>{if(Math.abs(v.x-p.x-6)<20&&Math.abs(v.y-p.y-12)<20){this.score+=25;this.impact(v.x,v.y,.9,'#fde68a');audioEngine.playSfx('pickup');return false;}return true;});
    for(let n=0;n<this.hazards.length;n++){const a=this.hazards[n];a.x=a.base+Math.sin(this.elapsed*(1.4+this.level*.2)+n)*a.range;if(this.inv<=0&&Math.abs(a.x-p.x)<18&&Math.abs(a.y-p.y-12)<18){this.impact(p.x,p.y,1.7,'#fb7185');this.lives--;this.inv=2;p.x=50;p.y=395;p.vy=0;audioEngine.playSfx('hit');if(this.lives<=0){this.end();return;}}}
    if(!this.coins.length&&Math.abs(p.x-this.door.x)<24&&Math.abs(p.y-this.door.y)<28){this.score+=200;this.impact(this.door.x,this.door.y,2);this.level++;audioEngine.playSfx('fanfare');if(this.level>3)this.end();else this.stage();}
  }
  paint(c:CanvasRenderingContext2D){for(let i=0;i<45;i++)rect(c,(i*97)%720,45+(i*47)%190,2,2,i%3?'#475569':'#e0e7ff');circle(c,557,90,40,'#fde68a');circle(c,573,80,36,'#10192f');
    for(const p of this.platforms){rect(c,p.x,p.y,p.w,18,'#493f67');rect(c,p.x,p.y,p.w,5,'#6ee7b7');for(let x=p.x+8;x<p.x+p.w-5;x+=25)rect(c,x,p.y+8,8,3,'#a78bfa');}
    for(const v of this.coins){circle(c,v.x,v.y,9,'#f59e0b');circle(c,v.x,v.y,5,'#fff3b5');}
    for(const h of this.hazards){rect(c,h.x-12,h.y-10,24,18,'#fb7185');rect(c,h.x-8,h.y-6,5,4,'#fff1cc');rect(c,h.x+3,h.y-6,5,4,'#fff1cc');}
    rect(c,this.door.x-12,this.door.y-8,24,32,this.coins.length?'#475569':'#6ee7b7');
    const p=this.player;rect(c,p.x,p.y,14,24,this.inv>0&&Math.floor(this.inv*8)%2?'#f4d4ba':'#f472b6');rect(c,p.x+3,p.y+3,8,7,'#e8f5e8');txt(c,'Collect every cargo cell, then reach the airlock',360,465,'#d2ddea',13);
  }
}

type Rock=Pos&{vx:number;vy:number};
export class MeteorSalvageGame extends PlatinumGame {
  protected title='METEOR SALVAGE';protected accent='#5eead4';
  private ship={x:360,y:240,vx:0,vy:0,a:-Math.PI/2};private hull=3;private fuel=100;private cargo=0;private bank=0;private inv=0;private scrap:Pos[]=[];private rocks:Rock[]=[];private thrust=false;
  constructor(){super();this.reset();}
  reset(){this.base();this.ship={x:360,y:240,vx:0,vy:0,a:-Math.PI/2};this.hull=3;this.fuel=100;this.cargo=this.bank=this.inv=0;this.thrust=false;this.spawn();}
  private spawn(){this.scrap=Array.from({length:5},(_,i)=>({x:95+((i*137+this.level*41)%520),y:80+((i*97+this.level*51)%320)}));this.rocks=Array.from({length:3+this.level},(_,i)=>({x:70+(i*139)%570,y:100+(i*73)%300,vx:(i%2?1:-1)*(28+this.level*3),vy:(i%3-1)*20}));}
  info(){return 'Fuel '+Math.ceil(this.fuel)+'% · Hull '+this.hull+' · Cargo '+this.cargo+'/5';}
  onAction(_a:MicrogameAction){}
  update(dt:number,i:MicrogameInputState){if(this.over)return;this.tick(dt);const p=this.ship;p.a+=(Number(i.right)-Number(i.left))*2.8*dt;this.thrust=i.up&&this.fuel>0;if(this.thrust){p.vx+=Math.cos(p.a)*125*dt;p.vy+=Math.sin(p.a)*125*dt;this.fuel=Math.max(0,this.fuel-7*dt);}if(i.down){p.vx*=Math.pow(.2,dt);p.vy*=Math.pow(.2,dt);}p.vx*=Math.pow(.95,dt);p.vy*=Math.pow(.95,dt);p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.x<20||p.x>700){p.vx*=-.7;p.x=clamp(p.x,20,700);}if(p.y<50||p.y>460){p.vy*=-.7;p.y=clamp(p.y,50,460);}
    this.inv=Math.max(0,this.inv-dt);this.scrap=this.scrap.filter(q=>{if(Math.hypot(p.x-q.x,p.y-q.y)<18){this.cargo++;this.impact(q.x,q.y,1,'#fde68a');audioEngine.playSfx('pickup');return false;}return true;});
    for(const rock of this.rocks){rock.x+=rock.vx*dt;rock.y+=rock.vy*dt;if(rock.x<30||rock.x>690){rock.x=clamp(rock.x,30,690);rock.vx*=-1;}if(rock.y<55||rock.y>455){rock.y=clamp(rock.y,55,455);rock.vy*=-1;}if(this.inv<=0&&Math.hypot(p.x-rock.x,p.y-rock.y)<24){this.hull--;this.inv=2;p.vx*=-.5;p.vy*=-.5;this.impact(p.x,p.y,2,'#fb7185');audioEngine.playSfx('explosion');if(this.hull<=0){this.end();return;}}}
    const dock=Math.hypot(p.x-360,p.y-240);if(dock<25&&this.cargo){this.bank+=this.cargo;this.score+=this.cargo*40;this.cargo=0;this.fuel=100;this.impact(360,240,1.8);audioEngine.playSfx('coin');if(this.bank>=this.level*5){this.level++;if(this.level>3){this.score+=300;this.end();}else this.spawn();}}else if(dock<25)this.fuel=Math.min(100,this.fuel+24*dt);
    if(this.fuel<=0&&Math.hypot(p.vx,p.vy)<8&&dock>30)this.end();
  }
  paint(c:CanvasRenderingContext2D){for(let n=0;n<60;n++)rect(c,(n*139)%720,48+(n*71)%420,2,2,n%3?'#547496':'#e4e3ad');c.strokeStyle='#5eead4';c.lineWidth=3;c.beginPath();c.arc(360,240,23,0,Math.PI*2);c.stroke();txt(c,'DOCK',360,244,'#9ee3d2',11);
    for(const q of this.scrap){rect(c,q.x-7,q.y-7,14,14,'#f59e0b');rect(c,q.x-3,q.y-3,6,6,'#fff1b1');}for(const a of this.rocks){circle(c,a.x,a.y,16,'#746679');circle(c,a.x-5,a.y-5,5,'#473e58');}
    const p=this.ship;c.save();c.translate(p.x,p.y);c.rotate(p.a);c.fillStyle='#9bf3e0';c.beginPath();c.moveTo(16,0);c.lineTo(-10,-10);c.lineTo(-6,0);c.lineTo(-10,10);c.closePath();c.fill();if(this.thrust){rect(c,-26,-3,15,6,'#fb923c');rect(c,-18,-2,7,4,'#fde68a');}c.restore();txt(c,'Thrust · Brake · Return five scrap to dock per wave',360,469,'#aebfd2',13);
  }
}

type Tower={i:number;level:number;cool:number;beam:number;target:number};type Enemy={x:number;hp:number;max:number};
export class GardenGuardiansGame extends PlatinumGame {
  protected title='GARDEN GUARDIANS';protected accent='#86efac';
  private sel=0;private towers:Tower[]=[];private enemies:Enemy[]=[];private money=100;private lives=8;private toSpawn=5;private spawnTimer=.8;
  constructor(){super();this.reset();}
  reset(){this.base();this.sel=0;this.towers=[];this.enemies=[];this.money=100;this.lives=8;this.toSpawn=5;this.spawnTimer=.8;}
  info(){return 'Wave '+Math.min(4,this.level)+'/4 · Hearts '+this.lives+' · Seeds '+this.money;}
  onAction(a:MicrogameAction){if(this.over)return;let x=this.sel%6,y=Math.floor(this.sel/6);if(a==='left')x=Math.max(0,x-1);if(a==='right')x=Math.min(5,x+1);if(a==='up')y=Math.max(0,y-1);if(a==='down')y=Math.min(2,y+1);this.sel=y*6+x;if(a==='fire'&&y!==1){const t=this.towers.find(t=>t.i===this.sel),cost=t?45:30;if(this.money>=cost&&(!t||t.level<3)){this.money-=cost;if(t)t.level++;else this.towers.push({i:this.sel,level:1,cool:0,beam:0,target:0});this.impact(125+x*90,120+y*100,1,'#a7f3d0');audioEngine.playSfx('build');}}}
  onClick(nx:number,ny:number){const x=Math.floor((nx*W-85)/90),y=Math.floor((ny*H-80)/100);if(x>=0&&x<6&&y>=0&&y<3){this.sel=y*6+x;this.onAction('fire');}}
  update(dt:number,_i:MicrogameInputState){if(this.over)return;this.tick(dt);if(this.toSpawn>0){this.spawnTimer-=dt;if(this.spawnTimer<=0){const hp=3+this.level*2;this.enemies.push({x:35,hp,max:hp});this.toSpawn--;this.spawnTimer=Math.max(.45,1.2-this.level*.1);}}
    for(const t of this.towers){t.cool-=dt;t.beam=Math.max(0,t.beam-dt);const x=125+(t.i%6)*90,y=120+Math.floor(t.i/6)*100;const target=this.enemies.filter(e=>e.hp>0&&Math.hypot(e.x-x,240-y)<145).sort((a,b)=>b.x-a.x)[0];if(target&&t.cool<=0){target.hp-=t.level;t.cool=.85;t.beam=.15;t.target=target.x;this.impact(target.x,240,.45,'#fde68a');}}
    for(const e of this.enemies)e.x+=(35+this.level*5)*dt;this.enemies=this.enemies.filter(e=>{if(e.hp<=0){this.money+=12;this.score+=20;this.impact(e.x,240,1.3,'#86efac');audioEngine.playSfx('pickup');return false;}if(e.x>690){this.lives--;this.impact(690,240,1,'#fb7185');if(this.lives<=0)this.end();return false;}return true;});
    if(this.toSpawn===0&&!this.enemies.length&&!this.over){this.level++;if(this.level>4){this.score+=300;this.end();}else{this.toSpawn=4+this.level*2;this.spawnTimer=2;this.money+=20;}this.impact(360,240,2);audioEngine.playSfx('fanfare');}
  }
  paint(c:CanvasRenderingContext2D){rect(c,35,214,650,52,'#a16236');for(let y=0;y<3;y++)for(let x=0;x<6;x++){const i=y*6+x,px=85+x*90,py=80+y*100;rect(c,px,py,80,80,y===1?'#8a654b':'#285e4d');if(this.sel===i){c.strokeStyle='#fde68a';c.lineWidth=3;c.strokeRect(px,py,80,80);}}
    for(const t of this.towers){const x=125+(t.i%6)*90,y=120+Math.floor(t.i/6)*100;rect(c,x-14,y-5,28,24,'#b98f6d');circle(c,x,y-12,19,'#4ade80');circle(c,x,y-20,7,'#fde68a');txt(c,String(t.level),x,y+12,'#fff1c4',12);if(t.beam>0)line(c,x,y,t.target,240,'#fff0a9',4);}
    for(const e of this.enemies){rect(c,e.x-12,228,24,24,'#f472b6');rect(c,e.x-7,232,4,4,'#fff');rect(c,e.x+3,232,4,4,'#fff');rect(c,e.x-12,222,24,3,'#574b58');rect(c,e.x-12,222,24*Math.max(0,e.hp/e.max),3,'#baf1a8');}
    txt(c,'Plant 30 seeds · Upgrade 45 · Defend four waves',360,465,'#d6e9d1',13);
  }
}

export class SunsetFishingGame extends PlatinumGame {
  protected title='SUNSET FISHING';protected accent='#fbbf24';
  private phase:'cast'|'wait'|'bite'='cast';private meter=0;private dir=1;private timer=0;private fish=0;private lives=3;private target=.5;
  constructor(){super();this.reset();}
  reset(){this.base();this.phase='cast';this.meter=0;this.dir=1;this.timer=0;this.fish=0;this.lives=3;this.target=.5;}
  info(){return 'Catch '+this.fish+'/5 · Chances '+this.lives;}
  private next(){this.phase='cast';this.meter=0;this.target=.2+Math.random()*.6;this.level=1+Math.floor(this.fish/2);}
  onAction(a:MicrogameAction){if(this.over||a!=='fire')return;if(this.phase==='cast'){this.phase='wait';this.timer=1+Math.random()*2;audioEngine.playSfx('click');this.impact(350,245,.65,'#67e8f9');}else if(this.phase==='bite'){const acc=Math.abs(this.meter-this.target);if(acc<.17){this.score+=Math.round(100+100*(1-acc/.17));this.fish++;this.impact(350,245,2.1,'#fde68a');audioEngine.playSfx('combo');if(this.fish>=5){this.score+=300;this.end();return;}}else{this.lives--;this.impact(350,245,.9,'#fb7185');audioEngine.playSfx('error');}if(this.lives<=0)this.end();else this.next();}}
  onClick(){this.onAction('fire');}
  update(dt:number,_i:MicrogameInputState){if(this.over)return;this.tick(dt);this.meter+=this.dir*dt*(this.phase==='bite'?1.2+this.level*.2:.8);if(this.meter>=1){this.meter=1;this.dir=-1;}if(this.meter<=0){this.meter=0;this.dir=1;}if(this.phase==='wait'){this.timer-=dt;if(this.timer<=0){this.phase='bite';this.timer=2.2;this.impact(350,245,.7,'#67e8f9');audioEngine.playSfx('noteGood');}}else if(this.phase==='bite'){this.timer-=dt;if(this.timer<=0){this.lives--;if(this.lives<=0)this.end();else this.next();}}}
  paint(c:CanvasRenderingContext2D){const sky=c.createLinearGradient(0,38,0,290);sky.addColorStop(0,'#35234d');sky.addColorStop(1,'#fb923c');c.fillStyle=sky;c.fillRect(0,38,720,252);circle(c,552,181,55,'#fde68a');rect(c,0,210,720,270,'#1d7086');for(let i=0;i<11;i++)rect(c,(i*109+Math.sin(this.elapsed+i)*14)%720,230+i*12,48,2,'#74cfce');rect(c,90,180,210,24,'#805d60');rect(c,125,200,18,130,'#805d60');rect(c,215,200,18,130,'#805d60');rect(c,165,128,25,52,'#584e62');rect(c,169,112,18,18,'#f6ca9f');line(c,186,128,350,120,'#f9ebc9');line(c,350,120,350,245,'#f9ebc9');circle(c,350,245+Math.sin(this.elapsed*5)*(this.phase==='bite'?7:2),7,'#fb7185');
    txt(c,this.phase==='cast'?'ACTION: CAST':this.phase==='wait'?'WAIT FOR A BITE...':'BITE! HIT THE GOLD ZONE',360,385,'#fff5cf',19);rect(c,130,405,460,25,'#16394b');if(this.phase==='bite')rect(c,130+460*clamp(this.target-.17,0,1),405,460*.34,25,'#fbbf24');rect(c,126+460*this.meter,400,8,35,'#fff5d5');txt(c,'Catch five fish before three misses',360,462,'#fff3df',13);
  }
}

const COURSES=[{ball:[130,260],cup:[580,260],wall:[300,120,22,195]},{ball:[130,170],cup:[590,345],wall:[345,210,180,22]},{ball:[140,350],cup:[580,120],wall:[300,90,22,210]}];
export class PocketPuttGame extends PlatinumGame {
  protected title='POCKET PUTT';protected accent='#a3e635';
  private hole=0;private strokes=0;private angle=0;private power=.55;private rolling=false;private ball={x:130,y:260,vx:0,vy:0};private cup=[580,260];private wall=[300,120,22,195];
  constructor(){super();this.reset();}
  reset(){this.base();this.hole=0;this.strokes=0;this.course();}
  private course(){const a=COURSES[this.hole];this.ball={x:a.ball[0],y:a.ball[1],vx:0,vy:0};this.cup=a.cup;this.wall=a.wall;this.rolling=false;this.angle=0;this.power=.55;}
  info(){return 'Hole '+Math.min(3,this.hole+1)+'/3 · Strokes '+this.strokes+' · Power '+Math.round(this.power*100)+'%';}
  onAction(a:MicrogameAction){if(this.over||this.rolling)return;if(a==='left')this.angle-=.18;if(a==='right')this.angle+=.18;if(a==='up')this.power=Math.min(1,this.power+.1);if(a==='down')this.power=Math.max(.15,this.power-.1);if(a==='fire'){this.ball.vx=Math.cos(this.angle)*this.power*420;this.ball.vy=Math.sin(this.angle)*this.power*420;this.rolling=true;this.strokes++;this.impact(this.ball.x,this.ball.y,.65,'#e2e8f0');audioEngine.playSfx('paddle');}}
  onClick(nx:number,ny:number){if(!this.rolling&&!this.over)this.angle=Math.atan2(ny*H-this.ball.y,nx*W-this.ball.x);}
  update(dt:number,_i:MicrogameInputState){if(this.over||!this.rolling)return;this.tick(dt);const b=this.ball,w=this.wall,ox=b.x,oy=b.y;b.x+=b.vx*dt;b.y+=b.vy*dt;
    if(b.x<75||b.x>645){b.x=clamp(b.x,75,645);b.vx*=-.75;}if(b.y<75||b.y>405){b.y=clamp(b.y,75,405);b.vy*=-.75;}if(b.x>w[0]-8&&b.x<w[0]+w[2]+8&&b.y>w[1]-8&&b.y<w[1]+w[3]+8){b.x=ox;b.y=oy;if(ox<w[0]||ox>w[0]+w[2])b.vx*=-.8;else b.vy*=-.8;this.impact(b.x,b.y,.55);}
    const drag=Math.pow(.23,dt);b.vx*=drag;b.vy*=drag;const speed=Math.hypot(b.vx,b.vy);
    if(Math.hypot(b.x-this.cup[0],b.y-this.cup[1])<15&&speed<190){this.score+=Math.max(50,350-this.strokes*40);this.impact(this.cup[0],this.cup[1],2.4,'#fde68a');this.hole++;this.level=this.hole+1;audioEngine.playSfx('fanfare');if(this.hole>=3)this.end();else{this.strokes=0;this.course();}return;}
    if(speed<8){b.vx=b.vy=0;this.rolling=false;if(this.strokes>=10)this.end();}
  }
  paint(c:CanvasRenderingContext2D){rect(c,60,60,600,360,'#84a86b');rect(c,70,70,580,340,'#37785c');for(let i=0;i<9;i++)rect(c,70+i*64,70,32,340,'#ffffff0b');const w=this.wall;rect(c,w[0],w[1],w[2],w[3],'#e9b96e');rect(c,w[0]+3,w[1]+3,w[2]-6,w[3]-6,'#a16236');circle(c,this.cup[0],this.cup[1],13,'#0e252d');line(c,this.cup[0],this.cup[1],this.cup[0],this.cup[1]-35,'#f8fafc',2);rect(c,this.cup[0],this.cup[1]-35,19,12,'#fb7185');circle(c,this.ball.x,this.ball.y,8,'#fff4d4');if(!this.rolling&&!this.over){line(c,this.ball.x,this.ball.y,this.ball.x+Math.cos(this.angle)*65*this.power,this.ball.y+Math.sin(this.angle)*65*this.power,'#fff2ad',3);}txt(c,'Aim · Adjust power · Putt',360,460,'#e7f3dc',14);}
}
