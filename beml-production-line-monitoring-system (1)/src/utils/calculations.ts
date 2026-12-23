import type { ProductionRecord, ShortfallAnalysis, ShortfallStatus } from '../types.ts';

export interface ProductionMetrics {
  shortfallQty: number;
  achievementPct: number;
  goodQty: number;
  rejectionRatePct: number;
  isBelowTarget: boolean;
}

/**
 * Deterministic, safe production calculations with division-by-zero protection.
 */
export function calculateProductionMetrics(
  targetQty: number,
  actualQty: number,
  rejectedQty: number
): ProductionMetrics {
  const safeTarget = Number.isFinite(targetQty) ? Math.max(0, targetQty) : 0;
  const safeActual = Number.isFinite(actualQty) ? Math.max(0, actualQty) : 0;
  const safeRejected = Number.isFinite(rejectedQty)
    ? Math.max(0, Math.min(rejectedQty, safeActual))
    : 0;

  const shortfallQty = Math.max(safeTarget - safeActual, 0);
  const achievementPct =
    safeTarget > 0 ? Number(((safeActual / safeTarget) * 100).toFixed(2)) : 0;
  const goodQty = Math.max(safeActual - safeRejected, 0);
  const rejectionRatePct =
    safeActual > 0 ? Number(((safeRejected / safeActual) * 100).toFixed(2)) : 0;

  return {
    shortfallQty,
    achievementPct,
    goodQty,
    rejectionRatePct,
    isBelowTarget: safeActual < safeTarget,
  };
}

/**
 * Computes the factual summary strictly from recorded data.
 * Never fabricates causes, downtime, production loss, or corrective actions.
 */
export function buildFactualShortfallSummary(
  record: Pick<
    ProductionRecord,
    'target_qty' | 'actual_qty' | 'shortfall_qty' | 'achievement_pct' | 'downtime_minutes'
  >,
  analysis?: Partial<ShortfallAnalysis> | null
): {
  summaryText: string;
  missingFields: string[];
  requiresInvestigation: boolean;
} {
  const missingFields: string[] = [];

  if (record.actual_qty >= record.target_qty) {
    return {
      summaryText: `Production target of ${record.target_qty} units was met with ${record.actual_qty} units achieved (${record.achievement_pct.toFixed(1)}%). No production shortfall recorded.`,
      missingFields: [],
      requiresInvestigation: false,
    };
  }

  const primaryReason =
    analysis?.primary_reason_text?.trim() || analysis?.primary_reason_name?.trim() || '';
  const remarks = analysis?.operator_remarks?.trim() || '';
  const contributing = Array.isArray(analysis?.contributing_reasons)
    ? analysis.contributing_reasons.filter((r) => Boolean(r && r.trim()))
    : [];
  const downtime =
    analysis?.downtime_duration_minutes !== undefined &&
    analysis?.downtime_duration_minutes !== null &&
    analysis.downtime_duration_minutes > 0
      ? analysis.downtime_duration_minutes
      : null;
  const corrective = analysis?.corrective_action?.trim() || '';
  const preventive = analysis?.preventive_action?.trim() || '';
  const respDept = analysis?.responsible_department_name?.trim() || '';
  const respPerson = analysis?.responsible_person?.trim() || '';
  const dueDate = analysis?.expected_resolution_date?.trim() || '';

  if (!primaryReason) missingFields.push('Reason for Shortfall');
  if (!remarks && !primaryReason) missingFields.push('Operator Remarks');

  const sentences: string[] = [];

  sentences.push(
    `The production target of ${record.target_qty} units was missed by ${record.shortfall_qty} units (${record.actual_qty} units achieved, ${record.achievement_pct.toFixed(1)}% achievement).`
  );

  if (primaryReason) {
    let reasonSentence = `The recorded primary reason was ${primaryReason}`;
    if (contributing.length > 0) {
      reasonSentence += ` with contributing factor(s): ${contributing.join(', ')}`;
    }
    if (downtime !== null) {
      reasonSentence += `, with ${downtime} minutes of recorded downtime`;
    }
    reasonSentence += '.';
    sentences.push(reasonSentence);
  } else {
    sentences.push(
      'No primary reason has been recorded yet; further investigation is required before closing this shortfall.'
    );
  }

  if (remarks) {
    sentences.push(`Operator observation: "${remarks}".`);
  } else {
    sentences.push('Detailed operator remarks are pending and must be entered.');
  }

  if (corrective) {
    sentences.push(`Recorded corrective action: ${corrective}.`);
  }

  if (preventive) {
    sentences.push(`Proposed preventive action: ${preventive}.`);
  }

  if (respDept || respPerson) {
    const owner = [respDept, respPerson].filter(Boolean).join(' — ');
    sentences.push(
      `Assigned responsibility: ${owner}${dueDate ? ` (expected resolution: ${dueDate})` : ''}.`
    );
  }

  const requiresInvestigation =
    missingFields.length > 0 ||
    (!corrective &&
      analysis?.resolution_status !== 'Resolved' &&
      analysis?.resolution_status !== 'Target Achieved');

  if (requiresInvestigation && missingFields.length === 0 && !corrective) {
    sentences.push(
      'Further investigation or corrective action planning is required because no corrective action has been recorded yet.'
    );
  }

  return {
    summaryText: sentences.join(' '),
    missingFields,
    requiresInvestigation,
  };
}

export function deriveRecordStatus(
  targetQty: number,
  actualQty: number,
  hasReasonAndRemark: boolean,
  requestedStatus?: ShortfallStatus
): ShortfallStatus {
  if (actualQty >= targetQty) {
    return 'Target Achieved';
  }
  if (!hasReasonAndRemark) {
    return 'Reason Pending';
  }
  const allowedBelowTarget: ShortfallStatus[] = [
    'Target Not Achieved',
    'Under Investigation',
    'Corrective Action in Progress',
    'Resolved',
  ];
  if (requestedStatus && allowedBelowTarget.includes(requestedStatus)) {
    return requestedStatus;
  }
  return 'Target Not Achieved';
}

export function formatMinutesAsHours(minutes: number): string {
  const safe = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 0;
  if (safe < 60) return `${safe} min`;
  const hrs = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
}
