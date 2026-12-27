import {z} from 'zod';
export const studentRiskInput=z.object({attendancePct:z.number().finite().min(0).max(100),score:z.number().finite().min(0).max(100)}).strict();
