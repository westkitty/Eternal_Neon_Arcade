import { useRef } from 'react';
import { Sparkles } from 'lucide-react';
export function SecretSparkle({onUnlock}:{onUnlock:()=>void}) {
  const taps=useRef(0);
  const last=useRef(0);
  return <button type="button" className="arcade-secret-sparkle" aria-label="Cabinet sparkle" data-testid="cabinet-sparkle" onClick={()=>{
    const now=performance.now();
    if(now-last.current>4000) taps.current=0;
    last.current=now;
    taps.current++;
    if(taps.current===5){taps.current=0;onUnlock();}
  }}><Sparkles className="w-4 h-4" aria-hidden="true" /></button>;
}
