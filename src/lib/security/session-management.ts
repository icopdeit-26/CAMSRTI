import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import type { AppDatabase } from '@/db/client';
import { userSessions } from '@/db/schema';
import { withTenantTransaction } from '@/db/tenant-context';
import { recordAuditEvent } from './audit';
import type { SessionPayload } from './auth';

export async function listOwnSessions(db: AppDatabase, actor: SessionPayload) {
  return withTenantTransaction(db, actor.tenantId, async tx => {
    const rows = await tx.select({id:userSessions.id,createdAt:userSessions.createdAt,
      expiresAt:userSessions.expiresAt,mfaVerified:userSessions.mfaVerified,userAgent:userSessions.userAgent})
      .from(userSessions).where(and(eq(userSessions.userId,actor.sub),eq(userSessions.tenantId,actor.tenantId),
        isNull(userSessions.revokedAt),gt(userSessions.expiresAt,new Date())))
      .orderBy(desc(userSessions.createdAt)).limit(100);
    return rows.map(row=>({...row,current:row.id===actor.sessionId}));
  });
}

export async function revokeOwnSession(db: AppDatabase, actor: SessionPayload, sessionId: string) {
  return withTenantTransaction(db,actor.tenantId,async tx=>{
    const rows=await tx.update(userSessions).set({revokedAt:new Date()})
      .where(and(eq(userSessions.id,sessionId),eq(userSessions.userId,actor.sub),
        eq(userSessions.tenantId,actor.tenantId),isNull(userSessions.revokedAt),gt(userSessions.expiresAt,new Date())))
      .returning({id:userSessions.id});
    if(rows.length!==1)return false;
    await recordAuditEvent(tx,{tenantId:actor.tenantId,actorUserId:actor.sub,actorRole:actor.roleCode,
      action:'auth.session.revoked',entityType:'user_session',entityId:sessionId,
      payload:{selfService:true,current:sessionId===actor.sessionId}});
    return true;
  });
}
