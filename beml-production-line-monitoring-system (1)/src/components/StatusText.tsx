import React from 'react';
import { CheckCircle2, AlertTriangle, Clock, Wrench, Search } from 'lucide-react';
import type { ShortfallStatus } from '../types';

export const StatusLabel: React.FC<{ status: ShortfallStatus | string; lightSurface?: boolean }> = ({
  status,
  lightSurface = false,
}) => {
  switch (status) {
    case 'Target Achieved':
    case 'Resolved':
      return (
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
            lightSurface ? 'text-emerald-700' : 'text-emerald-400'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Target Not Achieved':
      return (
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
            lightSurface ? 'text-rose-700' : 'text-rose-400'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Reason Pending':
      return (
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
            lightSurface ? 'text-red-700' : 'text-red-400'
          }`}
        >
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Under Investigation':
      return (
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
            lightSurface ? 'text-amber-700' : 'text-amber-400'
          }`}
        >
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Corrective Action in Progress':
    default:
      return (
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
            lightSurface ? 'text-sky-700' : 'text-sky-300'
          }`}
        >
          <Wrench className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
  }
};
