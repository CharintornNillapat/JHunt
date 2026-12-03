"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import {
  BANGKOK_HUB,
  TECH_HUBS,
  computeArcControlPoint,
  computeInitialGlobeRotation,
  computeScrollCameraRig,
  generateFibonacciSpherePoints,
  getRouteMood,
  latLonToVector3,
  type RouteMood,
} from "@/lib/globe-math";
import {
  JHUNT_WEBGL_PULSE_EVENT,
  type WebGLPulseDetail,
} from "@/lib/webgl-events";

const GLOBE_RADIUS = 13.5;

const BACKDROP_VERTEX_SHADER = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const BACKDROP_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uMouse;
  uniform float uMouseVel;
  uniform float uScroll;
  uniform float uPulse;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uAuroraIntensity;
  uniform float uRayIntensity;
  uniform float uRayAngle;
  uniform float uOpacityScale;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2d(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      val += amp * noise2d(p);
      p = rot * p * 2.02 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 aspectUv = (vUv - 0.5) * vec2(aspect, 1.0);
    vec2 mouseShift = (uMouse - 0.5) * vec2(aspect, 1.0);

    float cursorDist = length(aspectUv - mouseShift);
    float cursorInfluence = (1.0 - smoothstep(0.0, 0.72, cursorDist)) * (0.20 + uMouseVel * 0.55 + uPulse * 0.30);

    vec2 p = aspectUv * 1.28 + vec2(uScroll * 0.28, -uScroll * 0.20);
    vec2 warp1 = vec2(
      fbm(p + vec2(uTime * 0.045, -uTime * 0.032)),
      fbm(p + vec2(5.2 - uTime * 0.038, 1.3 + uTime * 0.028))
    );
    vec2 warp2 = vec2(
      fbm(p + 2.6 * warp1 + vec2(uTime * 0.03, 0.0) + mouseShift * cursorInfluence),
      fbm(p + 2.6 * warp1 + vec2(2.8, -uTime * 0.024))
    );

    float silk = fbm(p + 1.9 * warp2);
    float ribbon = smoothstep(0.24, 0.76, silk);
    float crest = pow(max(smoothstep(0.42, 0.90, silk), 0.0001), 2.0);

    float cs = cos(uRayAngle);
    float sn = sin(uRayAngle);
    vec2 rayUv = mat2(cs, -sn, sn, cs) * (aspectUv - vec2(-0.12, 0.52) - (uMouse - 0.5) * 0.10);
    float beamA = 0.5 + 0.5 * sin(rayUv.x * 7.0 + warp1.x * 2.1 + uTime * 0.22);
    float beamB = 0.5 + 0.5 * sin(rayUv.x * 12.5 - warp2.y * 1.6 - uTime * 0.14);
    float rayMask = smoothstep(0.18, 0.85, beamA * 0.65 + beamB * 0.35);
    float rayFalloff = (1.0 - smoothstep(0.0, 1.45, abs(rayUv.y))) * smoothstep(-0.90, 0.70, -rayUv.x * 0.32 + 0.42);
    float rays = pow(max(rayMask * rayFalloff, 0.0001), 1.45) * uRayIntensity * (1.0 + uPulse * 0.45);

    vec3 baseObsidian = vec3(0.0022, 0.0032, 0.0075);
    vec3 linA = uColorA * uColorA;
    vec3 linB = uColorB * uColorB;
    vec3 silkCol = mix(linB * 0.22, linA * 0.42, ribbon);
    vec3 color = baseObsidian
      + silkCol * (0.20 + crest * 0.48 + uPulse * 0.16) * uAuroraIntensity * uOpacityScale
      + mix(linA, vec3(0.68, 0.84, 0.96), 0.30) * rays * 0.24 * uOpacityScale
      + linA * cursorInfluence * 0.14 * uOpacityScale;

    float grain = (hash21(gl_FragCoord.xy + fract(uTime * 17.3)) - 0.5) / 255.0;
    gl_FragColor = vec4(max(color + grain, vec3(0.0)), 1.0);
  }
`;

const DOTS_VERTEX_SHADER = `
  attribute float aWeight;
  uniform float uPixelRatio;
  uniform float uPulse;
  varying float vWeight;
  varying float vFrontFacing;

  void main() {
    vWeight = aWeight;
    vec3 unitPos = normalize(position);
    vec3 viewNormal = normalize(normalMatrix * unitPos);
    vFrontFacing = clamp(dot(viewNormal, vec3(0.0, 0.0, 1.0)) * 0.5 + 0.5, 0.0, 1.0);

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float baseSize = mix(17.0, 42.0, aWeight) * mix(0.78, 1.22, vFrontFacing) * (1.0 + uPulse * 0.14);
    gl_PointSize = clamp(baseSize * uPixelRatio / max(1.0, -mvPosition.z), 1.6, 10.0);
  }
`;

const DOTS_FRAGMENT_SHADER = `
  uniform float uOpacityScale;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying float vWeight;
  varying float vFrontFacing;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    float alphaCircle = 1.0 - smoothstep(0.30, 0.50, dist);
    if (alphaCircle < 0.01) discard;

    vec3 colIce = vec3(0.878, 0.949, 0.996);

    vec3 baseCol = mix(uColorB, uColorA, smoothstep(0.15, 0.85, vFrontFacing));
    vec3 finalCol = mix(baseCol, colIce, smoothstep(0.55, 1.0, vWeight) * vFrontFacing * 0.78);

    float alpha = alphaCircle * mix(0.16, 0.96, vFrontFacing * vWeight) * uOpacityScale;
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

const ATMOSPHERE_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uPulse;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;

  void main() {
    float ripple = sin(position.x * 0.28 + uTime * 1.1) * cos(position.y * 0.24 - uTime * 0.85);
    float displace = ripple * (0.28 + uPulse * 0.45);
    vec3 displaced = position + normal * displace;
    vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
    vNormalDir = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const ATMOSPHERE_FRAGMENT_SHADER = `
  uniform float uOpacityScale;
  uniform float uPulse;
  uniform vec3 uColorA;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;

  void main() {
    float fresnel = pow(max(1.0 - max(dot(normalize(vNormalDir), normalize(vViewDir)), 0.0), 0.0001), 3.0);
    vec3 glowCol = mix(uColorA, vec3(0.878, 0.949, 0.996), fresnel);
    gl_FragColor = vec4(glowCol, fresnel * (0.42 + uPulse * 0.16) * uOpacityScale);
  }
`;

const CHROMATIC_GRAIN_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uChromaStrength: { value: 0.0018 },
    uGrainTime: { value: 0 },
    uGrainAmount: { value: 0.016 },
  },
  vertexShader: `
    varying vec2 vUv;

    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uChromaStrength;
    uniform float uGrainTime;
    uniform float uGrainAmount;
    varying vec2 vUv;

    float randGrain(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 dir = vUv - vec2(0.5);
      float dist = length(dir);
      vec2 offset = dir * uChromaStrength * dist;

      float r = texture2D(tDiffuse, clamp(vUv + offset, 0.0, 1.0)).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, clamp(vUv - offset, 0.0, 1.0)).b;
      vec3 col = vec3(r, g, b);

      float grain = (randGrain(gl_FragCoord.xy + fract(uGrainTime * 19.7)) - 0.5) * uGrainAmount;
      gl_FragColor = vec4(clamp(col + grain, 0.0, 1.0), 1.0);
    }
  `,
};

interface ArcPacket {
  curve: THREE.QuadraticBezierCurve3;
  mesh: THREE.Mesh;
  speed: number;
  phase: number;
}

export default function ThreeCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const moodRef = useRef<RouteMood>(getRouteMood(pathname));
  const renderStaticRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    moodRef.current = getRouteMood(pathname);
    if (renderStaticRef.current) {
      renderStaticRef.current();
    }
  }, [pathname]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    let currentIsMobile = width < 768;
    const computePixelRatio = (mobile: boolean) =>
      mobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.25);
    let pixelRatio = computePixelRatio(currentIsMobile);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: "default",
      });
    } catch {
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(pixelRatio);
    renderer.setClearColor(0x05070d, 1);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05070d, 0.009);

    const startMood = moodRef.current;
    const getScrollProgress = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      return maxScroll > 0 ? Math.max(0, Math.min(1, window.scrollY / maxScroll)) : 0;
    };

    const initialRig = computeScrollCameraRig(
      getScrollProgress(),
      currentIsMobile,
      startMood.key
    );

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 200);
    camera.position.set(0, initialRig.cameraY, initialRig.cameraZ);

    // Layer 0: Full-Screen monopo Silk Aurora + Unicorn Volumetric Rays
    const backdropUniforms = {
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(width * pixelRatio, height * pixelRatio) },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      uMouseVel: { value: 0 },
      uScroll: { value: getScrollProgress() },
      uPulse: { value: 0 },
      uColorA: { value: new THREE.Color(...startMood.primaryRgb) },
      uColorB: { value: new THREE.Color(...startMood.secondaryRgb) },
      uAuroraIntensity: { value: startMood.auroraIntensity },
      uRayIntensity: { value: startMood.rayIntensity },
      uRayAngle: { value: initialRig.rayAngle },
      uOpacityScale: { value: currentIsMobile ? 0.88 : 1.0 },
    };

    const backdropGeometry = new THREE.PlaneGeometry(2, 2);
    const backdropMaterial = new THREE.ShaderMaterial({
      uniforms: backdropUniforms,
      vertexShader: BACKDROP_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
    });
    const backdropMesh = new THREE.Mesh(backdropGeometry, backdropMaterial);
    backdropMesh.frustumCulled = false;
    backdropMesh.renderOrder = -10;
    scene.add(backdropMesh);

    // Layers 1-4: Scroll-Choreographed 3D Centerpiece (COBE + Igloo)
    const globeGroup = new THREE.Group();
    globeGroup.position.set(initialRig.globeX, initialRig.globeY, initialRig.globeZ);
    globeGroup.scale.setScalar(initialRig.globeScale);

    const spinGroup = new THREE.Group();
    const initialRotation = computeInitialGlobeRotation(BANGKOK_HUB.lat, BANGKOK_HUB.lon);
    spinGroup.rotation.set(
      initialRotation.rotX + initialRig.extraRotX,
      initialRotation.rotY + initialRig.extraRotY,
      0
    );
    globeGroup.add(spinGroup);
    scene.add(globeGroup);

    const dotsUniforms = {
      uPixelRatio: { value: pixelRatio },
      uPulse: { value: 0 },
      uOpacityScale: {
        value: startMood.globeOpacity * (currentIsMobile ? 0.6 : 1.0),
      },
      uColorA: { value: new THREE.Color(...startMood.primaryRgb) },
      uColorB: { value: new THREE.Color(...startMood.secondaryRgb) },
    };

    const atmoUniforms = {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uOpacityScale: {
        value: startMood.globeOpacity * (currentIsMobile ? 0.6 : 1.0),
      },
      uColorA: { value: new THREE.Color(...startMood.primaryRgb) },
    };

    // 1. COBE-style 3D Dotted Globe
    const dotCount = currentIsMobile ? 900 : 2200;
    const sphereData = generateFibonacciSpherePoints(dotCount, GLOBE_RADIUS);
    const dotsGeometry = new THREE.BufferGeometry();
    dotsGeometry.setAttribute("position", new THREE.BufferAttribute(sphereData.positions, 3));
    dotsGeometry.setAttribute("aWeight", new THREE.BufferAttribute(sphereData.weights, 1));

    const dotsMaterial = new THREE.ShaderMaterial({
      uniforms: dotsUniforms,
      vertexShader: DOTS_VERTEX_SHADER,
      fragmentShader: DOTS_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dotsPoints = new THREE.Points(dotsGeometry, dotsMaterial);
    spinGroup.add(dotsPoints);

    // 2. Living Vertex-Displaced Fresnel Atmosphere Shell
    const atmoGeometry = new THREE.SphereGeometry(GLOBE_RADIUS * 1.12, 48, 48);
    const atmoMaterial = new THREE.ShaderMaterial({
      uniforms: atmoUniforms,
      vertexShader: ATMOSPHERE_VERTEX_SHADER,
      fragmentShader: ATMOSPHERE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const atmoMesh = new THREE.Mesh(atmoGeometry, atmoMaterial);
    spinGroup.add(atmoMesh);

    // 3. Faceted Crystalline Geodesic Shell
    const icoBaseGeometry = new THREE.IcosahedronGeometry(GLOBE_RADIUS * 1.03, 2);
    const wireframeGeometry = new THREE.WireframeGeometry(icoBaseGeometry);
    icoBaseGeometry.dispose();
    const wireframeMaterial = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.07 * startMood.globeOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const geodesicShell = new THREE.LineSegments(wireframeGeometry, wireframeMaterial);
    spinGroup.add(geodesicShell);

    // 4. Architectural Orbit Rings
    const innerRingGeometry = new THREE.TorusGeometry(GLOBE_RADIUS * 1.24, 0.04, 8, 96);
    const innerRingMaterial = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16 * startMood.globeOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerOrbitRing = new THREE.Mesh(innerRingGeometry, innerRingMaterial);
    innerOrbitRing.rotation.set(Math.PI * 0.38, Math.PI * 0.14, 0);
    globeGroup.add(innerOrbitRing);

    const outerRingGeometry = new THREE.TorusGeometry(GLOBE_RADIUS * 1.36, 0.028, 8, 96);
    const outerRingMaterial = new THREE.MeshBasicMaterial({
      color: 0x818cf8,
      transparent: true,
      opacity: 0.15 * startMood.globeOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerOrbitRing = new THREE.Mesh(outerRingGeometry, outerRingMaterial);
    outerOrbitRing.rotation.set(-Math.PI * 0.3, -Math.PI * 0.18, Math.PI * 0.08);
    globeGroup.add(outerOrbitRing);

    // 5. Bangkok Hub Beacon, Radar Pulse & 5 Orbital Tech-Hub Arcs
    const bkkPos = latLonToVector3(BANGKOK_HUB.lat, BANGKOK_HUB.lon, GLOBE_RADIUS * 1.008);
    const bkkVec = new THREE.Vector3(bkkPos.x, bkkPos.y, bkkPos.z);

    const beaconGeometry = new THREE.SphereGeometry(0.32, 16, 16);
    const beaconMaterial = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.98 * startMood.globeOpacity,
    });
    const beaconMesh = new THREE.Mesh(beaconGeometry, beaconMaterial);
    beaconMesh.position.copy(bkkVec);
    spinGroup.add(beaconMesh);

    const pulseGeometry = new THREE.RingGeometry(0.34, 0.48, 32);
    const pulseMaterial = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.9 * startMood.globeOpacity,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pulseRing = new THREE.Mesh(pulseGeometry, pulseMaterial);
    pulseRing.position.copy(bkkVec).multiplyScalar(1.004);
    pulseRing.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      bkkVec.clone().normalize()
    );
    spinGroup.add(pulseRing);

    const sharedHubDotGeom = new THREE.SphereGeometry(0.18, 10, 10);
    const sharedHubDotMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88 * startMood.globeOpacity,
    });
    const sharedPacketGeom = new THREE.SphereGeometry(0.16, 10, 10);
    const sharedPacketMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.98 * startMood.globeOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const arcPackets: ArcPacket[] = [];
    const arcMaterials: THREE.LineBasicMaterial[] = [];
    const destinationHubs = TECH_HUBS.filter((hub) => !hub.isPrimary);

    destinationHubs.forEach((hub, index) => {
      const hubPos = latLonToVector3(hub.lat, hub.lon, GLOBE_RADIUS * 1.008);
      const ctrlPos = computeArcControlPoint(bkkPos, hubPos, 0.35);

      const hubVec = new THREE.Vector3(hubPos.x, hubPos.y, hubPos.z);
      const ctrlVec = new THREE.Vector3(ctrlPos.x, ctrlPos.y, ctrlPos.z);
      const curve = new THREE.QuadraticBezierCurve3(bkkVec, ctrlVec, hubVec);

      const arcGeometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(48));
      const arcMaterial = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.32 * startMood.globeOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      arcMaterials.push(arcMaterial);
      const arcLine = new THREE.Line(arcGeometry, arcMaterial);
      spinGroup.add(arcLine);

      const hubDot = new THREE.Mesh(sharedHubDotGeom, sharedHubDotMat);
      hubDot.position.copy(hubVec);
      spinGroup.add(hubDot);

      const packetMesh = new THREE.Mesh(sharedPacketGeom, sharedPacketMat);
      const initialPoint = curve.getPoint((index * 0.21) % 1);
      packetMesh.position.copy(initialPoint);
      spinGroup.add(packetMesh);

      arcPackets.push({
        curve,
        mesh: packetMesh,
        speed: 0.16 + index * 0.025,
        phase: (index * 0.21) % 1,
      });
    });

    // 6. Interactive Mouse-Repelling Particle Swarm (160 desktop / 60 mobile)
    const moteCount = currentIsMobile ? 60 : 160;
    const moteBasePositions = new Float32Array(moteCount * 3);
    const motePositions = new Float32Array(moteCount * 3);
    const moteVelocities = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const t = (i + 0.5) / moteCount;
      const angle = i * 2.399963229728653;
      const radial = 10 + (i % 19) * 1.35;
      const i3 = i * 3;
      const px = Math.cos(angle) * radial;
      const py = (t * 2 - 1) * 16;
      const pz = Math.sin(angle) * radial * 0.55 - 2;
      moteBasePositions[i3] = px;
      moteBasePositions[i3 + 1] = py;
      moteBasePositions[i3 + 2] = pz;
      motePositions[i3] = px;
      motePositions[i3 + 1] = py;
      motePositions[i3 + 2] = pz;
    }
    const motesGeometry = new THREE.BufferGeometry();
    motesGeometry.setAttribute("position", new THREE.BufferAttribute(motePositions, 3));
    const motesMaterial = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.26,
      transparent: true,
      opacity: 0.42 * startMood.globeOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const motesPoints = new THREE.Points(motesGeometry, motesMaterial);
    scene.add(motesPoints);

    // 7. Post-Processing Pipeline (EffectComposer + UnrealBloom + Chromatic/Grain + OutputPass)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let chromaPass: ShaderPass | null = null;
    let outputPass: OutputPass | null = null;

    try {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(1);
      composer.setSize(width, height);
      const renderPass = new RenderPass(scene, camera);
      const bloomWidth = Math.max(1, Math.floor(width / 2));
      const bloomHeight = Math.max(1, Math.floor(height / 2));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(bloomWidth, bloomHeight),
        0.36,
        0.48,
        0.78
      );
      chromaPass = new ShaderPass(CHROMATIC_GRAIN_SHADER);
      outputPass = new OutputPass();

      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(chromaPass);
      composer.addPass(outputPass);
    } catch {
      composer = null;
      bloomPass = null;
      chromaPass = null;
      outputPass = null;
    }

    const renderScene = () => {
      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    };

    const applyOpacityToSecondaryLayers = (
      globeOpacity: number,
      mobile: boolean,
      constellationBoost = 0
    ) => {
      const mobileScale = mobile ? 0.6 : 1.0;
      const beaconMobileScale = mobile ? 0.85 : 1.0;
      dotsUniforms.uOpacityScale.value = globeOpacity * mobileScale;
      atmoUniforms.uOpacityScale.value = globeOpacity * mobileScale;
      backdropUniforms.uOpacityScale.value = mobile ? 0.88 : 1.0;
      wireframeMaterial.opacity = 0.07 * globeOpacity;
      innerRingMaterial.opacity = 0.16 * globeOpacity;
      outerRingMaterial.opacity = 0.15 * globeOpacity;
      beaconMaterial.opacity = 0.98 * globeOpacity * beaconMobileScale;
      sharedHubDotMat.opacity = 0.88 * globeOpacity;
      sharedPacketMat.opacity = 0.98 * globeOpacity;
      motesMaterial.opacity = Math.min(0.85, (0.42 + constellationBoost * 0.25) * globeOpacity);
      motesMaterial.size = 0.26 + constellationBoost * 0.12;
      for (const mat of arcMaterials) {
        mat.opacity = 0.32 * globeOpacity;
      }
    };

    const disposeResources = () => {
      renderStaticRef.current = null;
      scene.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.Points ||
          obj instanceof THREE.Line ||
          obj instanceof THREE.LineSegments
        ) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((mat) => mat.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });

      bloomPass?.dispose();
      chromaPass?.dispose();
      outputPass?.dispose();
      composer?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };

    const renderStaticFrame = () => {
      const mood = moodRef.current;
      const scrollP = getScrollProgress();
      const rig = computeScrollCameraRig(scrollP, currentIsMobile, mood.key);

      backdropUniforms.uScroll.value = scrollP;
      backdropUniforms.uColorA.value.setRGB(...mood.primaryRgb);
      backdropUniforms.uColorB.value.setRGB(...mood.secondaryRgb);
      backdropUniforms.uAuroraIntensity.value = mood.auroraIntensity;
      backdropUniforms.uRayIntensity.value = mood.rayIntensity;
      backdropUniforms.uRayAngle.value = rig.rayAngle;
      dotsUniforms.uColorA.value.setRGB(...mood.primaryRgb);
      dotsUniforms.uColorB.value.setRGB(...mood.secondaryRgb);
      atmoUniforms.uColorA.value.setRGB(...mood.primaryRgb);

      applyOpacityToSecondaryLayers(mood.globeOpacity, currentIsMobile, 0);
      pulseMaterial.opacity = 0.78 * mood.globeOpacity * (currentIsMobile ? 0.85 : 1.0);

      camera.position.set(0, rig.cameraY, rig.cameraZ);
      globeGroup.position.set(rig.globeX, rig.globeY, rig.globeZ);
      globeGroup.scale.setScalar(rig.globeScale);
      spinGroup.rotation.set(
        initialRotation.rotX + rig.extraRotX,
        initialRotation.rotY + rig.extraRotY,
        0
      );

      renderScene();
    };

    // Static composed frame for prefers-reduced-motion: reduce
    if (reduceMotion) {
      renderStaticRef.current = renderStaticFrame;
      renderStaticFrame();
      return disposeResources;
    }

    // 8. Heavy Damped Mouse Lerp, Repulsion, Pulse Bus, Scroll Rig & Dual Pause
    let targetOffsetX = 0;
    let targetOffsetY = 0;
    let currentOffsetX = 0;
    let currentOffsetY = 0;
    let baseDriftY = 0;

    let targetMouseUvX = 0.5;
    let targetMouseUvY = 0.5;
    let currentMouseUvX = 0.5;
    let currentMouseUvY = 0.5;
    let prevMouseUvX = 0.5;
    let prevMouseUvY = 0.5;
    let targetMouseVel = 0;
    let currentMouseVel = 0;
    let targetPulse = 0;
    let currentPulse = 0;
    let targetConstellationAccent = 0;
    let currentConstellationAccent = 0;

    let targetScroll = getScrollProgress();
    let currentScroll = targetScroll;

    const targetColorA = new THREE.Color(...startMood.primaryRgb);
    const targetColorB = new THREE.Color(...startMood.secondaryRgb);
    let currentGlobeOpacity = startMood.globeOpacity;
    let currentAurora = startMood.auroraIntensity;
    let currentRayIntensity = startMood.rayIntensity;
    let currentMotionScale = startMood.motionScale;

    const handleMouseMove = (e: MouseEvent) => {
      const vw = Math.max(window.innerWidth, 1);
      const vh = Math.max(window.innerHeight, 1);
      const normX = (e.clientX / vw) * 2 - 1;
      const normY = (e.clientY / vh) * 2 - 1;
      targetOffsetY = normX * 0.26;
      targetOffsetX = normY * 0.16;

      const uvX = Math.max(0, Math.min(1, e.clientX / vw));
      const uvY = Math.max(0, Math.min(1, 1 - e.clientY / vh));
      const delta = Math.hypot(uvX - prevMouseUvX, uvY - prevMouseUvY);
      prevMouseUvX = uvX;
      prevMouseUvY = uvY;
      targetMouseUvX = uvX;
      targetMouseUvY = uvY;
      targetMouseVel = Math.min(1.0, targetMouseVel + delta * 5.2);
    };
    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    const handleScroll = () => {
      targetScroll = getScrollProgress();
    };
    window.addEventListener("scroll", handleScroll, { passive: true });

    const handleWebGLPulse = (event: Event) => {
      const customEvent = event as CustomEvent<WebGLPulseDetail>;
      const detail = customEvent.detail;
      if (!detail) return;
      targetPulse = Math.min(1.0, Math.max(targetPulse, detail.intensity || 0.45));
      if (detail.kind === "skill-change") {
        targetConstellationAccent =
          typeof detail.count === "number"
            ? Math.min(1.0, detail.count * 0.14)
            : 0.4;
      }
    };
    window.addEventListener(JHUNT_WEBGL_PULSE_EVENT, handleWebGLPulse);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: newW, height: newH } = entry.contentRect;
        if (newW > 0 && newH > 0) {
          currentIsMobile = newW < 768;
          pixelRatio = computePixelRatio(currentIsMobile);
          camera.aspect = newW / newH;
          camera.updateProjectionMatrix();
          renderer.setPixelRatio(pixelRatio);
          renderer.setSize(newW, newH);
          dotsUniforms.uPixelRatio.value = pixelRatio;
          composer?.setPixelRatio(1);
          composer?.setSize(newW, newH);
          bloomPass?.setSize(
            Math.max(1, Math.floor(newW / 2)),
            Math.max(1, Math.floor(newH / 2))
          );
          backdropUniforms.uResolution.value.set(newW * pixelRatio, newH * pixelRatio);
        }
      }
    });
    resizeObserver.observe(container);

    let animationFrameId = 0;
    let isIntersecting = true;
    let isTabVisible = !document.hidden;
    let elapsedSeconds = 0;
    let shaderSeconds = 0;
    let lastTimestamp = performance.now();
    const tmpPacketPos = new THREE.Vector3();

    const animate = (now: number) => {
      if (!isIntersecting || !isTabVisible) {
        animationFrameId = 0;
        return;
      }

      animationFrameId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      const mood = moodRef.current;
      targetColorA.setRGB(...mood.primaryRgb);
      targetColorB.setRGB(...mood.secondaryRgb);

      backdropUniforms.uColorA.value.lerp(targetColorA, 0.05);
      backdropUniforms.uColorB.value.lerp(targetColorB, 0.05);
      dotsUniforms.uColorA.value.copy(backdropUniforms.uColorA.value);
      dotsUniforms.uColorB.value.copy(backdropUniforms.uColorB.value);
      atmoUniforms.uColorA.value.copy(backdropUniforms.uColorA.value);

      currentGlobeOpacity += (mood.globeOpacity - currentGlobeOpacity) * 0.05;
      currentAurora += (mood.auroraIntensity - currentAurora) * 0.05;
      currentRayIntensity += (mood.rayIntensity - currentRayIntensity) * 0.05;
      currentMotionScale += (mood.motionScale - currentMotionScale) * 0.05;

      // Damped pulse + skill accent
      currentPulse += (targetPulse - currentPulse) * 0.14;
      targetPulse *= 0.92;
      currentConstellationAccent +=
        (targetConstellationAccent - currentConstellationAccent) * 0.08;

      elapsedSeconds += dt * (currentMotionScale + currentPulse * 0.35);
      shaderSeconds += dt * (0.68 + 0.35 * currentMotionScale + currentPulse * 0.2);

      // Heavy damped mouse + scroll lerp
      currentOffsetX += (targetOffsetX - currentOffsetX) * 0.045;
      currentOffsetY += (targetOffsetY - currentOffsetY) * 0.045;
      currentMouseUvX += (targetMouseUvX - currentMouseUvX) * 0.06;
      currentMouseUvY += (targetMouseUvY - currentMouseUvY) * 0.06;
      currentMouseVel += (targetMouseVel - currentMouseVel) * 0.08;
      targetMouseVel *= 0.85;
      currentScroll += (targetScroll - currentScroll) * 0.055;

      const rig = computeScrollCameraRig(currentScroll, currentIsMobile, mood.key);
      camera.position.z += (rig.cameraZ - camera.position.z) * 0.06;
      camera.position.y += (rig.cameraY - camera.position.y) * 0.06;

      globeGroup.position.x += (rig.globeX - globeGroup.position.x) * 0.06;
      globeGroup.position.y += (rig.globeY - globeGroup.position.y) * 0.06;
      globeGroup.position.z += (rig.globeZ - globeGroup.position.z) * 0.06;
      const nextScale = globeGroup.scale.x + (rig.globeScale - globeGroup.scale.x) * 0.06;
      globeGroup.scale.setScalar(nextScale);

      baseDriftY += 0.0012 * (currentMotionScale + currentPulse * 0.6);
      spinGroup.rotation.x = initialRotation.rotX + rig.extraRotX + currentOffsetX;
      spinGroup.rotation.y =
        initialRotation.rotY + rig.extraRotY + currentOffsetY + baseDriftY;

      innerOrbitRing.rotation.z += 0.0008 * currentMotionScale;
      outerOrbitRing.rotation.z -= 0.0006 * currentMotionScale;

      // Update mouse-repelling particle swarm in world space
      const worldSpanY = 2 * Math.tan(THREE.MathUtils.degToRad(21)) * camera.position.z;
      const worldSpanX = worldSpanY * camera.aspect;
      const cursorWorldX = (currentMouseUvX - 0.5) * worldSpanX;
      const cursorWorldY = camera.position.y + (currentMouseUvY - 0.5) * worldSpanY;
      const repelRadius = 8.5;
      const repelForce = 0.22 + currentMouseVel * 0.65 + currentPulse * 0.3;

      for (let i = 0; i < moteCount; i++) {
        const i3 = i * 3;
        const bx = moteBasePositions[i3] + Math.sin(elapsedSeconds * 0.35 + i) * 0.65;
        const by = moteBasePositions[i3 + 1] + Math.cos(elapsedSeconds * 0.28 + i * 0.7) * 0.65;
        const bz = moteBasePositions[i3 + 2];

        const dx = motePositions[i3] - cursorWorldX;
        const dy = motePositions[i3 + 1] - cursorWorldY;
        const dist = Math.hypot(dx, dy);

        if (dist < repelRadius && dist > 0.001) {
          const strength = (1 - dist / repelRadius) * repelForce;
          const nx = dx / dist;
          const ny = dy / dist;
          moteVelocities[i3] += (nx - ny * 0.35) * strength;
          moteVelocities[i3 + 1] += (ny + nx * 0.35) * strength;
        }

        moteVelocities[i3] += (bx - motePositions[i3]) * 0.025;
        moteVelocities[i3 + 1] += (by - motePositions[i3 + 1]) * 0.025;
        moteVelocities[i3 + 2] += (bz - motePositions[i3 + 2]) * 0.025;

        moteVelocities[i3] *= 0.88;
        moteVelocities[i3 + 1] *= 0.88;
        moteVelocities[i3 + 2] *= 0.88;

        motePositions[i3] += moteVelocities[i3];
        motePositions[i3 + 1] += moteVelocities[i3 + 1];
        motePositions[i3 + 2] += moteVelocities[i3 + 2];
      }
      motesGeometry.attributes.position.needsUpdate = true;

      backdropUniforms.uTime.value = shaderSeconds;
      backdropUniforms.uMouse.value.set(currentMouseUvX, currentMouseUvY);
      backdropUniforms.uMouseVel.value = currentMouseVel;
      backdropUniforms.uScroll.value = currentScroll;
      backdropUniforms.uPulse.value = currentPulse;
      backdropUniforms.uAuroraIntensity.value = currentAurora;
      backdropUniforms.uRayIntensity.value = currentRayIntensity;
      backdropUniforms.uRayAngle.value =
        rig.rayAngle + (currentMouseUvX - 0.5) * 0.18;

      dotsUniforms.uPulse.value = currentPulse;
      atmoUniforms.uTime.value = elapsedSeconds;
      atmoUniforms.uPulse.value = currentPulse;

      if (bloomPass) {
        bloomPass.strength = 0.36 + currentPulse * 0.30 + currentConstellationAccent * 0.12;
      }
      if (chromaPass) {
        chromaPass.uniforms.uChromaStrength.value =
          0.0018 + currentMouseVel * 0.0028 + currentPulse * 0.0032;
        chromaPass.uniforms.uGrainTime.value = shaderSeconds;
      }

      applyOpacityToSecondaryLayers(
        currentGlobeOpacity,
        currentIsMobile,
        currentConstellationAccent
      );

      const pulsePhase = (elapsedSeconds * 0.55) % 1;
      const pulseScale = 1.0 + pulsePhase * 2.4;
      pulseRing.scale.set(pulseScale, pulseScale, 1);
      pulseMaterial.opacity =
        (1 - pulsePhase) * 0.8 * currentGlobeOpacity * (currentIsMobile ? 0.85 : 1.0);

      for (const packet of arcPackets) {
        const t = (elapsedSeconds * packet.speed + packet.phase) % 1;
        packet.curve.getPoint(t, tmpPacketPos);
        packet.mesh.position.copy(tmpPacketPos);
      }

      renderScene();
    };

    const syncPlayback = () => {
      if (isIntersecting && isTabVisible) {
        if (!animationFrameId) {
          lastTimestamp = performance.now();
          animationFrameId = requestAnimationFrame(animate);
        }
      } else if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = 0;
      }
    };

    const intersectionObserver = new IntersectionObserver(
      ([entry]) => {
        isIntersecting = entry.isIntersecting;
        syncPlayback();
      },
      { threshold: 0 }
    );
    intersectionObserver.observe(container);

    const handleVisibilityChange = () => {
      isTabVisible = !document.hidden;
      syncPlayback();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    animationFrameId = requestAnimationFrame(animate);

    return () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener(JHUNT_WEBGL_PULSE_EVENT, handleWebGLPulse);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      disposeResources();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none print:hidden"
      aria-hidden="true"
    />
  );
}
