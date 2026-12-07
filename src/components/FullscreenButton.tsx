import React, { useEffect, useState } from 'react';
import { Maximize, Minimize } from 'lucide-react';

type SafariDocument = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void | Promise<void> };
type SafariElement = HTMLElement & { webkitRequestFullscreen?: () => void | Promise<void> };

function currentFullscreen() {
  return Boolean(document.fullscreenElement || (document as SafariDocument).webkitFullscreenElement);
}

export function FullscreenButton() {
  const [active, setActive] = useState(currentFullscreen);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const changed = () => { setActive(currentFullscreen()); setMessage(''); };
    document.addEventListener('fullscreenchange', changed);
    document.addEventListener('webkitfullscreenchange', changed);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      document.removeEventListener('webkitfullscreenchange', changed);
    };
  }, []);
  const toggle = async () => {
    const root = document.documentElement as SafariElement;
    const doc = document as SafariDocument;
    try {
      if (currentFullscreen()) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else if (root.requestFullscreen) await root.requestFullscreen();
      else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen();
      else setMessage('Fullscreen is unavailable here. On iOS, try Add to Home Screen.');
    } catch {
      setMessage('The browser denied fullscreen. Try its fullscreen or Add to Home Screen option.');
    }
  };
  return (
    <div className="arcade-fullscreen-wrap relative">
      <button type="button" onClick={toggle} aria-pressed={active}
        aria-label={active ? 'Exit fullscreen' : 'Enter fullscreen'}
        title={active ? 'Exit fullscreen' : 'Enter fullscreen'}
        className="arcade-fullscreen w-10 h-10 flex items-center justify-center rounded-lg bg-[#141b29]/90 hover:bg-slate-700 border border-white/15 text-slate-200">
        {active ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
      </button>
      {message && <button type="button" role="status" onClick={() => setMessage('')}
        className="absolute right-0 bottom-full mb-2 w-48 rounded-lg bg-[#172033] p-2 text-xs text-slate-200 shadow-lg z-50">
        {message} Tap to dismiss.
      </button>}
    </div>
  );
}
