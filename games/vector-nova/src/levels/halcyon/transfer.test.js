import { testCircuitTransfer } from '../circuit-transfer.checks.js';
import createLevel from './index.js';

testCircuitTransfer('Foundry', createLevel(), 'vector-sky-exit');
