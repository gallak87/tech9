import { parentPort } from 'node:worker_threads';
import { menuCatalog } from './menu-catalog.mjs';

parentPort.postMessage(await menuCatalog());
