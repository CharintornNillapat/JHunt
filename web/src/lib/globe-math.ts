export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TechHub {
  id: string;
  name: string;
  lat: number;
  lon: number;
  isPrimary?: boolean;
}

export const BANGKOK_HUB: TechHub = {
  id: "bangkok",
  name: "Bangkok",
  lat: 13.7563,
  lon: 100.5018,
  isPrimary: true,
};

export const TECH_HUBS: readonly TechHub[] = [
  BANGKOK_HUB,
  { id: "singapore", name: "Singapore", lat: 1.3521, lon: 103.8198 },
  { id: "tokyo", name: "Tokyo", lat: 35.6762, lon: 139.6503 },
  { id: "bengaluru", name: "Bengaluru", lat: 12.9716, lon: 77.5946 },
  { id: "london", name: "London", lat: 51.5072, lon: -0.1276 },
  { id: "san-francisco", name: "San Francisco", lat: 37.7749, lon: -122.4194 },
];

export interface FibonacciSphereData {
  positions: Float32Array;
  weights: Float32Array;
}

export function latLonToVector3(latDeg: number, lonDeg: number, radius: number): Vec3 {
  const phi = ((90 - latDeg) * Math.PI) / 180;
  const theta = ((lonDeg + 180) * Math.PI) / 180;

  return {
    x: -radius * Math.sin(phi) * Math.cos(theta),
    y: radius * Math.cos(phi),
    z: radius * Math.sin(phi) * Math.sin(theta),
  };
}

export function computeInitialGlobeRotation(
  latDeg: number,
  lonDeg: number
): { rotX: number; rotY: number } {
  const unit = latLonToVector3(latDeg, lonDeg, 1);
  const rotY = -Math.atan2(unit.x, unit.z);
  const horizontalMag = Math.hypot(unit.x, unit.z);
  const rotX = Math.atan2(unit.y, horizontalMag);

  return { rotX, rotY };
}

export function generateFibonacciSpherePoints(
  count: number,
  radius: number
): FibonacciSphereData {
  const safeCount = Math.max(0, Math.floor(count));
  const positions = new Float32Array(safeCount * 3);
  const weights = new Float32Array(safeCount);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < safeCount; i++) {
    const ny = safeCount === 1 ? 0 : 1 - (i / (safeCount - 1)) * 2;
    const radial = Math.sqrt(Math.max(0, 1 - ny * ny));
    const angle = goldenAngle * i;
    const nx = Math.cos(angle) * radial;
    const nz = Math.sin(angle) * radial;

    const i3 = i * 3;
    positions[i3] = nx * radius;
    positions[i3 + 1] = ny * radius;
    positions[i3 + 2] = nz * radius;

    const harmonic =
      0.5 +
      0.26 * Math.sin(nx * 5.2 + ny * 3.1) +
      0.16 * Math.cos(nz * 6.4 - nx * 2.7) +
      0.08 * Math.sin((nx + ny + nz) * 9.0);
    weights[i] = Math.max(0.18, Math.min(1.0, harmonic));
  }

  return { positions, weights };
}

export function computeArcControlPoint(
  start: Vec3,
  end: Vec3,
  altitudeFactor = 0.35
): Vec3 {
  const startMag = Math.hypot(start.x, start.y, start.z);
  const endMag = Math.hypot(end.x, end.y, end.z);
  const baseRadius = (startMag + endMag) / 2 || 1;
  const chord = Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z);

  let mx = (start.x + end.x) * 0.5;
  let my = (start.y + end.y) * 0.5;
  let mz = (start.z + end.z) * 0.5;
  let midMag = Math.hypot(mx, my, mz);

  if (midMag < 1e-6) {
    const ax = Math.abs(start.x);
    const ay = Math.abs(start.y);
    const az = Math.abs(start.z);
    if (ax <= ay && ax <= az) {
      mx = 0;
      my = -start.z;
      mz = start.y;
    } else if (ay <= ax && ay <= az) {
      mx = -start.z;
      my = 0;
      mz = start.x;
    } else {
      mx = -start.y;
      my = start.x;
      mz = 0;
    }
    midMag = Math.hypot(mx, my, mz) || 1;
  }

  const lift = Math.max(0.12, altitudeFactor * (chord / (2 * baseRadius)));
  const targetRadius = baseRadius * (1 + lift);
  const scale = targetRadius / midMag;

  return {
    x: mx * scale,
    y: my * scale,
    z: mz * scale,
  };
}

export type RouteMoodKey = "home" | "jobs" | "analytics" | "blueprint";

export interface RouteMood {
  key: RouteMoodKey;
  primaryRgb: [number, number, number];
  secondaryRgb: [number, number, number];
  globeOpacity: number;
  auroraIntensity: number;
  rayIntensity: number;
  motionScale: number;
}

export interface ScrollCameraRig {
  cameraZ: number;
  cameraY: number;
  globeX: number;
  globeY: number;
  globeZ: number;
  extraRotY: number;
  extraRotX: number;
  globeScale: number;
  rayAngle: number;
}

export function getRouteMood(pathname: string | null | undefined): RouteMood {
  const path = (pathname ?? "").trim();

  if (path.startsWith("/blueprints")) {
    return {
      key: "blueprint",
      primaryRgb: [0.09, 0.36, 0.56],
      secondaryRgb: [0.24, 0.27, 0.62],
      globeOpacity: 0.38,
      auroraIntensity: 0.55,
      rayIntensity: 0.35,
      motionScale: 0.45,
    };
  }

  if (path.startsWith("/jobs")) {
    return {
      key: "jobs",
      primaryRgb: [0.06, 0.72, 0.58],
      secondaryRgb: [0.13, 0.83, 0.93],
      globeOpacity: 0.78,
      auroraIntensity: 0.85,
      rayIntensity: 0.65,
      motionScale: 0.8,
    };
  }

  if (path.startsWith("/analytics")) {
    return {
      key: "analytics",
      primaryRgb: [0.22, 0.74, 0.97],
      secondaryRgb: [0.51, 0.55, 0.97],
      globeOpacity: 0.82,
      auroraIntensity: 0.9,
      rayIntensity: 0.72,
      motionScale: 0.85,
    };
  }

  return {
    key: "home",
    primaryRgb: [0.13, 0.83, 0.93],
    secondaryRgb: [0.51, 0.55, 0.97],
    globeOpacity: 1.0,
    auroraIntensity: 1.0,
    rayIntensity: 0.9,
    motionScale: 1.0,
  };
}

export function computeScrollCameraRig(
  scrollProgress: number,
  isMobile: boolean,
  moodKey: RouteMoodKey
): ScrollCameraRig {
  const p = Number.isFinite(scrollProgress)
    ? Math.max(0, Math.min(1, scrollProgress))
    : 0;

  if (isMobile) {
    return {
      cameraZ: 47 + p * 4,
      cameraY: (p - 0.5) * -1.2,
      globeX: 0,
      globeY: 0.6 - p * 1.4,
      globeZ: -4 - p * 1.5,
      extraRotY: p * Math.PI * 0.85,
      extraRotX: (p - 0.5) * 0.2,
      globeScale: moodKey === "blueprint" ? 0.72 : 0.78,
      rayAngle: -0.45 + p * 0.55,
    };
  }

  const startX = moodKey === "blueprint" ? 12.5 : 11.5;
  const sway = Math.sin(p * Math.PI) * -4.2;

  return {
    cameraZ: 37 + p * 7,
    cameraY: (p - 0.5) * -1.8,
    globeX: startX + sway,
    globeY: -0.5 + (p - 0.5) * -1.6,
    globeZ: -p * 2.0,
    extraRotY: p * Math.PI * 0.95,
    extraRotX: (p - 0.5) * 0.24,
    globeScale: moodKey === "blueprint" ? 0.9 : 1.06 - p * 0.12,
    rayAngle: -0.52 + p * 0.72,
  };
}
