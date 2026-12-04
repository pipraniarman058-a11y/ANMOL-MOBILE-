import { AuditLog } from '../models/AuditLog';
import { Types } from 'mongoose';

export async function logAudit(params: {
  actorRole: 'ADMIN' | 'RETAILER' | 'SYSTEM';
  actorId?: string | Types.ObjectId;
  action: string;
  targetModel?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  try {
    await AuditLog.create({
      actorRole: params.actorRole,
      actorId: params.actorId,
      action: params.action,
      targetModel: params.targetModel,
      targetId: params.targetId,
      metadata: params.metadata,
      ipAddress: params.ipAddress,
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}
