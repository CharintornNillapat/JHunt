"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  BANGKOK_HUB,
  TECH_HUBS,
  computeArcControlPoint,
  computeInitialGlobeRotation,
  generateFibonacciSpherePoints,
  latLonToVector3,
} from "@/lib/globe-math";

const GLOBE_RADIUS = 13.5;

const DOTS_VERTEX_SHADER = `
  attribute float aWeight;
  uniform float uPixelRatio;
  varying float vWeight;
  varying float vFrontFacing;

  void main() {
    vWeight = aWeight;
    vec3 unitPos = normalize(position);
    vec3 viewNormal = normalize(normalMatrix * unitPos);
    vFrontFacing = clamp(dot(viewNormal, vec3(0.0, 0.0, 1.0)) * 0.5 + 0.5, 0.0, 1.0);

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float baseSize = mix(16.0, 38.0, aWeight) * mix(0.75, 1.15, vFrontFacing);
    gl_PointSize = clamp(baseSize * uPixelRatio / max(1.0, -mvPosition.z), 1.5, 9.0);
  }
`;

const DOTS_FRAGMENT_SHADER = `
  precision mediump float;
  uniform float uOpacityScale;
  varying float vWeight;
  varying float vFrontFacing;

  void main() {
    float dist = length(gl_PointCoord - vec2(0.5));
    float alphaCircle = 1.0 - smoothstep(0.30, 0.50, dist);
    if (alphaCircle < 0.01) discard;

    vec3 colIndigo = vec3(0.506, 0.549, 0.973);
    vec3 colCyan = vec3(0.133, 0.827, 0.933);
    vec3 colIce = vec3(0.878, 0.949, 0.996);

    vec3 baseCol = mix(colIndigo, colCyan, smoothstep(0.15, 0.85, vFrontFacing));
    vec3 finalCol = mix(baseCol, colIce, smoothstep(0.55, 1.0, vWeight) * vFrontFacing * 0.75);

    float alpha = alphaCircle * mix(0.14, 0.92, vFrontFacing * vWeight) * uOpacityScale;
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

const ATMOSPHERE_VERTEX_SHADER = `
  varying vec3 vNormalDir;
  varying vec3 vViewDir;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalDir = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const ATMOSPHERE_FRAGMENT_SHADER = `
  precision mediump float;
  uniform float uOpacityScale;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;

  void main() {
    float fresnel = pow(max(1.0 - max(dot(normalize(vNormalDir), normalize(vViewDir)), 0.0), 0.0001), 3.0);
    vec3 glowCol = mix(vec3(0.220, 0.741, 0.973), vec3(0.878, 0.949, 0.996), fresnel);
    gl_FragColor = vec4(glowCol, fresnel * 0.34 * uOpacityScale);
  }
`;

interface ArcPacket {
  curve: THREE.QuadraticBezierCurve3;
  mesh: THREE.Mesh;
  speed: number;
  phase: number;
}

export default function ThreeCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 540;
    const isMobileInitial = width < 768;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
    } catch {
      return;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(pixelRatio);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x08080a, 0.011);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 200);
    camera.position.set(0, 0, 42);

    const globeGroup = new THREE.Group();
    const spinGroup = new THREE.Group();
    const initialRotation = computeInitialGlobeRotation(BANGKOK_HUB.lat, BANGKOK_HUB.lon);
    spinGroup.rotation.set(initialRotation.rotX, initialRotation.rotY, 0);
    globeGroup.add(spinGroup);
    scene.add(globeGroup);

    const dotsUniforms = {
      uPixelRatio: { value: pixelRatio },
      uOpacityScale: { value: isMobileInitial ? 0.55 : 1.0 },
    };

    const atmoUniforms = {
      uOpacityScale: { value: isMobileInitial ? 0.55 : 1.0 },
    };

    const applyResponsiveLayout = (viewWidth: number) => {
      const mobile = viewWidth < 768;
      globeGroup.position.set(mobile ? 0 : 11, mobile ? 0.5 : -0.5, mobile ? -4 : 0);
      dotsUniforms.uOpacityScale.value = mobile ? 0.55 : 1.0;
      atmoUniforms.uOpacityScale.value = mobile ? 0.55 : 1.0;
    };
    applyResponsiveLayout(width);

    // 1. COBE-style 3D Dotted Globe
    const dotCount = isMobileInitial ? 900 : 2200;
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

    // 2. Igloo.inc Crystalline Fresnel Atmosphere Shell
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
      opacity: 0.06,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const geodesicShell = new THREE.LineSegments(wireframeGeometry, wireframeMaterial);
    spinGroup.add(geodesicShell);

    // 4. Architectural Orbit Rings
    const innerRingGeometry = new THREE.TorusGeometry(GLOBE_RADIUS * 1.24, 0.035, 8, 96);
    const innerRingMaterial = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerOrbitRing = new THREE.Mesh(innerRingGeometry, innerRingMaterial);
    innerOrbitRing.rotation.set(Math.PI * 0.38, Math.PI * 0.14, 0);
    globeGroup.add(innerOrbitRing);

    const outerRingGeometry = new THREE.TorusGeometry(GLOBE_RADIUS * 1.36, 0.025, 8, 96);
    const outerRingMaterial = new THREE.MeshBasicMaterial({
      color: 0x818cf8,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerOrbitRing = new THREE.Mesh(outerRingGeometry, outerRingMaterial);
    outerOrbitRing.rotation.set(-Math.PI * 0.3, -Math.PI * 0.18, Math.PI * 0.08);
    globeGroup.add(outerOrbitRing);

    // 5. Bangkok Hub Beacon, Radar Pulse & 5 Orbital Tech-Hub Arcs
    const bkkPos = latLonToVector3(BANGKOK_HUB.lat, BANGKOK_HUB.lon, GLOBE_RADIUS * 1.008);
    const bkkVec = new THREE.Vector3(bkkPos.x, bkkPos.y, bkkPos.z);

    const beaconGeometry = new THREE.SphereGeometry(0.28, 16, 16);
    const beaconMaterial = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.95,
    });
    const beaconMesh = new THREE.Mesh(beaconGeometry, beaconMaterial);
    beaconMesh.position.copy(bkkVec);
    spinGroup.add(beaconMesh);

    const pulseGeometry = new THREE.RingGeometry(0.32, 0.44, 32);
    const pulseMaterial = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.85,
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

    const sharedHubDotGeom = new THREE.SphereGeometry(0.16, 10, 10);
    const sharedHubDotMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
    });
    const sharedPacketGeom = new THREE.SphereGeometry(0.14, 10, 10);
    const sharedPacketMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const arcPackets: ArcPacket[] = [];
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
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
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

    // 6. Ambient Ice/Data Dust Motes (deterministic distribution)
    const moteCount = isMobileInitial ? 50 : 120;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const t = (i + 0.5) / moteCount;
      const angle = i * 2.399963229728653;
      const radial = 18 + (i % 13) * 1.45;
      const i3 = i * 3;
      motePositions[i3] = Math.cos(angle) * radial;
      motePositions[i3 + 1] = (t * 2 - 1) * 18;
      motePositions[i3 + 2] = Math.sin(angle) * radial - 4;
    }
    const motesGeometry = new THREE.BufferGeometry();
    motesGeometry.setAttribute("position", new THREE.BufferAttribute(motePositions, 3));
    const motesMaterial = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.22,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const motesPoints = new THREE.Points(motesGeometry, motesMaterial);
    scene.add(motesPoints);

    const disposeResources = () => {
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

      renderer.dispose();
      renderer.forceContextLoss();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };

    // Static composed frame for prefers-reduced-motion: reduce
    if (reduceMotion) {
      renderer.render(scene, camera);
      return disposeResources;
    }

    // 7. Heavy Damped Mouse Lerp, ResizeObserver & Dual Pause (Viewport + Tab Visibility)
    let targetOffsetX = 0;
    let targetOffsetY = 0;
    let currentOffsetX = 0;
    let currentOffsetY = 0;
    let baseDriftY = 0;

    const handleMouseMove = (e: MouseEvent) => {
      const normX = (e.clientX / window.innerWidth) * 2 - 1;
      const normY = (e.clientY / window.innerHeight) * 2 - 1;
      targetOffsetY = normX * 0.24;
      targetOffsetX = normY * 0.14;
    };
    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: newW, height: newH } = entry.contentRect;
        if (newW > 0 && newH > 0) {
          camera.aspect = newW / newH;
          camera.updateProjectionMatrix();
          renderer.setSize(newW, newH);
          applyResponsiveLayout(newW);
        }
      }
    });
    resizeObserver.observe(container);

    let animationFrameId = 0;
    let isIntersecting = true;
    let isTabVisible = !document.hidden;
    let elapsedSeconds = 0;
    let lastTimestamp = performance.now();

    const animate = (now: number) => {
      if (!isIntersecting || !isTabVisible) {
        animationFrameId = 0;
        return;
      }

      animationFrameId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0, (now - lastTimestamp) / 1000));
      lastTimestamp = now;
      elapsedSeconds += dt;

      // Heavy damped lerp (0.045) + subtle continuous drift
      currentOffsetX += (targetOffsetX - currentOffsetX) * 0.045;
      currentOffsetY += (targetOffsetY - currentOffsetY) * 0.045;
      baseDriftY += 0.0012;

      spinGroup.rotation.x = initialRotation.rotX + currentOffsetX;
      spinGroup.rotation.y = initialRotation.rotY + currentOffsetY + baseDriftY;

      innerOrbitRing.rotation.z += 0.0008;
      outerOrbitRing.rotation.z -= 0.0006;
      motesPoints.rotation.y -= 0.0003;

      const pulsePhase = (elapsedSeconds * 0.55) % 1;
      const pulseScale = 1.0 + pulsePhase * 2.4;
      pulseRing.scale.set(pulseScale, pulseScale, 1);
      pulseMaterial.opacity = (1 - pulsePhase) * 0.75;

      for (const packet of arcPackets) {
        const t = (elapsedSeconds * packet.speed + packet.phase) % 1;
        packet.mesh.position.copy(packet.curve.getPoint(t));
      }

      renderer.render(scene, camera);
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
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      disposeResources();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    />
  );
}
