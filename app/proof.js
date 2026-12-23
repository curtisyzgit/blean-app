// Vercel's invisible bot check adds a small proof to a request. Only requests that use Claude need one,
// so options, swaps and saving never wait for it.
let needed = 0;

/** Runs one request with the proof attached. */
export async function withProof(work) {
  needed += 1;
  try { return await work(); } finally { needed -= 1; }
}

const TRACK = Symbol('bot check');

/**
 * start() turns the bot check on, which replaces win.fetch. Some browsers and networks block its script.
 * Then the request goes out without the proof after a moment, and the server decides. It never goes out twice.
 */
export function startBotCheck(win, start, patience = 4000) {
  const send = win.fetch.bind(win);
  // The bot check calls this one, once its proof is ready.
  win.fetch = (input, init) => {
    const track = init?.[TRACK];
    if (track?.gone) return new Promise(() => {}); // Too late: it already went out without the proof.
    if (track) Object.assign(track, { gone: true, proved: true });
    return send(input, init);
  };
  start();
  const checked = win.fetch;
  // The page calls this one.
  win.fetch = (input, init) => {
    if (init?.method !== 'POST' || needed === 0) return send(input, init);
    return new Promise((resolve, reject) => {
      const track = { gone: false, proved: false };
      const without = () => { if (!track.gone) { track.gone = true; resolve(send(input, init)); } };
      const timer = setTimeout(without, patience);
      checked(input, { ...init, [TRACK]: track }).then(resolve, (err) => (track.proved ? reject(err) : without())).finally(() => clearTimeout(timer));
    });
  };
}
