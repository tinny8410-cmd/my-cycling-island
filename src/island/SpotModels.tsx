// 雙北真實景點的低多邊形模型（每種模型一個元件）。每個模型約 1 單位寬、1–1.8 單位高；未解鎖時以灰色半透明「幽靈」呈現。
import type { SpotModel } from '@/lib/taipei';
import { mat } from './Models';
import type * as THREE from 'three';

type C = (color: string, opts?: { emissive?: string }) => THREE.Material;

export function SpotMesh({ model, color, ghost, night }: { model: SpotModel; color?: string; ghost: boolean; night: boolean }) {
  const c: C = ghost ? () => mat('#bdb8ad', { opacity: 0.55 }) : (col, o) => mat(col, night && o?.emissive ? { emissive: o.emissive } : {});
  const M = MODELS[model];
  return <M c={c} color={color} />;
}

const Base = ({ c, r = 0.55, col = '#e9dfc9' }: { c: C; r?: number; col?: string }) => (
  <mesh receiveShadow position={[0, 0.03, 0]} material={c(col)}><cylinderGeometry args={[r, r + 0.05, 0.06, 8]} /></mesh>
);

const MODELS: Record<SpotModel, (p: { c: C; color?: string }) => JSX.Element> = {
  crescentBridge: ({ c }) => {
    // 彎月形橋面（平面上往一側彎）＋ 向外傾斜的白色主拱 ＋ 吊索；夜晚橋面兩側亮起紫藍色燈帶
    const N = 12;
    const deck = Array.from({ length: N }, (_, i) => {
      const t = (i + 0.5) / N - 0.5;
      return { x: t * 1.6, z: 0.28 - 1.12 * t * t, rot: Math.atan(2.24 * t) };
    });
    const arch = Array.from({ length: 11 }, (_, i) => {
      const t = i / 10, a = Math.PI * t;
      return { x: -0.7 + 1.4 * t, y: 0.22 + Math.sin(a) * 0.78, rot: Math.cos(a) * 1.05 };
    });
    return (
      <group>
        {[-0.82, 0.82].map((x) => <mesh key={x} castShadow position={[x, 0.09, 0.0]} material={c('#b9b2a4')}><boxGeometry args={[0.14, 0.26, 0.3]} /></mesh>)}
        {deck.map((d, i) => (
          <group key={i} position={[d.x, 0.2, d.z]} rotation={[0, d.rot, 0]}>
            <mesh castShadow receiveShadow material={c('#f4f1ea')}><boxGeometry args={[0.15, 0.04, 0.22]} /></mesh>
            <mesh position={[0, 0.03, 0.11]} material={c(i % 2 ? '#8c7ae6' : '#5fb8d6', { emissive: i % 2 ? '#9d8cff' : '#6fe0ff' })}><boxGeometry args={[0.15, 0.025, 0.02]} /></mesh>
            <mesh position={[0, 0.03, -0.11]} material={c(i % 2 ? '#5fb8d6' : '#8c7ae6', { emissive: i % 2 ? '#6fe0ff' : '#9d8cff' })}><boxGeometry args={[0.15, 0.025, 0.02]} /></mesh>
          </group>
        ))}
        <group rotation={[-0.38, 0, 0]} position={[0, 0, -0.08]}>
          {arch.map((p, i) => (
            <mesh key={i} castShadow position={[p.x, p.y, 0]} rotation={[0, 0, p.rot]} material={c('#ffffff', { emissive: '#d9ecff' })}><boxGeometry args={[0.17, 0.06, 0.06]} /></mesh>
          ))}
        </group>
        {deck.slice(2, -2).map((d, i) => {
          const top = 0.22 + Math.sin(Math.PI * ((d.x + 0.7) / 1.4)) * 0.78;
          const h = top - 0.2;
          // 吊索：從橋面拉到傾斜主拱
          const az = -0.08 - Math.sin(0.38) * top;
          const dz = az - d.z;
          return (
            <mesh key={i} position={[d.x, 0.2 + h / 2, d.z + dz / 2]} rotation={[Math.atan2(dz, h), 0, 0]} material={c('#e6e1d6')}>
              <boxGeometry args={[0.01, Math.hypot(h, dz), 0.01]} />
            </mesh>
          );
        })}
      </group>
    );
  },
  fju: ({ c }) => (
    // 輔仁大學：淨心堂（十字架尖塔）＋ 圓頂中美堂 ＋ 校舍與校門
    <group>
      <Base c={c} r={0.62} col="#dfe6d2" />
      <group position={[-0.28, 0, -0.1]}>
        <mesh castShadow position={[0, 0.28, 0]} material={c('#f3efe6')}><boxGeometry args={[0.36, 0.44, 0.5]} /></mesh>
        <mesh castShadow position={[0, 0.58, 0]} rotation={[0, 0, Math.PI / 4]} scale={[1, 1, 1]} material={c('#3f6fa8')}><boxGeometry args={[0.28, 0.28, 0.52]} /></mesh>
        <mesh castShadow position={[0, 0.82, 0.22]} material={c('#f3efe6')}><boxGeometry args={[0.12, 0.5, 0.12]} /></mesh>
        <mesh castShadow position={[0, 1.16, 0.22]} material={c('#e2b23d', { emissive: '#ffd36b' })}><boxGeometry args={[0.03, 0.24, 0.03]} /></mesh>
        <mesh castShadow position={[0, 1.2, 0.22]} material={c('#e2b23d', { emissive: '#ffd36b' })}><boxGeometry args={[0.14, 0.03, 0.03]} /></mesh>
      </group>
      <group position={[0.25, 0, 0.05]}>
        <mesh castShadow position={[0, 0.16, 0]} material={c('#e9e4d8')}><cylinderGeometry args={[0.26, 0.28, 0.22, 10]} /></mesh>
        <mesh castShadow position={[0, 0.27, 0]} scale={[1, 0.55, 1]} material={c('#9cc0dc')}><sphereGeometry args={[0.26, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
      </group>
      <mesh castShadow position={[0.22, 0.17, -0.38]} material={c('#c98e6a')}><boxGeometry args={[0.5, 0.28, 0.16]} /></mesh>
      {[-0.16, 0.16].map((x) => <mesh key={x} castShadow position={[x + 0.05, 0.16, 0.48]} material={c('#3f6fa8')}><boxGeometry args={[0.06, 0.26, 0.06]} /></mesh>)}
      <mesh castShadow position={[0.05, 0.31, 0.48]} material={c('#3f6fa8')}><boxGeometry args={[0.42, 0.05, 0.07]} /></mesh>
    </group>
  ),
  nccu: ({ c }) => (
    // 政治大學：指南山 ＋ 紅磚行政大樓（中式屋頂）＋ 圖書館與校門
    <group>
      <Base c={c} r={0.62} col="#dfe6d2" />
      <mesh castShadow position={[-0.1, 0.32, -0.42]} scale={[1.6, 1, 0.8]} material={c('#7fae6a')}><coneGeometry args={[0.36, 0.62, 6]} /></mesh>
      <mesh castShadow position={[0.38, 0.22, -0.38]} scale={[1.2, 1, 0.8]} material={c('#93bd7a')}><coneGeometry args={[0.24, 0.4, 6]} /></mesh>
      <group position={[0, 0, 0.02]}>
        <mesh castShadow position={[0, 0.2, 0]} material={c('#b5583f')}><boxGeometry args={[0.7, 0.3, 0.3]} /></mesh>
        <group position={[0, 0.45, 0]} scale={[1.42, 1, 0.62]}>
          <mesh castShadow rotation={[0, Math.PI / 4, 0]} material={c('#3e7b61')}><coneGeometry args={[0.36, 0.22, 4]} /></mesh>
        </group>
        <mesh castShadow position={[0, 0.36, 0]} material={c('#efe7d6')}><boxGeometry args={[0.74, 0.03, 0.34]} /></mesh>
        {[-0.24, -0.08, 0.08, 0.24].map((x) => <mesh key={x} position={[x, 0.2, 0.152]} material={c('#f6e7b9', { emissive: '#ffe08a' })}><boxGeometry args={[0.06, 0.1, 0.01]} /></mesh>)}
      </group>
      <mesh castShadow position={[0.36, 0.14, 0.3]} material={c('#c96f52')}><boxGeometry args={[0.24, 0.22, 0.24]} /></mesh>
      {[-0.44, -0.2].map((x) => <mesh key={x} castShadow position={[x, 0.16, 0.44]} material={c('#efe7d6')}><boxGeometry args={[0.07, 0.26, 0.07]} /></mesh>)}
      <mesh castShadow position={[-0.32, 0.31, 0.44]} material={c('#efe7d6')}><boxGeometry args={[0.34, 0.05, 0.08]} /></mesh>
    </group>
  ),
  tower: ({ c }) => (
    <group>
      <Base c={c} r={0.4} />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <mesh key={i} castShadow position={[0, 0.2 + i * 0.19, 0]} material={c(i % 2 ? '#7fb3c4' : '#93c3d0', { emissive: '#9fd8ff' })}>
          <cylinderGeometry args={[0.13, 0.18, 0.19, 4]} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 1.72, 0]} material={c('#6fa3b4')}><cylinderGeometry args={[0.07, 0.12, 0.14, 4]} /></mesh>
      <mesh castShadow position={[0, 1.98, 0]} material={c('#d9d4c7')}><cylinderGeometry args={[0.012, 0.03, 0.4, 4]} /></mesh>
      <mesh castShadow position={[0.08, 0.06, 0.24]} material={c('#c9c2b3')}><boxGeometry args={[0.5, 0.12, 0.2]} /></mesh>
    </group>
  ),
  palace: ({ c }) => (
    <group>
      <Base c={c} r={0.6} col="#d9cdb0" />
      <mesh castShadow position={[0, 0.2, 0]} material={c('#e9e1cf')}><boxGeometry args={[0.95, 0.28, 0.5]} /></mesh>
      {[-0.38, -0.19, 0, 0.19, 0.38].map((x) => <mesh key={x} castShadow position={[x, 0.46, 0.2]} material={c('#c8452f')}><boxGeometry args={[0.05, 0.26, 0.05]} /></mesh>)}
      <mesh castShadow position={[0, 0.48, 0]} material={c('#c8452f')}><boxGeometry args={[0.85, 0.24, 0.42]} /></mesh>
      <mesh castShadow position={[0, 0.72, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.5, 1, 0.75]} material={c('#e2b23d')}><coneGeometry args={[0.5, 0.3, 4]} /></mesh>
      <mesh castShadow position={[0, 0.92, 0]} material={c('#c8452f')}><boxGeometry args={[0.4, 0.14, 0.24]} /></mesh>
      <mesh castShadow position={[0, 1.06, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.5, 1, 0.75]} material={c('#e2b23d')}><coneGeometry args={[0.26, 0.18, 4]} /></mesh>
    </group>
  ),
  pier: ({ c }) => (
    <group>
      <mesh receiveShadow position={[0, 0.06, 0]} material={c('#b08560')}><boxGeometry args={[1.1, 0.06, 0.35]} /></mesh>
      {[-0.45, -0.15, 0.15, 0.45].map((x) => <mesh key={x} castShadow position={[x, -0.05, 0.2]} material={c('#8a6a4a')}><cylinderGeometry args={[0.03, 0.03, 0.25, 4]} /></mesh>)}
      <group position={[0.15, 0.08, 0.45]}>
        <mesh castShadow scale={[1, 0.5, 0.45]} material={c('#f3e6cf')}><sphereGeometry args={[0.32, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        <mesh castShadow position={[0, 0.35, 0]} material={c('#8a6a4a')}><cylinderGeometry args={[0.015, 0.015, 0.6, 4]} /></mesh>
        <mesh castShadow position={[0.12, 0.38, 0]} rotation={[0, 0, -0.1]} material={c('#d48a6b')}><coneGeometry args={[0.16, 0.45, 3]} /></mesh>
      </group>
      <mesh castShadow position={[-0.35, 0.25, -0.05]} material={c('#e4b04a')}><boxGeometry args={[0.32, 0.3, 0.22]} /></mesh>
      <mesh castShadow position={[0.05, 0.22, -0.05]} material={c('#5f9fb2')}><boxGeometry args={[0.32, 0.26, 0.22]} /></mesh>
    </group>
  ),
  archBridge: ({ c, color = '#d84a3a' }) => {
    const arch = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8, a = Math.PI * t;
      return { x: -0.65 + 1.3 * t, y: 0.18 + Math.sin(a) * 0.55, rot: Math.cos(a) * 0.9 };
    });
    return (
      <group>
        <mesh castShadow receiveShadow position={[0, 0.2, 0]} material={c('#d9d4c7')}><boxGeometry args={[1.5, 0.05, 0.28]} /></mesh>
        {[-0.7, 0.7].map((x) => <mesh key={x} castShadow position={[x, 0.08, 0]} material={c('#a9a294')}><boxGeometry args={[0.1, 0.24, 0.3]} /></mesh>)}
        {[-0.12, 0.12].map((z) => arch.map((p, i) => (
          <mesh key={`${z}-${i}`} castShadow position={[p.x, p.y, z]} rotation={[0, 0, p.rot]} material={c(color)}><boxGeometry args={[0.2, 0.05, 0.04]} /></mesh>
        )))}
        {arch.slice(1, -1).map((p, i) => <mesh key={i} position={[p.x, (p.y + 0.2) / 2, 0]} material={c('#efe7d6')}><boxGeometry args={[0.015, p.y - 0.2, 0.22]} /></mesh>)}
      </group>
    );
  },
  loverBridge: ({ c }) => (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.15, 0]} rotation={[0, 0, 0]} material={c('#fbf8f1')}><boxGeometry args={[1.3, 0.05, 0.24]} /></mesh>
      <mesh castShadow position={[0.1, 0.65, 0]} rotation={[0, 0, -0.35]} material={c('#fbf8f1')}><boxGeometry args={[0.06, 1.05, 0.06]} /></mesh>
      {[-0.5, -0.3, -0.1, 0.3, 0.5].map((x, i) => (
        <mesh key={i} position={[x * 0.9 + 0.12, 0.4 + (0.5 - Math.abs(x)) * 0.5, 0]} rotation={[0, 0, x < 0.2 ? -0.9 : 0.9]} material={c('#e9e1cf')}><boxGeometry args={[0.012, 0.6 - Math.abs(x) * 0.6, 0.012]} /></mesh>
      ))}
      <mesh position={[-0.55, 0.42, -0.35]} material={c('#efc96c', { emissive: '#f6b45a' })}><sphereGeometry args={[0.12, 8, 6]} /></mesh>
      <mesh castShadow position={[0.55, 0.2, 0.32]} material={c('#d48a6b')}><boxGeometry args={[0.28, 0.22, 0.2]} /></mesh>
    </group>
  ),
  peak: ({ c }) => (
    <group>
      <mesh castShadow position={[0, 0.02, 0]} material={c('#c9b88a')}><cylinderGeometry args={[0.38, 0.45, 0.06, 6]} /></mesh>
      {[[-0.2, 0.1], [0.22, 0.05], [0.05, -0.25], [-0.25, -0.18]].map(([x, z], i) => (
        <mesh key={i} castShadow position={[x, 0.16, z]} material={c('#e8d9b0')}><coneGeometry args={[0.07, 0.3, 4]} /></mesh>
      ))}
      <mesh castShadow position={[0, 0.45, 0]} material={c('#8a6a4a')}><cylinderGeometry args={[0.018, 0.018, 0.85, 4]} /></mesh>
      <mesh castShadow position={[0.14, 0.78, 0]} material={c('#5f9fb2')}><boxGeometry args={[0.26, 0.16, 0.01]} /></mesh>
      <mesh castShadow position={[0.12, 0.1, 0.12]} material={c('#a69f93')}><dodecahedronGeometry args={[0.1, 0]} /></mesh>
    </group>
  ),
  summit: ({ c }) => (
    <group>
      <mesh castShadow position={[0, 0.02, 0]} material={c('#d9cdb0')}><cylinderGeometry args={[0.42, 0.48, 0.05, 7]} /></mesh>
      <mesh castShadow position={[-0.15, 0.3, 0]} material={c('#8a6a4a')}><boxGeometry args={[0.05, 0.55, 0.05]} /></mesh>
      <mesh castShadow position={[0.15, 0.3, 0]} material={c('#8a6a4a')}><boxGeometry args={[0.05, 0.55, 0.05]} /></mesh>
      <mesh castShadow position={[0, 0.5, 0]} material={c('#f3e6cf')}><boxGeometry args={[0.5, 0.2, 0.04]} /></mesh>
      <group position={[0.2, 0.05, 0.25]} rotation={[0, 0.6, 0]} scale={0.9}>
        <mesh position={[-0.12, 0.09, 0]} rotation={[Math.PI / 2, 0, 0]} material={c('#3d4a5a')}><torusGeometry args={[0.08, 0.015, 4, 10]} /></mesh>
        <mesh position={[0.12, 0.09, 0]} rotation={[Math.PI / 2, 0, 0]} material={c('#3d4a5a')}><torusGeometry args={[0.08, 0.015, 4, 10]} /></mesh>
        <mesh position={[0, 0.15, 0]} rotation={[0, 0, 0.3]} material={c('#d84a4a')}><boxGeometry args={[0.26, 0.025, 0.025]} /></mesh>
      </group>
    </group>
  ),
  gondola: ({ c }) => (
    <group>
      <mesh castShadow position={[-0.5, 0.45, 0]} material={c('#a9a294')}><boxGeometry args={[0.06, 0.9, 0.06]} /></mesh>
      <mesh castShadow position={[0.5, 0.75, 0]} material={c('#a9a294')}><boxGeometry args={[0.06, 1.5, 0.06]} /></mesh>
      <mesh position={[0, 1.2, 0]} rotation={[0, 0, Math.atan2(0.6, 1)]} material={c('#3d4a5a')}><boxGeometry args={[1.17, 0.012, 0.012]} /></mesh>
      {[-0.2, 0.25].map((x, i) => (
        <group key={i} position={[x, 1.2 + (x + 0.5) * 0.6 - 0.6 - 0.18, 0]}>
          <mesh position={[0, 0.12, 0]} material={c('#3d4a5a')}><boxGeometry args={[0.01, 0.14, 0.01]} /></mesh>
          <mesh castShadow material={c(i ? '#e0712f' : '#2f7fc4')}><boxGeometry args={[0.16, 0.14, 0.14]} /></mesh>
        </group>
      ))}
      {[[-0.2, 0.25], [0.15, 0.3], [0.3, -0.2], [-0.25, -0.25]].map(([x, z], i) => (
        <mesh key={i} castShadow position={[x, 0.07, z]} material={c('#6c9150')}><sphereGeometry args={[0.12, 5, 3]} /></mesh>
      ))}
    </group>
  ),
  suspension: ({ c }) => (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.22, 0]} material={c('#e9e1cf')}><boxGeometry args={[1.5, 0.04, 0.2]} /></mesh>
      {[-0.55, 0.55].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh castShadow position={[0, 0.4, -0.1]} material={c('#fbf8f1')}><boxGeometry args={[0.06, 0.8, 0.06]} /></mesh>
          <mesh castShadow position={[0, 0.4, 0.1]} material={c('#fbf8f1')}><boxGeometry args={[0.06, 0.8, 0.06]} /></mesh>
          <mesh castShadow position={[0, 0.78, 0]} material={c('#fbf8f1')}><boxGeometry args={[0.08, 0.06, 0.28]} /></mesh>
        </group>
      ))}
      {[-0.1, 0.1].map((z) => Array.from({ length: 11 }, (_, i) => {
        const x = -0.55 + i * 0.11, y = 0.78 - Math.sin((i / 10) * Math.PI) * 0.5;
        return <mesh key={`${z}${i}`} position={[x, y, z]} material={c('#d9d4c7')}><boxGeometry args={[0.12, 0.012, 0.012]} /></mesh>;
      }))}
    </group>
  ),
  waterfall: ({ c }) => (
    <group>
      <mesh castShadow position={[0, 0.45, -0.2]} material={c('#8f8a7e')}><boxGeometry args={[0.9, 0.9, 0.35]} /></mesh>
      <mesh castShadow position={[-0.32, 0.6, 0]} material={c('#a69f93')}><dodecahedronGeometry args={[0.25, 0]} /></mesh>
      <mesh castShadow position={[0.33, 0.55, 0]} material={c('#a69f93')}><dodecahedronGeometry args={[0.22, 0]} /></mesh>
      <mesh position={[0, 0.45, -0.01]} material={c('#bfe3ee', { emissive: '#8fc8da' })}><boxGeometry args={[0.28, 0.9, 0.04]} /></mesh>
      <mesh position={[0, 0.04, 0.2]} material={c('#86bccb')}><cylinderGeometry args={[0.38, 0.4, 0.05, 8]} /></mesh>
      <mesh castShadow position={[0.3, 1.0, -0.15]} material={c('#5d8a4a')}><coneGeometry args={[0.15, 0.35, 6]} /></mesh>
    </group>
  ),
  tea: ({ c }) => (
    <group>
      {[0, 1, 2].map((r) => (
        <group key={r} position={[0, r * 0.1, -0.3 + r * 0.25]}>
          <mesh receiveShadow position={[0, 0.02, 0]} material={c('#b89a6a')}><boxGeometry args={[1.1, 0.06 + r * 0.2, 0.26]} /></mesh>
          {[-0.4, -0.2, 0, 0.2, 0.4].map((x) => <mesh key={x} castShadow position={[x, 0.1 + r * 0.1, 0]} scale={[1, 0.6, 0.8]} material={c(r % 2 ? '#6c9150' : '#7fae5e')}><sphereGeometry args={[0.1, 5, 3]} /></mesh>)}
        </group>
      ))}
      <mesh castShadow position={[0.45, 0.55, 0.15]} material={c('#e4b04a')}><coneGeometry args={[0.12, 0.08, 8]} /></mesh>
    </group>
  ),
  lanterns: ({ c }) => (
    <group>
      <mesh receiveShadow position={[0, 0.03, 0]} material={c('#a69f93')}><boxGeometry args={[1.2, 0.04, 0.12]} /></mesh>
      {[-0.4, -0.2, 0, 0.2, 0.4].map((x) => <mesh key={x} position={[x, 0.06, 0]} material={c('#8a6a4a')}><boxGeometry args={[0.04, 0.02, 0.3]} /></mesh>)}
      {[[-0.4, -0.3], [0.4, -0.25]].map(([x, z], i) => <mesh key={i} castShadow position={[x, 0.2, z]} material={c('#e9dcc0')}><boxGeometry args={[0.3, 0.32, 0.26]} /></mesh>)}
      {[[-0.15, 0.7, 0.1, '#e0712f'], [0.2, 1.0, -0.05, '#d84a4a'], [0.0, 1.35, 0.2, '#e4b04a'], [-0.3, 1.15, -0.1, '#d84a4a']].map(([x, y, z, col], i) => (
        <mesh key={i} castShadow position={[x as number, y as number, z as number]} material={c(col as string, { emissive: '#ffb45a' })}><cylinderGeometry args={[0.1, 0.07, 0.2, 6]} /></mesh>
      ))}
    </group>
  ),
  oldStreet: ({ c }) => (
    <group>
      {[[-0.3, 0.0, -0.25], [0.05, 0.12, -0.2], [0.38, 0.24, -0.15], [-0.25, -0.08, 0.2], [0.15, 0.04, 0.25]].map(([x, y, z], i) => (
        <group key={i} position={[x, Math.max(0, y), z]}>
          <mesh castShadow position={[0, 0.17, 0]} material={c(i % 2 ? '#e9dcc0' : '#d9c7a3')}><boxGeometry args={[0.3, 0.34, 0.26]} /></mesh>
          <mesh castShadow position={[0, 0.39, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1, 1, 0.85]} material={c('#7a5240')}><coneGeometry args={[0.25, 0.14, 4]} /></mesh>
          <mesh position={[0.1, 0.12, 0.14]} material={c('#d84a4a', { emissive: '#ff8a5a' })}><sphereGeometry args={[0.04, 6, 4]} /></mesh>
        </group>
      ))}
      {[0, 1, 2].map((i) => <mesh key={i} receiveShadow position={[0.1 - i * 0.1, 0.02 + i * 0.04, 0.0]} material={c('#c9c2b3')}><boxGeometry args={[0.12, 0.04, 0.16]} /></mesh>)}
    </group>
  ),
  beach: ({ c }) => (
    <group>
      <mesh receiveShadow position={[0, 0.02, 0]} scale={[1.3, 1, 0.8]} material={c('#f0dfae')}><cylinderGeometry args={[0.5, 0.55, 0.05, 10]} /></mesh>
      {[[-0.25, 0, '#d48a6b'], [0.25, 0.15, '#5f9fb2']].map(([x, z, col], i) => (
        <group key={i} position={[x as number, 0, z as number]}>
          <mesh castShadow position={[0, 0.25, 0]} material={c('#efe7d6')}><cylinderGeometry args={[0.012, 0.012, 0.5, 4]} /></mesh>
          <mesh castShadow position={[0, 0.5, 0]} material={c(col as string)}><coneGeometry args={[0.26, 0.14, 8]} /></mesh>
        </group>
      ))}
      <mesh castShadow position={[0.05, 0.06, -0.25]} rotation={[0, 0.4, 0]} material={c('#e4b04a')}><boxGeometry args={[0.3, 0.04, 0.12]} /></mesh>
    </group>
  ),
  queenRock: ({ c }) => (
    <group>
      <mesh receiveShadow position={[0, 0.03, 0]} material={c('#d9c7a3')}><cylinderGeometry args={[0.5, 0.55, 0.06, 7]} /></mesh>
      <mesh castShadow position={[0, 0.25, 0]} material={c('#b08d63')}><cylinderGeometry args={[0.06, 0.16, 0.4, 6]} /></mesh>
      <mesh castShadow position={[0.03, 0.55, 0]} rotation={[0, 0, -0.25]} scale={[0.75, 1.1, 0.8]} material={c('#c49a6c')}><dodecahedronGeometry args={[0.22, 0]} /></mesh>
      <mesh castShadow position={[0.14, 0.72, 0]} rotation={[0, 0, 0.5]} material={c('#b08d63')}><coneGeometry args={[0.07, 0.2, 5]} /></mesh>
      <mesh castShadow position={[-0.32, 0.12, 0.2]} material={c('#c49a6c')}><dodecahedronGeometry args={[0.12, 0]} /></mesh>
      <mesh castShadow position={[0.3, 0.1, -0.22]} material={c('#b08d63')}><dodecahedronGeometry args={[0.1, 0]} /></mesh>
    </group>
  ),
  temple: ({ c }) => (
    <group>
      <Base c={c} r={0.55} col="#d9c7a3" />
      <mesh castShadow position={[0, 0.22, 0]} material={c('#c8452f')}><boxGeometry args={[0.7, 0.32, 0.45]} /></mesh>
      <mesh castShadow position={[0, 0.45, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.5, 1, 0.9]} material={c('#3d6b5a')}><coneGeometry args={[0.42, 0.22, 4]} /></mesh>
      {[-0.33, 0.33].map((x) => <mesh key={x} castShadow position={[x, 0.58, 0]} rotation={[0, 0, x > 0 ? -0.6 : 0.6]} material={c('#e4b04a')}><coneGeometry args={[0.04, 0.16, 4]} /></mesh>)}
      <mesh castShadow position={[0, 0.6, 0]} material={c('#e4b04a')}><sphereGeometry args={[0.05, 6, 4]} /></mesh>
      {[-0.35, 0.35].map((x) => <mesh key={x} castShadow position={[x, 0.25, 0.4]} material={c('#b5654a')}><boxGeometry args={[0.18, 0.4, 0.16]} /></mesh>)}
    </group>
  ),
  ducks: ({ c }) => (
    <group>
      <mesh receiveShadow position={[0, 0.02, 0]} scale={[1.2, 1, 0.9]} material={c('#9fd0dc')}><cylinderGeometry args={[0.5, 0.5, 0.04, 10]} /></mesh>
      {[[-0.2, 0.05, 0], [0.18, -0.12, 1.4], [0.25, 0.2, 2.6]].map(([x, z, r], i) => (
        <group key={i} position={[x, 0.08, z]} rotation={[0, r, 0]} scale={0.9}>
          <mesh castShadow scale={[1.3, 0.8, 0.9]} material={c(i ? '#a07a52' : '#fbf8f1')}><sphereGeometry args={[0.1, 6, 4]} /></mesh>
          <mesh castShadow position={[0.1, 0.1, 0]} material={c('#3f8f4f')}><sphereGeometry args={[0.055, 6, 4]} /></mesh>
          <mesh castShadow position={[0.16, 0.09, 0]} rotation={[0, 0, -Math.PI / 2]} material={c('#e4b04a')}><coneGeometry args={[0.025, 0.06, 4]} /></mesh>
        </group>
      ))}
      {[[-0.45, -0.3], [0.5, -0.25], [-0.4, 0.35]].map(([x, z], i) => <mesh key={i} castShadow position={[x, 0.15, z]} material={c('#9fb56f')}><coneGeometry args={[0.04, 0.3, 4]} /></mesh>)}
    </group>
  ),
};
