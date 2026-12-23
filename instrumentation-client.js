import { initBotId } from 'botid/client/core';
import { startBotCheck } from './app/proof';

// Vercel's free, invisible bot check for requests that use Claude.
startBotCheck(window, () => initBotId({ protect: [{ path: '/', method: 'POST' }] }));
