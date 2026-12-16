import { AuditAction } from '@/common/constants/audit.constants';

export interface AuditEntry {
  action: AuditAction;
  author: { id: string; name: string };
  targetId: string;
  details?: Record<string, unknown>;
}
