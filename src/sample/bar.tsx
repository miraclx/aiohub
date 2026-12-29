// The one thing the preview shows that a real hub does not: a bar saying what this is, with a way back to the start.
import {useEffect} from 'react';
import {reset} from './fake';

/* A link the preview can't follow: a setup on a server of the made-up hub's (its own, *.example.com, or a made-up public one on
   *.example.net, *.example.org or *.example: src/sample/uptime.json), its refresher, or the web player with this hub's address.
   Not the site itself, wherever it runs. */
const NOWHERE = /(^|\.)example\.(com|net|org)$/;
const made = (host: string) => host !== location.hostname && (NOWHERE.test(host) || host.endsWith('.example') || host === 'web.aiostreams.org');

/* `onReset`: reads the hub again. (A person's own page is reached as on a real hub: their link, on their Invite card.) */
export default function Bar({toast, onReset}: {toast: (text: string) => void; onReset: () => void}) {
  // A link to an address of the made-up hub's has nowhere to go: it says so instead.
  useEffect(() => {
    const stop = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[target="_blank"]') as HTMLAnchorElement | null, host = link ? new URL(link.href).hostname : '';
      if (!link || !made(host)) return;
      event.preventDefault(); event.stopPropagation(); toast('Preview: this opens another site on a real hub');
    };
    document.addEventListener('click', stop, true);
    return () => document.removeEventListener('click', stop, true);
  }, [toast]);
  // What it is, and nothing more (the owner, 27 Dec: "just preview with sample data"). The posters' credit is in the site's footer.
  return <p className="preview-bar">Preview with sample data. Nothing here is saved or sent anywhere. <button type="button" className="link" onClick={() => {reset(); onReset();}}>Reset</button></p>;
}
