import { DockingError } from './cams-journal-contract';
export const MAX_ATTEMPTS=5;
export const RECONCILIATION_FAILURE_COOLDOWN_MS=5*60*1000;
export function reconciliationRetryAt(now:Date):Date {if(!Number.isFinite(now.getTime()))throw new Error('Invalid retry time');return new Date(now.getTime()+RECONCILIATION_FAILURE_COOLDOWN_MS);}
export function retryDelay(attempt:number){return Math.min(3600,30*2**Math.max(0,attempt-1))*1000;}
export function validateReceipt(raw:unknown,expected:{tenantId:string;journalId:string;idempotencyKey:string;payloadHash:string}){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new DockingError('INVALID_ACK');
 const x=raw as Record<string,unknown>;
 if(x.ok!==true||x.tenantId!==expected.tenantId||x.journalId!==expected.journalId||x.idempotencyKey!==expected.idempotencyKey||x.payloadHash!==expected.payloadHash||typeof x.receiptId!=='string'||!x.receiptId||x.receiptId.length>120||typeof x.status!=='string'||!['received','pending_review','rejected','reconciled','mismatch'].includes(x.status)||!(x.remoteJournalId===null||(typeof x.remoteJournalId==='string'&&x.remoteJournalId.length>0&&x.remoteJournalId.length<=120))||(x.status==='received' ? x.remoteJournalId!==null : x.remoteJournalId===null))throw new DockingError('ACK_MISMATCH');
 return {receiptId:x.receiptId,status:x.status,remoteJournalId:x.remoteJournalId as string|null};
}
export function destination(raw:string|undefined){if(!raw)throw new DockingError('RTICORE_URL_REQUIRED',503);let u:URL;try{u=new URL(raw);}catch{throw new DockingError('RTICORE_URL_INVALID',503);}if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/api/finance/cams-docking')throw new DockingError('RTICORE_URL_INVALID',503);return u;}

/** A receipt may acquire a GL ID once, but must never replace or lose a known GL ID. */
export function validateReceiptContinuity(previous:{receiptId:string|null;remoteJournalId:string|null},next:ReturnType<typeof validateReceipt>){
 if(previous.receiptId&&previous.receiptId!==next.receiptId)throw new DockingError('RECEIPT_CHANGED');
 if(previous.remoteJournalId&&previous.remoteJournalId!==next.remoteJournalId)throw new DockingError('REMOTE_JOURNAL_CHANGED');
 return next;
}
