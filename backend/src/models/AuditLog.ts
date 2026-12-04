import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IAuditLog extends Document {
  actorRole: 'ADMIN' | 'RETAILER' | 'SYSTEM';
  actorId?: Types.ObjectId;
  action: string;
  targetModel?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    actorRole: {
      type: String,
      enum: ['ADMIN', 'RETAILER', 'SYSTEM'],
      required: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    targetModel: {
      type: String,
      trim: true,
    },
    targetId: {
      type: String,
      trim: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
    ipAddress: {
      type: String,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ createdAt: -1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
