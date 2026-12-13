import type { ServiceRequest } from './api';

export const STATUS: Record<ServiceRequest['status'], { label: string; tone: 'good' | 'warn' | 'bad' | 'neutral' }> = {
  open: { label: 'بانتظار مختص', tone: 'warn' },
  accepted: { label: 'تم القبول', tone: 'good' },
  closed: { label: 'مكتمل', tone: 'neutral' },
  cancelled: { label: 'ملغى', tone: 'neutral' },
};
