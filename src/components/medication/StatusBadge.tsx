import {
  Ban,
  CheckCircle2,
  CircleSlash,
  Clock,
  Eye,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { ConfigAvailability } from '@/services/medication.service';
import type { ConfigStatus, MedicationRecordStatus } from '@/types/domain';
import {
  formatConfigStatusLabel,
  formatRecordStatusLabel,
} from '@/utils/format';

const iconClass = 'h-3.5 w-3.5';

export function MedicationRecordStatusBadge({ status }: { status: MedicationRecordStatus }) {
  if (status === 'ADMINISTERED') {
    return (
      <Badge variant="success" icon={<CheckCircle2 className={iconClass} aria-hidden="true" />}>
        {formatRecordStatusLabel(status)}
      </Badge>
    );
  }
  if (status === 'CALCULATED') {
    return (
      <Badge variant="primary" icon={<Eye className={iconClass} aria-hidden="true" />}>
        {formatRecordStatusLabel(status)}
      </Badge>
    );
  }
  if (status === 'CANCELLED') {
    return (
      <Badge variant="danger" icon={<Ban className={iconClass} aria-hidden="true" />}>
        {formatRecordStatusLabel(status)}
      </Badge>
    );
  }
  return (
    <Badge variant="neutral" icon={<CircleSlash className={iconClass} aria-hidden="true" />}>
      {formatRecordStatusLabel(status)}
    </Badge>
  );
}

export function ConfigStatusBadge({ status }: { status: ConfigStatus }) {
  if (status === 'ACTIVE') {
    return (
      <Badge variant="success" icon={<ShieldCheck className={iconClass} aria-hidden="true" />}>
        {formatConfigStatusLabel(status)}
      </Badge>
    );
  }
  if (status === 'VERIFIED') {
    return (
      <Badge variant="primary" icon={<CheckCircle2 className={iconClass} aria-hidden="true" />}>
        {formatConfigStatusLabel(status)}
      </Badge>
    );
  }
  if (status === 'DRAFT') {
    return (
      <Badge variant="warning" icon={<ShieldAlert className={iconClass} aria-hidden="true" />}>
        {formatConfigStatusLabel(status)}
      </Badge>
    );
  }
  return (
    <Badge variant="neutral" icon={<Clock className={iconClass} aria-hidden="true" />}>
      {formatConfigStatusLabel(status)}
    </Badge>
  );
}

export function AvailabilityBadge({ state }: { state: ConfigAvailability }) {
  if (state === 'ACTIVE') {
    return (
      <Badge variant="success" icon={<ShieldCheck className={iconClass} aria-hidden="true" />}>
        Available
      </Badge>
    );
  }
  if (state === 'NO_CONFIGURATION') {
    return (
      <Badge variant="neutral" icon={<ShieldQuestion className={iconClass} aria-hidden="true" />}>
        No configuration
      </Badge>
    );
  }
  return (
    <Badge variant="warning" icon={<ShieldAlert className={iconClass} aria-hidden="true" />}>
      Verification pending
    </Badge>
  );
}
