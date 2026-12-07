import { GAME_W, GAME_H, MicrogameEngine, MicrogameStatus } from './types';

type Impact = {x:number; y:number; color:string; strength:number};
type Particle = {x:number; y:number; vx:number; vy:number; life:number; total:number; size:number; color:string};
type Ring = Impact & {life:number; total:number};
type Label = {text:string; color:string; life:number; total:number};
const queues = new WeakMap<MicrogameEngine, Impact[]>();

// Game-owned impacts, consumed once by the presentation layer. No gameplay RNG.
export function cabinetImpact(game:MicrogameEngine,x:number,y:number,color:string,strength=1) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(strength)) return;
  const q=queues.get(game) || [];
  if(q.length<24) q.push({x,y,color,strength:Math.max(.25,Math.min(2.5,strength))});
  queues.set(game,q);
}

export class CabinetEffects {
  private particles:Particle[]=[];
  private rings:Ring[]=[];
  private label:Label|null=null;
  private previousScore=0;
  private previousLevel=0;
  private pendingScore=0;
  private cooldown=0;
  private seed=0x41ca5e;
  private reduced=false;
  constructor(private accent:string, private cap:number) {}
  private random() {
    this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;
    return this.seed/4294967296;
  }
  reset(game:MicrogameEngine) {
    queues.delete(game);
    this.particles=[];
    this.rings=[];
    this.label=null;
    const st=game.getStatus();
    this.previousScore=st.score;
    this.previousLevel=st.level;
    this.pendingScore=0;
    this.cooldown=0;
  }
  private burst(impact:Impact) {
    if(this.reduced) return;
    const count=Math.min(this.cap-this.particles.length, Math.round(13*impact.strength));
    for(let i=0;i<count;i++){
      const a=this.random()*Math.PI*2;
      const speed=(55+this.random()*155)*Math.sqrt(impact.strength);
      const life=.24+this.random()*.46;
      this.particles.push({x:impact.x,y:impact.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life,total:life,size:1.1+this.random()*2.8,color:i%5===0?'#fff1b8':impact.color});
    }
    if(this.rings.length<12){
      const life=.38+.06*impact.strength;
      this.rings.push({...impact,life,total:life});
    }
  }
  step(game:MicrogameEngine, st:MicrogameStatus, dt:number, reduced:boolean) {
    this.reduced=reduced;
    const events=queues.get(game) || [];
    queues.delete(game);
    if(reduced){this.particles=[];this.rings=[];}
    this.cooldown=Math.max(0,this.cooldown-dt);
    const delta=st.score-this.previousScore;
    this.previousScore=st.score;
    if(delta>0) this.pendingScore+=delta;
    const advanced=st.level>this.previousLevel;
    this.previousLevel=st.level;
    for(const event of events) this.burst(event);
    if(advanced){
      this.label={text:'LEVEL '+st.level,color:'#fde68a',life:1.15,total:1.15};
      this.burst({x:GAME_W*.25,y:32,color:'#fde68a',strength:1.8});
      this.burst({x:GAME_W*.75,y:32,color:this.accent,strength:1.8});
    }
    if(this.pendingScore>=15 && this.cooldown<=0 && !advanced){
      const pts=this.pendingScore;
      this.pendingScore=0;
      this.cooldown=.22;
      this.label={text:'+'+pts.toLocaleString(),color:this.accent,life:.72,total:.72};
      // Generic gains celebrate at the cabinet frame, never a fabricated collision.
      if(!events.length) this.burst({x:GAME_W-42,y:35,color:this.accent,strength:pts>=200?1.5:.65});
    }
    for(const p of this.particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=90*dt;p.vx*=Math.exp(-2.1*dt);}
    this.particles=this.particles.filter(p=>p.life>0);
    for(const ring of this.rings)ring.life-=dt;
    this.rings=this.rings.filter(r=>r.life>0);
    if(this.label){this.label.life-=dt;if(this.label.life<=0)this.label=null;}
  }
  draw(ctx:CanvasRenderingContext2D) {
    ctx.save();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.globalCompositeOperation='source-over';
    ctx.globalAlpha=1;
    for(const ring of this.rings){
      const progress=1-ring.life/ring.total;
      ctx.globalAlpha=.55*(1-progress);
      ctx.strokeStyle=ring.color;
      ctx.lineWidth=1+ring.strength*(1-progress);
      ctx.beginPath();
      ctx.arc(ring.x,ring.y,4+progress*31*ring.strength,0,Math.PI*2);
      ctx.stroke();
    }
    for(const p of this.particles){
      ctx.globalAlpha=Math.min(1,p.life/p.total*1.35);
      ctx.strokeStyle=p.color;
      ctx.lineWidth=p.size;
      ctx.beginPath();
      ctx.moveTo(p.x,p.y);
      ctx.lineTo(p.x-p.vx*.026,p.y-p.vy*.026);
      ctx.stroke();
      ctx.fillStyle=p.color;
      ctx.fillRect(p.x-p.size*.5,p.y-p.size*.5,p.size,p.size);
    }
    if(this.label){
      ctx.globalAlpha=this.reduced?1:Math.min(1,this.label.life*3);
      const y=22;
      ctx.font='bold 14px ui-monospace, monospace';
      ctx.textAlign='right';
      const w=ctx.measureText(this.label.text).width+18;
      ctx.fillStyle='rgba(9,14,28,.86)';
      ctx.fillRect(GAME_W-8-w,y-14,w,23);
      ctx.strokeStyle=this.label.color;
      ctx.lineWidth=1;
      ctx.strokeRect(GAME_W-8-w,y-14,w,23);
      ctx.fillStyle=this.label.color;
      ctx.fillText(this.label.text,GAME_W-16,y+3);
    }
    ctx.restore();
  }
}
