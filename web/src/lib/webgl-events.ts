export const JHUNT_WEBGL_PULSE_EVENT = "jhunt:webgl-pulse";

export type WebGLPulseKind =
  | "card-hover"
  | "skill-change"
  | "cta-hover"
  | "route-change"
  | "filter-change";

export interface WebGLPulseDetail {
  kind: WebGLPulseKind;
  intensity: number;
  count?: number;
}

export function dispatchWebGLPulse(detail: WebGLPulseDetail): void {
  if (typeof window === "undefined") return;

  const safeIntensity = Number.isFinite(detail.intensity)
    ? Math.max(0.1, Math.min(1.0, detail.intensity))
    : 0.4;

  window.dispatchEvent(
    new CustomEvent<WebGLPulseDetail>(JHUNT_WEBGL_PULSE_EVENT, {
      detail: {
        ...detail,
        intensity: safeIntensity,
      },
    })
  );
}
