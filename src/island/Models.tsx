import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** 共用低多邊形材質（flat shading） */
export function mat(color: string, opts: { emissive?: string; transparent?: boolean; opacity?: number; rough?: number } = {}) {
  const key = `${color}|${opts.emissive ?? ''}|${opts.opacity ?? 1}|${opts.rough ?? 0.9}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, flatShading: true, roughness: opts.rough ?? 0.9, metalness: 0,
      emissive: opts.emissive ?? '#000000', emissiveIntensity: opts.emissive ? 0.9 : 0,
      transparent: opts.transparent || (opts.opacity ?? 1) < 1, opacity: opts.opacity ?? 1,
      depthWrite: (opts.opacity ?? 1) >= 1,
    });
    matCache.set(key, m);
  }
  return m;
}

/** 解鎖時從地面「長出來」的彈跳動畫 */
export function PopIn({ children, delay = 0, ghost = false }: { children: ReactNode; delay?: number; ghost?: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const t0 = useRef<number | null>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    if (t0.current == null) t0.current = clock.elapsedTime + delay;
    const t = Math.max(0, clock.elapsedTime - t0.current);
    if (t > 1.2) { if (g.scale.x !== 1) g.scale.setScalar(1); return; }
    // damped spring overshoot
    const s = 1 - Math.exp(-6 * t) * Math.cos(9 * t);
    g.scale.setScalar(Math.max(0.0001, s));
  });
  return <group ref={ref} scale={0.0001} userData={{ ghost }}>{children}</group>;
}

export function PineTree({ scale = 1, color = '#5d8a4a' }: { scale?: number; color?: string }) {
  return (
    <group scale={scale}>
      <mesh castShadow position={[0, 0.18, 0]} material={mat('#8a6a4a')}><cylinderGeometry args={[0.05, 0.07, 0.36, 5]} /></mesh>
      <mesh castShadow position={[0, 0.55, 0]} material={mat(color)}><coneGeometry args={[0.34, 0.6, 6]} /></mesh>
      <mesh castShadow position={[0, 0.85, 0]} material={mat(color)}><coneGeometry args={[0.24, 0.45, 6]} /></mesh>
    </group>
  );
}

export function RoundTree({ scale = 1, color = '#86ad66' }: { scale?: number; color?: string }) {
  return (
    <group scale={scale}>
      <mesh castShadow position={[0, 0.18, 0]} material={mat('#8a6a4a')}><cylinderGeometry args={[0.05, 0.07, 0.36, 5]} /></mesh>
      <mesh castShadow position={[0, 0.55, 0]} material={mat(color)}><icosahedronGeometry args={[0.3, 0]} /></mesh>
    </group>
  );
}

export function Sapling() {
  return (
    <group>
      <mesh position={[0, 0.08, 0]} material={mat('#8a6a4a')}><cylinderGeometry args={[0.02, 0.03, 0.16, 4]} /></mesh>
      <mesh position={[0, 0.2, 0]} material={mat('#b4c27f')}><icosahedronGeometry args={[0.09, 0]} /></mesh>
    </group>
  );
}

export function Rock({ scale = 1 }: { scale?: number }) {
  return <mesh castShadow scale={[scale, scale * 0.7, scale]} material={mat('#b5ab98')}><dodecahedronGeometry args={[0.18, 0]} /></mesh>;
}

export function House({ wall = '#f3e6cf', roof = '#d48a6b', w = 0.55, h = 0.42, d = 0.5 }: { wall?: string; roof?: string; w?: number; h?: number; d?: number }) {
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, h / 2, 0]} material={mat(wall)}><boxGeometry args={[w, h, d]} /></mesh>
      <mesh castShadow position={[0, h + 0.17, 0]} rotation={[0, Math.PI / 4, 0]} scale={[w * 1.05, 1, d * 1.05]} material={mat(roof)}>
        <coneGeometry args={[0.75, 0.36, 4]} />
      </mesh>
      <mesh position={[0, 0.12, d / 2 + 0.005]} material={mat('#8a6a4a')}><boxGeometry args={[0.12, 0.22, 0.02]} /></mesh>
      <mesh position={[w * 0.28, h * 0.6, d / 2 + 0.005]} material={mat('#fbefcf', { emissive: '#f6dfa0' })}><boxGeometry args={[0.1, 0.1, 0.02]} /></mesh>
    </group>
  );
}

function Wheel({ x }: { x: number }) {
  return <mesh position={[x, 0.07, 0]} material={mat('#48443c')}><torusGeometry args={[0.06, 0.012, 4, 10]} /></mesh>;
}
export function Bicycle({ color = '#5f9fb2' }: { color?: string }) {
  return (
    <group>
      <Wheel x={-0.08} />
      <Wheel x={0.08} />
      <mesh position={[0, 0.11, 0]} rotation={[0, 0, 0.2]} material={mat(color)}><boxGeometry args={[0.17, 0.018, 0.018]} /></mesh>
      <mesh position={[-0.03, 0.15, 0]} material={mat('#48443c')}><boxGeometry args={[0.05, 0.015, 0.03]} /></mesh>
    </group>
  );
}

export function BikeStation() {
  return (
    <group>
      <mesh receiveShadow position={[0, 0.02, 0]} material={mat('#e4d6b5')}><boxGeometry args={[1.3, 0.04, 0.8]} /></mesh>
      {[-0.55, 0.55].map((x) => (
        <mesh key={x} castShadow position={[x, 0.32, -0.25]} material={mat('#8a6a4a')}><boxGeometry args={[0.05, 0.6, 0.05]} /></mesh>
      ))}
      <mesh castShadow position={[0, 0.64, -0.12]} rotation={[0.25, 0, 0]} material={mat('#86ad66')}><boxGeometry args={[1.3, 0.05, 0.5]} /></mesh>
      {[-0.4, -0.1, 0.2, 0.45].map((x, i) => (
        <group key={x} position={[x, 0.04, 0.05]} rotation={[0, Math.PI / 2, 0]}><Bicycle color={['#5f9fb2', '#d48a6b', '#e4b04a', '#86ad66'][i]} /></group>
      ))}
      <group position={[0.75, 0, 0.3]}>
        <mesh castShadow position={[0, 0.3, 0]} material={mat('#8a6a4a')}><cylinderGeometry args={[0.02, 0.02, 0.6, 4]} /></mesh>
        <mesh castShadow position={[0, 0.58, 0]} material={mat('#5f9fb2')}><cylinderGeometry args={[0.13, 0.13, 0.04, 10]} /></mesh>
      </group>
    </group>
  );
}

export function Monument() {
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.08, 0]} material={mat('#d9cfbd')}><cylinderGeometry args={[0.42, 0.48, 0.16, 8]} /></mesh>
      <mesh castShadow position={[0, 0.22, 0]} material={mat('#cfc4ae')}><boxGeometry args={[0.36, 0.14, 0.36]} /></mesh>
      <mesh castShadow position={[0, 0.72, 0]} material={mat('#e9e2d3')}><cylinderGeometry args={[0.05, 0.13, 0.9, 4]} /></mesh>
      <mesh castShadow position={[0, 1.22, 0]} material={mat('#efc96c', { emissive: '#cf9533' })}><octahedronGeometry args={[0.09, 0]} /></mesh>
    </group>
  );
}

export function Lighthouse({ night = false }: { night?: boolean }) {
  const beam = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (beam.current) beam.current.rotation.y += dt * 0.8; });
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.06, 0]} material={mat('#b5ab98')}><cylinderGeometry args={[0.42, 0.5, 0.12, 7]} /></mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} castShadow position={[0, 0.25 + i * 0.3, 0]} material={mat(i % 2 ? '#d48a6b' : '#fbf8f1')}>
          <cylinderGeometry args={[0.2 - (i + 1) * 0.02, 0.2 - i * 0.02, 0.3, 8]} />
        </mesh>
      ))}
      <mesh position={[0, 1.42, 0]} material={mat('#fbefcf', { emissive: '#efc96c' })}><cylinderGeometry args={[0.13, 0.13, 0.22, 8]} /></mesh>
      <mesh castShadow position={[0, 1.62, 0]} material={mat('#d48a6b')}><coneGeometry args={[0.17, 0.2, 8]} /></mesh>
      <pointLight position={[0, 1.42, 0]} color="#ffd98a" intensity={night ? 6 : 1.2} distance={4} />
      <group ref={beam} position={[0, 1.42, 0]}>
        <mesh position={[0.9, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mat('#fff3c4', { opacity: 0.18 })}>
          <coneGeometry args={[0.25, 1.6, 8, 1, true]} />
        </mesh>
      </group>
    </group>
  );
}

export function MountainHut() {
  const smoke = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    smoke.current?.children.forEach((c, i) => {
      const t = (clock.elapsedTime * 0.35 + i / 3) % 1;
      c.position.set(Math.sin(t * 6 + i) * 0.04, 0.75 + t * 0.6, 0);
      c.scale.setScalar(0.4 + t * 0.9);
      ((c as THREE.Mesh).material as THREE.MeshStandardMaterial).opacity = 0.6 * (1 - t);
    });
  });
  const smokeMats = useMemo(() => [0, 1, 2].map(() => new THREE.MeshStandardMaterial({ color: '#f4f1ea', transparent: true, flatShading: true, depthWrite: false })), []);
  return (
    <group>
      <House wall="#b08560" roof="#6b4f3a" w={0.6} h={0.4} d={0.5} />
      <mesh castShadow position={[0.18, 0.62, -0.1]} material={mat('#8f9a78')}><boxGeometry args={[0.08, 0.2, 0.08]} /></mesh>
      <group ref={smoke} position={[0.18, 0, -0.1]}>
        {smokeMats.map((m, i) => <mesh key={i} material={m}><icosahedronGeometry args={[0.06, 0]} /></mesh>)}
      </group>
      <mesh position={[-0.45, 0.2, 0.15]} material={mat('#8a6a4a')}><boxGeometry args={[0.22, 0.4, 0.04]} /></mesh>
      <mesh position={[-0.45, 0.38, 0.17]} material={mat('#fbf8f1')}><boxGeometry args={[0.18, 0.08, 0.01]} /></mesh>
    </group>
  );
}

export function Campsite() {
  const fire = useRef<THREE.PointLight>(null);
  const flame = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const f = 0.8 + Math.sin(clock.elapsedTime * 13) * 0.15 + Math.sin(clock.elapsedTime * 7.3) * 0.1;
    if (fire.current) fire.current.intensity = 1.8 * f;
    if (flame.current) flame.current.scale.set(1, f * 1.1, 1);
  });
  return (
    <group>
      <mesh castShadow position={[-0.3, 0.22, 0]} rotation={[0, Math.PI / 4, 0]} material={mat('#e4b04a')}><coneGeometry args={[0.36, 0.44, 4]} /></mesh>
      <mesh castShadow position={[0.35, 0.18, -0.35]} rotation={[0, 0.3, 0]} material={mat('#5f9fb2')}><coneGeometry args={[0.28, 0.36, 4]} /></mesh>
      <group position={[0.25, 0, 0.3]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[0, 0.03, 0]} rotation={[0, (i * Math.PI) / 4, Math.PI / 2]} material={mat('#8a6a4a')}><cylinderGeometry args={[0.02, 0.02, 0.24, 4]} /></mesh>
        ))}
        <mesh ref={flame} position={[0, 0.1, 0]} material={mat('#f2a541', { emissive: '#e4b04a' })}><coneGeometry args={[0.07, 0.18, 5]} /></mesh>
        <pointLight ref={fire} position={[0, 0.25, 0]} color="#ffb35c" distance={2.2} intensity={1.6} />
      </group>
      {[-0.05, 0.55].map((x) => <mesh key={x} castShadow position={[x, 0.05, 0.45]} material={mat('#8a6a4a')}><cylinderGeometry args={[0.06, 0.06, 0.1, 6]} /></mesh>)}
    </group>
  );
}

export function MemorialPlaza() {
  const water = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (water.current) water.current.position.y = 0.58 + Math.sin(clock.elapsedTime * 3) * 0.025; });
  return (
    <group>
      <mesh receiveShadow position={[0, 0.03, 0]} material={mat('#e9dfc9')}><cylinderGeometry args={[1.45, 1.5, 0.06, 16]} /></mesh>
      <mesh receiveShadow position={[0, 0.07, 0]} material={mat('#dccfb2')}><cylinderGeometry args={[1.0, 1.0, 0.03, 16]} /></mesh>
      <mesh castShadow position={[0, 0.16, 0]} material={mat('#cfc4ae')}><cylinderGeometry args={[0.5, 0.55, 0.16, 12]} /></mesh>
      <mesh position={[0, 0.25, 0]} material={mat('#86bccb', { rough: 0.3 })}><cylinderGeometry args={[0.43, 0.43, 0.02, 12]} /></mesh>
      <mesh castShadow position={[0, 0.4, 0]} material={mat('#cfc4ae')}><cylinderGeometry args={[0.06, 0.1, 0.32, 6]} /></mesh>
      <mesh ref={water} position={[0, 0.58, 0]} material={mat('#b2d6de', { opacity: 0.85 })}><icosahedronGeometry args={[0.1, 0]} /></mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        const colors = ['#d48a6b', '#e4b04a', '#86ad66', '#5f9fb2', '#9b8bb4', '#efc96c'];
        return (
          <group key={i} position={[Math.cos(a) * 1.25, 0, Math.sin(a) * 1.25]}>
            <mesh castShadow position={[0, 0.45, 0]} material={mat('#8a6a4a')}><cylinderGeometry args={[0.015, 0.015, 0.9, 4]} /></mesh>
            <mesh castShadow position={[0.1, 0.78, 0]} material={mat(colors[i])}><boxGeometry args={[0.2, 0.12, 0.01]} /></mesh>
          </group>
        );
      })}
    </group>
  );
}

/** 未解鎖地標：木牌 + 半透明鷹架 */
export function LockedSite({ label }: { label: string }) {
  return (
    <group>
      <mesh position={[0, 0.25, 0]} material={mat('#8a6a4a')}><cylinderGeometry args={[0.025, 0.025, 0.5, 4]} /></mesh>
      <mesh castShadow position={[0, 0.46, 0.02]} material={mat('#e4d6b5')}><boxGeometry args={[0.38, 0.16, 0.03]} /></mesh>
      <mesh position={[0, 0.25, 0]} material={mat('#fbf8f1', { opacity: 0.25 })}><boxGeometry args={[0.7, 0.5, 0.7]} /></mesh>
      <group userData={{ label }} />
    </group>
  );
}

export function Cloud({ scale = 1 }: { scale?: number }) {
  return (
    <group scale={scale}>
      {[[0, 0, 0, 0.5], [0.45, -0.08, 0.1, 0.38], [-0.45, -0.1, 0, 0.36], [0.1, 0.2, -0.1, 0.34]].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} material={mat('#ffffff', { opacity: 0.92 })}><icosahedronGeometry args={[r, 0]} /></mesh>
      ))}
    </group>
  );
}

export function Boat() {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.position.y = Math.sin(clock.elapsedTime * 1.4) * 0.03;
    ref.current.rotation.z = Math.sin(clock.elapsedTime * 1.1) * 0.06;
  });
  return (
    <group ref={ref}>
      <mesh castShadow position={[0, 0.05, 0]} scale={[1, 0.5, 0.45]} material={mat('#d48a6b')}><cylinderGeometry args={[0.32, 0.2, 0.2, 6]} /></mesh>
      <mesh castShadow position={[0, 0.35, 0]} material={mat('#8a6a4a')}><cylinderGeometry args={[0.015, 0.015, 0.5, 4]} /></mesh>
      <mesh castShadow position={[0.1, 0.36, 0]} rotation={[0, 0, -0.05]} material={mat('#fbf8f1')}><coneGeometry args={[0.15, 0.4, 3]} /></mesh>
    </group>
  );
}

export function Umbrella({ color = '#d48a6b' }: { color?: string }) {
  return (
    <group>
      <mesh position={[0, 0.2, 0]} material={mat('#8a6a4a')}><cylinderGeometry args={[0.012, 0.012, 0.4, 4]} /></mesh>
      <mesh castShadow position={[0, 0.4, 0]} material={mat(color)}><coneGeometry args={[0.22, 0.1, 8]} /></mesh>
    </group>
  );
}
