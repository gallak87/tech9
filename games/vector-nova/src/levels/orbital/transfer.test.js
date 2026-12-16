import { testCircuitTransfer } from '../circuit-transfer.checks.js';
import createLevel from './index.js';

testCircuitTransfer('Gantry', createLevel({ shape: false }), 'transfer-vector');
