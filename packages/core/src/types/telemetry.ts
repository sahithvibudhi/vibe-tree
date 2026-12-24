/** Unset until the user answers. Only granted lets anything be sent */
export type TelemetryConsent = 'unset' | 'granted' | 'denied';

export interface TelemetryStatus {
  /** False when this build or environment never sends usage data */
  available: boolean;
  consent: TelemetryConsent;
}

/** Usage on one day that has not been sent yet */
export interface UsageReport {
  id: string;
  /** Local date, YYYY-MM-DD */
  day: string;
  activeMinutes: number;
  maxParallelTerminals: number;
}
