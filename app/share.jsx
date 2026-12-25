'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon, IconSwap } from './icons';
import { Change } from './parts';

/** Phones have a share menu with messages, Instagram and Save Image. Computers copy or download instead. */
const hasShareMenu = () => Boolean(navigator.share) && matchMedia('(pointer: coarse)').matches;
/** Closing the share menu without picking anything isn't a mistake. */
const closed = (err) => err?.name === 'AbortError';

/**
 * A preview of the photo, with a button to save it and, for a single day, one to send a link.
 * what: the thing to share, or null when the sheet is closed. draw(what): makes the photo. link(what): the link's address.
 */
export default function ShareSheet({ what, title, draw, link, file, onClose }) {
  const dialog = useRef(null);
  const [last, setLast] = useState(null);
  const [photo, setPhoto] = useState(null); // { url, blob } | { failed }
  const [done, setDone] = useState(null); // 'link' | 'photo'
  const [phone, setPhone] = useState(null); // unknown until the sheet first opens
  if (what && what !== last) { setLast(what); setPhoto(null); setDone(null); }

  useEffect(() => {
    if (!what) { dialog.current.close(); return undefined; }
    if (!dialog.current.open) dialog.current.showModal();
    setPhone(hasShareMenu());
    let [url, gone] = [null, false];
    draw(what).then((blob) => { if (!gone) { url = URL.createObjectURL(blob); setPhoto({ url, blob }); } })
      .catch((err) => { console.error('Could not make the photo:', err); if (!gone) setPhoto({ failed: true }); });
    return () => { gone = true; if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); }; // Keep it while the sheet slides away.
  }, [what]); // eslint-disable-line
  useEffect(() => {
    if (!done) return undefined;
    const timer = setTimeout(() => setDone(null), 2600);
    return () => clearTimeout(timer);
  }, [done]);

  async function sendLink() {
    const url = `${window.location.origin}${link(last)}`;
    try {
      if (phone) await navigator.share({ url });
      else { await navigator.clipboard.writeText(url); setDone('link'); }
    } catch (err) { if (!closed(err)) window.prompt('Copy this link', url); }
  }
  async function savePhoto() {
    const picture = new File([photo.blob], `${file}.jpg`, { type: 'image/jpeg' });
    if (phone && navigator.canShare?.({ files: [picture] })) {
      try { await navigator.share({ files: [picture] }); return; } catch (err) { if (closed(err)) return; }
    }
    const a = Object.assign(document.createElement('a'), { href: photo.url, download: picture.name });
    a.click();
    setDone('photo');
  }
  return (
    <dialog ref={dialog} className="sheet share" aria-labelledby="share-title" onClose={() => { if (!dialog.current?.open) onClose(); }} onClick={(e) => { if (e.target === dialog.current) onClose(); }}>
      {last && (
        <div className="sheet-in">
          <header>
            <h2 id="share-title">{title}</h2>
            <button type="button" className="round" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
          </header>
          <div className="share-photo" aria-live="polite">
            {photo?.url ? <img src={photo.url} alt="The photo you can save" /> : <p>{photo?.failed ? 'The photo didn’t work this time.' : <span className="shimmer">Painting your photo</span>}</p>}
          </div>
          {/* The buttons measure their words, so they wait until the sheet is open. */}
          <div className="share-do">{phone !== null && <>
            {link && <button type="button" className="button" onClick={sendLink}><IconSwap names={['link', 'check']} show={done === 'link' ? 'check' : 'link'} /><Change id={done === 'link' ? 'copied' : String(phone)} fit>{done === 'link' ? 'Link copied' : phone ? 'Send a link' : 'Copy link'}</Change></button>}
            <button type="button" className={link ? 'button' : 'cta'} disabled={!photo?.url} onClick={savePhoto}><IconSwap names={['photo', 'check']} show={done === 'photo' ? 'check' : 'photo'} /><Change id={String(done === 'photo')} fit>{done === 'photo' ? 'Photo saved' : 'Save photo'}</Change></button>
          </>}</div>
        </div>
      )}
    </dialog>
  );
}
