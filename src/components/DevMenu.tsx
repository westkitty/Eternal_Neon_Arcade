import { useEffect, useRef, useState } from 'react';
import { Beaker, Play, Search, X, Check, AlertTriangle } from 'lucide-react';
import { FACILITY_MAP, MINIGAME_LIST } from '../game/catalog';
import { audioEngine } from '../game/audio';
import { MinigameId } from '../game/types';
import { createMicrogameInstance } from '../minigames/registry';
import { CabinetEffects } from '../minigames/cabinetEffects';
import { GAME_W, GAME_H, MicrogameAction, MicrogameInputState, MicrogameStatus } from '../minigames/types';

export type ProbeResult={id:MinigameId;passed:boolean;detail:string};
const blank=():MicrogameInputState=>({left:false,right:false,up:false,down:false,action:false,lane0:false,lane1:false,lane2:false,lane3:false});
function assertStatus(s:MicrogameStatus){
  if(!Number.isFinite(s.score)||!Number.isFinite(s.level)||typeof s.isOver!=='boolean'||typeof s.summary!=='string'||typeof s.hudRight!=='string')throw new Error('Invalid status');
}

// Real engine lifecycle smoke check. No campaign engine or storage is passed in.
export function probeCabinet(id:MinigameId):ProbeResult {
  try {
    return audioEngine.silentProbe(()=>{
      const meta=MINIGAME_LIST.find(g=>g.id===id);
      if(!meta||FACILITY_MAP[meta.facilityId]?.minigameId!==id)throw new Error('Missing buildable cabinet');
      const game=createMicrogameInstance(id);
      if(!game||game.width!==GAME_W||game.height!==GAME_H)throw new Error('Invalid engine dimensions');
      const canvas=document.createElement('canvas');canvas.width=GAME_W;canvas.height=GAME_H;
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error('No canvas context');
      const fx=new CabinetEffects(meta.accent,96);
      game.reset();fx.reset(game);assertStatus(game.getStatus());
      const actions:MicrogameAction[]=['left','right','up','down','fire','rotate','hardDrop','flagToggle','lane0','lane1','lane2','lane3'];
      for(let tick=0;tick<180;tick++){
        if(tick%15===0){
          const a=actions[(tick/15)%actions.length];
          game.onAction(a);
          const x=.25+((tick*17)%50)/100,y=.25+((tick*13)%50)/100;
          game.onPointer?.(x,y,true);game.onClick?.(x,y,false);game.onPointer?.(x,y,false);
        }
        const i=blank();i.left=tick%60<15;i.right=tick%60>=30&&tick%60<45;i.up=tick%60<30;i.action=tick%20<10;
        game.update(1/60,i);
        const status=game.getStatus();assertStatus(status);fx.step(game,status,1/60,false);
        if(tick%15===0){game.render(ctx);fx.draw(ctx);}
        if(status.isOver)break;
      }
      game.reset();fx.reset(game);const reset=game.getStatus();assertStatus(reset);
      if(reset.isOver)throw new Error('Restart remained game-over');
      game.render(ctx);fx.draw(ctx);
      return {id,passed:true,detail:'Construct · input · update · render · reset'};
    });
  }catch(err){return {id,passed:false,detail:err instanceof Error?err.message:String(err)};}
}

export function DevMenu({onClose,onLaunch}:{onClose:()=>void;onLaunch:(id:MinigameId)=>void}) {
  const [query,setQuery]=useState('');
  const [results,setResults]=useState<ProbeResult[]>([]);
  const [running,setRunning]=useState(false);
  const timer=useRef<number|null>(null);
  const generation=useRef(0);
  const panel=useRef<HTMLDivElement>(null);
  const stop=()=>{generation.current++;if(timer.current!==null){window.clearTimeout(timer.current);timer.current=null;}setRunning(false);};
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    panel.current?.querySelector<HTMLElement>('button')?.focus();
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();onClose();}
      if(e.key==='Tab'&&panel.current){
        const all=Array.from(panel.current.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled)'));
        const first=all[0],last=all[all.length-1];
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
      }
    };
    window.addEventListener('keydown',key);
    return ()=>{generation.current++;if(timer.current!==null)window.clearTimeout(timer.current);window.removeEventListener('keydown',key);previous?.focus();};
  },[onClose]);
  const run=()=>{
    if(running)return;
    const token=++generation.current;setResults([]);setRunning(true);
    let index=0;
    const next=()=>{
      if(token!==generation.current)return;
      if(index>=MINIGAME_LIST.length){timer.current=null;setRunning(false);return;}
      const result=probeCabinet(MINIGAME_LIST[index++].id);
      setResults(old=>[...old,result]);timer.current=window.setTimeout(next,12);
    };
    timer.current=window.setTimeout(next,12);
  };
  const map=new Map(results.map(r=>[r.id,r]));
  const visible=MINIGAME_LIST.filter(g=>(g.title+' '+g.genre+' '+g.group).toLowerCase().includes(query.toLowerCase().trim()));
  const passed=results.filter(r=>r.passed).length,failed=results.length-passed;
  return <div className="arcade-dev-overlay">
    <div ref={panel} role="dialog" aria-modal="true" aria-label="Cabinet development menu" data-testid="dev-menu" className="arcade-dev-panel">
      <header className="flex items-center justify-between gap-3 p-3 sm:p-4 border-b border-white/10">
        <div><div className="flex items-center gap-2 text-emerald-300 font-bold text-sm"><Beaker className="w-4 h-4"/> Cabinet development menu</div>
          <p className="text-xs text-slate-400 mt-1">{MINIGAME_LIST.length} cabinets · No unlocks, purchases or campaign rewards</p></div>
        <button type="button" aria-label="Close development menu" onClick={onClose} className="w-11 h-11 rounded-lg border border-white/10 flex items-center justify-center shrink-0"><X className="w-5 h-5"/></button>
      </header>
      <section className="p-3 border-b border-white/10 space-y-2">
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={run} disabled={running} className="h-11 px-4 rounded-lg bg-emerald-400 text-slate-950 font-bold text-xs disabled:opacity-50">Run all cabinet smoke tests</button>
          {running&&<button type="button" onClick={stop} className="h-11 px-3 rounded-lg bg-slate-700 text-xs">Stop tests</button>}
          <span data-testid="dev-test-summary" role="status" className="text-xs text-slate-300">{results.length}/{MINIGAME_LIST.length} tested · {passed} passed · {failed} failed</span>
        </div>
        <progress className="w-full h-2" max={MINIGAME_LIST.length} value={results.length}/>
        <p className="text-[11px] text-slate-400">Runs real game engines offscreen through input, update, drawing and restart checks. Not a full playthrough or difficulty test.</p>
        <label className="flex items-center gap-2 rounded-lg bg-[#0b1120] border border-white/10 px-3"><Search className="w-4 h-4 text-slate-400"/><input aria-label="Search test cabinets" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search games or genres" className="flex-1 min-w-0 h-11 bg-transparent outline-none text-sm"/></label>
      </section>
      <div className="arcade-dev-list p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 content-start">
        {visible.map(g=>{const result=map.get(g.id);return <div key={g.id} className="bg-[#172033] border border-white/10 rounded-lg p-2.5 flex flex-col gap-2" data-testid="dev-cabinet">
          <div className="flex gap-2 items-center"><span className="w-2.5 h-2.5 rounded-full shrink-0" style={{background:g.accent}}/><div className="min-w-0"><div className="text-sm font-semibold text-white">{g.title}</div><div className="text-[11px] text-slate-400">{g.genre}</div></div></div>
          {result&&<p className={'text-[10px] flex items-center gap-1 '+(result.passed?'text-emerald-300':'text-rose-300')}>{result.passed?<Check className="w-3 h-3 shrink-0"/>:<AlertTriangle className="w-3 h-3 shrink-0"/>}{result.passed?'PASS: ':'FAIL: '}{result.detail}</p>}
          <button type="button" disabled={running} onClick={()=>onLaunch(g.id)} aria-label={'Test '+g.title} className="min-h-11 w-full rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center gap-2 text-xs font-bold disabled:opacity-40"><Play className="w-3.5 h-3.5"/>Test cabinet</button>
        </div>;})}
        {!visible.length&&<p className="text-sm text-slate-400">No matching cabinets.</p>}
      </div>
    </div>
  </div>;
}
