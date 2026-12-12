import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { AdaptiveDpr, Html, Line, OrbitControls } from '@react-three/drei';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { LandmarkId, Ride } from '@/lib/types';
import type { IslandState } from '@/lib/island';
import { LANDMARK_INFO } from '@/lib/island';
import { rideTypeMeta } from '@/lib/constants';
import { MILESTONE_SITES, RIVERS, SPOTS, SPOT_BY_ID, URBAN_DISTRICTS, toWorld } from '@/lib/taipei';
import {
  DCODE, DISTRICTS, DISTRICT_BY_NAME, HCODE, NX, NZ, VY, XS, ZS, districtAt, groundY, meters, splitAD, surfaceY,
} from './geo';
import { BikeStation, Campsite, Cloud, LockedSite, Lighthouse, MemorialPlaza, Monument, MountainHut, PineTree, PopIn, mat } from './Models';
import { SpotMesh } from './SpotModels';
import type { Focus, RoutePreview, Selection } from './types';

export type { Focus, Selection } from './types';

// 鏡頭從南方斜上方看向北方，畫面上方 ≈ 北
const VIEW_DIR = new THREE.Vector3(0.3, 1.05, 1).normalize();
const TAIPEI_TARGET = new THREE.Vector3(1, 0.3, 4);
const TAIPEI_DIST = 78;
const TAIWAN_TARGET = (() => { const [x, z] = toWorld(120.97, 23.62); return new THREE.Vector3(x, 0, z); })();
const TAIWAN_DIST = 560;
/** 目前鏡頭距離（每幀更新，給縮放相關的元件使用） */
const cam = { dist: TAIPEI_DIST };

interface Props {
  island: IslandState;
  rides: Ride[];
  routes: RoutePreview[];
  quality: 'high' | 'low';
  night: boolean;
  selection: Selection;
  onSelect: (s: Selection) => void;
  focus: Focus;
  showLabels: boolean;
}

export default function IslandScene(props: Props) {
  const { quality, night } = props;
  return (
    <Canvas
      shadows={quality === 'high'}
      dpr={quality === 'high' ? [1, 2] : [1, 1.25]}
      camera={{ fov: 32, near: 1, far: 3000, position: TAIPEI_TARGET.clone().add(VIEW_DIR.clone().multiplyScalar(TAIPEI_DIST)).toArray() as [number, number, number] }}
      gl={{ antialias: quality === 'high', powerPreference: quality === 'high' ? 'high-performance' : 'low-power', alpha: true }}
      onPointerMissed={() => props.onSelect(null)}
      style={{ touchAction: 'none' }}
      aria-label="3D 台灣單車島嶼"
    >
      <AdaptiveDpr pixelated={false} />
      <DynamicFog night={night} />
      <hemisphereLight args={[night ? '#5a6a8f' : '#e4f3f6', night ? '#2b2a36' : '#e8d9b6', night ? 0.55 : 1.05]} />
      <Sun night={night} quality={quality} />
      <World {...props} />
      <CameraRig focus={props.focus} routes={props.routes} />
    </Canvas>
  );
}

function DynamicFog({ night }: { night: boolean }) {
  const fog = useMemo(() => new THREE.Fog(night ? '#28324a' : '#e3ecee', 100, 400), [night]);
  const scene = useThree((s) => s.scene);
  useEffect(() => { scene.fog = fog; return () => { scene.fog = null; }; }, [scene, fog]);
  useFrame(() => { fog.near = cam.dist * 1.5; fog.far = cam.dist * 4.2; });
  return null;
}

function Sun({ night, quality }: { night: boolean; quality: 'high' | 'low' }) {
  const light = useRef<THREE.DirectionalLight>(null);
  useLayoutEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target.position.set(TAIPEI_TARGET.x, 0, TAIPEI_TARGET.z);
    l.target.updateMatrixWorld();
  }, []);
  return (
    <directionalLight
      ref={light}
      position={[TAIPEI_TARGET.x + 35, 70, TAIPEI_TARGET.z + 25]}
      intensity={night ? 0.35 : 1.6}
      color={night ? '#9fb3e0' : '#fff1d6'}
      castShadow={quality === 'high'}
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-50}
      shadow-camera-right={50}
      shadow-camera-top={50}
      shadow-camera-bottom={-50}
      shadow-camera-near={1}
      shadow-camera-far={200}
      shadow-bias={-0.0008}
    />
  );
}

// ---------------- camera ----------------
function focusGoal(focus: Focus, routes: RoutePreview[], aspect: number): { target: THREE.Vector3; dist: number } {
  // 直式手機畫面比較窄，拉遠一點才看得到整個雙北
  const wide = Math.min(1, Math.max(0.55, aspect / 1.25));
  if (focus.view === 'taiwan') return { target: TAIWAN_TARGET.clone(), dist: TAIWAN_DIST / wide };
  const s = focus.selection;
  if (focus.view === 'selection' && s) {
    const at = (x: number, z: number, dist: number) => ({ target: new THREE.Vector3(x, groundY(x, z), z), dist });
    if (s.kind === 'district') {
      const d = DISTRICT_BY_NAME[s.name];
      if (d) {
        let a = Infinity, b = -Infinity;
        for (const r of d.rings) for (let k = 0; k < r.length; k += 2) { a = Math.min(a, r[k]); b = Math.max(b, r[k]); }
        return at(d.label[0], d.label[1], Math.max(30, Math.min(70, (b - a) * 2.6)));
      }
    }
    if (s.kind === 'spot') { const sp = SPOT_BY_ID[s.id]; if (sp) { const [x, z] = toWorld(sp.lon, sp.lat); return at(x, z, 14); } }
    if (s.kind === 'landmark') { const m = MILESTONE_SITES[s.id]; const [x, z] = toWorld(m.lon, m.lat); return at(x, z, s.id === 'forest' ? 26 : 14); }
    if (s.kind === 'route') {
      const r = routes.find((x) => x.ride_id === s.rideId);
      if (r && r.preview.length) {
        let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
        for (const [lon, lat] of r.preview) { const [x, z] = toWorld(lon, lat); a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, z); d = Math.max(d, z); }
        return at((a + c) / 2, (b + d) / 2, Math.max(12, Math.min(120, Math.max(c - a, d - b) * 2.4)));
      }
    }
  }
  return { target: TAIPEI_TARGET.clone(), dist: TAIPEI_DIST / wide };
}

function CameraRig({ focus, routes }: { focus: Focus; routes: RoutePreview[] }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const animating = useRef(true);
  const { camera } = useThree();
  // 只在 focus 改變時重新計算目標（routes 變動不打斷使用者操作）
  const routesRef = useRef(routes);
  routesRef.current = routes;
  const goal = useMemo(() => {
    const g = focusGoal(focus, routesRef.current, (camera as THREE.PerspectiveCamera).aspect || 1.5);
    return { target: g.target, pos: g.target.clone().add(VIEW_DIR.clone().multiplyScalar(g.dist)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);
  useEffect(() => { animating.current = true; }, [goal]);
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const stop = () => { animating.current = false; };
    c.addEventListener('start', stop);
    return () => c.removeEventListener('start', stop);
  }, []);
  useFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    if (animating.current) {
      const k = 1 - Math.exp(-dt * 3.2);
      c.target.lerp(goal.target, k);
      camera.position.lerp(goal.pos, k);
      c.update();
      if (camera.position.distanceTo(goal.pos) < goal.pos.distanceTo(goal.target) * 0.002) animating.current = false;
    }
    cam.dist = camera.position.distanceTo(c.target);
    // 平移速度隨距離調整
    c.panSpeed = 0.9;
  });
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={3}
      maxDistance={800}
      minPolarAngle={0.12}
      maxPolarAngle={Math.PI / 2.3}
      enablePan
      screenSpacePanning={false}
      rotateSpeed={0.6}
      zoomSpeed={0.9}
    />
  );
}

/** 依鏡頭距離縮放：遠看時地標放大，才看得到 */
function Scaler({ children, base = 1, min = 1.1, max = 4.5 }: { children: ReactNode; base?: number; min?: number; max?: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => { ref.current?.scale.setScalar(base * Math.min(max, Math.max(min, cam.dist / 42))); });
  return <group ref={ref}>{children}</group>;
}

/** 只在鏡頭距離落在範圍內時顯示 */
function ZoomGate({ min = 0, max = Infinity, children }: { min?: number; max?: number; children: ReactNode }) {
  const [on, setOn] = useState(cam.dist >= min && cam.dist <= max);
  useFrame(() => {
    const v = cam.dist >= min && cam.dist <= max;
    if (v !== on) setOn(v);
  });
  return on ? <>{children}</> : null;
}

// ---------------- world ----------------
const World = memo(function World({ island, rides, routes, quality, night, selection, onSelect, showLabels }: Props) {
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => {
    document.body.style.cursor = hover ? 'pointer' : '';
    return () => { document.body.style.cursor = ''; };
  }, [hover]);

  const pick = (s: Selection, key: string) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect(s); },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHover(key); },
    onPointerOut: () => setHover((h) => (h === key ? null : h)),
  });

  const selDistrict = selection?.kind === 'district' ? selection.name : null;
  const hoverDistrict = hover?.startsWith('d:') ? hover.slice(2) : null;
  const visited = island.districts;
  const labels = showLabels;

  return (
    <group>
      <Terrain visited={visited} selected={selDistrict} hovered={hoverDistrict} onSelect={onSelect} setHover={setHover} />
      <Ocean night={night} />
      <DistrictBorders />
      <Rivers bikeways={island.unlocked.has('first_road')} night={night} />
      <Routes routes={routes} rides={rides} selection={selection} onSelect={onSelect} hover={hover} setHover={setHover} />
      <Houses visited={visited} quality={quality} />
      <Forest forestOn={island.unlocked.has('forest')} totalKm={island.totalKm} quality={quality} />

      {/* ---- 雙北景點 ---- */}
      {SPOTS.map((s, i) => {
        const [x, z] = toWorld(s.lon, s.lat);
        const on = island.spots.has(s.id);
        const key = `s:${s.id}`;
        const active = (selection?.kind === 'spot' && selection.id === s.id) || hover === key;
        return (
          <group key={s.id} position={[x, groundY(x, z), z]} rotation={[0, s.rot ?? ((i * 0.7) % 1.2) - 0.3, 0]} {...pick({ kind: 'spot', id: s.id }, key)}>
            <Scaler>
              {on ? <PopIn delay={0.04 * i}><SpotMesh model={s.model} color={s.color} ghost={false} night={night} /></PopIn> : <SpotMesh model={s.model} color={s.color} ghost night={night} />}
              <Highlight active={active} radius={0.7} />
            </Scaler>
            {labels && (
              <ZoomGate max={quality === 'high' ? 170 : 70}>
                <Label y={2.2} on={on} text={s.name} />
              </ZoomGate>
            )}
          </group>
        );
      })}

      {/* ---- 島嶼成長地標（依里程解鎖） ---- */}
      {(Object.keys(MILESTONE_SITES) as LandmarkId[]).map((id, i) => {
        const site = MILESTONE_SITES[id];
        const [x, z] = toWorld(site.lon, site.lat);
        const on = island.unlocked.has(id);
        const key = `m:${id}`;
        const active = (selection?.kind === 'landmark' && selection.id === id) || hover === key;
        return (
          <group key={id} position={[x, groundY(x, z), z]} rotation={[0, id === 'bike_station' ? -0.6 : 0.3, 0]} {...pick({ kind: 'landmark', id }, key)}>
            <Scaler>
              {on ? (
                <PopIn delay={0.12 * i}>
                  {id === 'first_road' && <StartFlag />}
                  {id === 'bike_station' && <BikeStation />}
                  {id === 'monument' && <Monument />}
                  {id === 'mountain_hut' && <MountainHut />}
                  {id === 'forest' && <ForestSign />}
                  {id === 'campsite' && <Campsite />}
                  {id === 'lighthouse' && <Lighthouse night={night} />}
                  {id === 'memorial_plaza' && <group scale={0.6}><MemorialPlaza /></group>}
                </PopIn>
              ) : (
                <LockedSite label={LANDMARK_INFO[id].name} />
              )}
              <Highlight active={active} radius={0.65} />
            </Scaler>
            {labels && (
              <ZoomGate max={quality === 'high' ? 70 : 45}>
                <Label y={id === 'lighthouse' ? 2.4 : 1.8} on={on} text={LANDMARK_INFO[id].name} sub="島嶼成長" />
              </ZoomGate>
            )}
          </group>
        );
      })}

      {/* ---- 行政區名稱（拉近時顯示） ---- */}
      {labels && quality === 'high' && (
        <ZoomGate max={95}>
          {DISTRICTS.map((d) => {
            const v = visited.get(d.name);
            return (
              <Html key={d.name} position={[d.label[0], groundY(d.label[0], d.label[1]) + 0.6, d.label[1]]} center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}>
                <div className={`whitespace-nowrap font-display text-[11px] font-extrabold [text-shadow:0_1px_2px_rgba(255,255,255,.9)] ${v ? 'text-clay-600' : 'text-ink-500/80'}`}>{d.name}</div>
              </Html>
            );
          })}
        </ZoomGate>
      )}
      {/* ---- 拉遠時：台灣的地名 ---- */}
      {showLabels && (
        <ZoomGate min={170}>
          {[
            { t: '雙北', lon: 121.56, lat: 25.06, big: true }, { t: '雪山 3886m', lon: 121.231, lat: 24.383 }, { t: '玉山 3952m', lon: 120.957, lat: 23.47 },
            { t: '台中', lon: 120.68, lat: 24.15 }, { t: '台南', lon: 120.2, lat: 23.0 }, { t: '高雄', lon: 120.31, lat: 22.63 }, { t: '花蓮', lon: 121.6, lat: 23.98 }, { t: '台東', lon: 121.14, lat: 22.76 },
          ].map((p) => {
            const [x, z] = toWorld(p.lon, p.lat);
            return (
              <Html key={p.t} position={[x, groundY(x, z) + 3, z]} center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}>
                <div className={`whitespace-nowrap font-display font-extrabold text-white [text-shadow:0_1px_3px_rgba(0,0,0,.5)] ${p.big ? 'rounded-full bg-clay-500/80 px-2 py-0.5 text-sm' : 'text-xs'}`}>{p.t}</div>
              </Html>
            );
          })}
        </ZoomGate>
      )}

      <Clouds count={quality === 'high' ? 7 : 3} />
    </group>
  );
});

function Label({ y, on, text, sub }: { y: number; on: boolean; text: string; sub?: string }) {
  return (
    <Html position={[0, y, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
      <div className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold shadow ${on ? 'bg-white/90 text-ink-700' : 'bg-ink-700/60 text-sand-50'}`} title={sub}>
        {on ? text : `🔒 ${text}`}
      </div>
    </Html>
  );
}

function Highlight({ active, radius }: { active: boolean; radius: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 4) * 0.05);
  });
  if (!active) return null;
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
      <ringGeometry args={[radius, radius + 0.1, 32]} />
      <meshBasicMaterial color="#fff6d8" transparent opacity={0.95} depthWrite={false} />
    </mesh>
  );
}

function StartFlag() {
  return (
    <group>
      <mesh castShadow position={[0, 0.03, 0]} material={mat('#e9dfc9')}><cylinderGeometry args={[0.45, 0.5, 0.06, 10]} /></mesh>
      <mesh castShadow position={[0, 0.5, 0]} material={mat('#8a6a4a')}><cylinderGeometry args={[0.02, 0.02, 0.95, 4]} /></mesh>
      <mesh castShadow position={[0.16, 0.85, 0]} material={mat('#d48a6b')}><boxGeometry args={[0.3, 0.18, 0.01]} /></mesh>
    </group>
  );
}

function ForestSign() {
  return (
    <group>
      {[[-0.3, -0.1, 1.2], [0.25, -0.25, 1.0], [0.05, 0.3, 1.1]].map(([x, z, s], i) => <group key={i} position={[x, 0, z]}><PineTree scale={s} color={i % 2 ? '#4f7a42' : '#5d8a4a'} /></group>)}
      <mesh castShadow position={[0.45, 0.22, 0.2]} material={mat('#8a6a4a')}><boxGeometry args={[0.04, 0.44, 0.04]} /></mesh>
      <mesh castShadow position={[0.45, 0.42, 0.2]} material={mat('#e4d6b5')}><boxGeometry args={[0.3, 0.14, 0.03]} /></mesh>
    </group>
  );
}

// ---------------- terrain ----------------
const C_SAND = new THREE.Color('#ecdcae');
const C_CITY = new THREE.Color('#dcd5c2');
const C_SUN = new THREE.Color('#f2c95f');
const C_SEL = new THREE.Color('#fff0b8');
const C_FADE = new THREE.Color('#d3dccb');
const BANDS: [number, string][] = [[40, '#a9cd84'], [180, '#96c172'], [500, '#7aab5c'], [1200, '#61934e'], [2200, '#6f8158'], [3000, '#9a957f'], [9999, '#f1eee6']];
function bandColor(h: number) { for (const [lim, col] of BANDS) if (h < lim) return col; return BANDS[BANDS.length - 1][1]; }

interface TerrainData { geo: THREE.BufferGeometry; base: Float32Array; dist: Uint8Array; urban: Uint8Array; tris: number }

function buildTerrain(): TerrainData {
  const pos: number[] = [];
  const base: number[] = [];
  const dist: number[] = [];
  const urban: number[] = [];
  const c = new THREE.Color();
  const urbanIdx = new Set(DISTRICTS.map((d, i) => (URBAN_DISTRICTS.has(d.name) ? i + 1 : -1)));
  const tri = (ka: number, kb: number, kc: number, ia: number[], ib: number[], ic: number[]) => {
    if (!HCODE[ka] && !HCODE[kb] && !HCODE[kc]) return;
    pos.push(XS[ia[0]], VY[ka], ZS[ia[1]], XS[ib[0]], VY[kb], ZS[ib[1]], XS[ic[0]], VY[kc], ZS[ic[1]]);
    const hs = [ka, kb, kc].map((k) => meters(HCODE[k]));
    const h = (hs[0] + hs[1] + hs[2]) / 3;
    const anySea = !HCODE[ka] || !HCODE[kb] || !HCODE[kc];
    const span = Math.max(XS[ib[0]] - XS[ia[0]], ZS[ic[1]] - ZS[ia[1]], 0.3);
    const slope = (Math.max(...hs) - Math.min(...hs)) / 1000 / span;
    const dc = DCODE[ka] || DCODE[kb] || DCODE[kc];
    const isUrban = dc && urbanIdx.has(dc) && h < 90 ? 1 : 0;
    if (anySea && h < 40) c.copy(C_SAND);
    else if (isUrban) c.copy(C_CITY);
    else {
      c.set(bandColor(h));
      if (slope > 0.35 && h > 400) c.lerp(new THREE.Color('#8f8a7e'), 0.35);
    }
    // 低多邊形的色塊變化
    const n = Math.sin(ia[0] * 12.9898 + ia[1] * 78.233) * 43758.5453;
    c.multiplyScalar(0.96 + (n - Math.floor(n)) * 0.08);
    base.push(c.r, c.g, c.b);
    dist.push(dc);
    urban.push(isUrban);
  };
  for (let j = 0; j < NZ - 1; j++) {
    for (let i = 0; i < NX - 1; i++) {
      const a = j * NX + i, b = a + 1, cc = a + NX, d = cc + 1;
      const A = [i, j], B = [i + 1, j], Cc = [i, j + 1], D = [i + 1, j + 1];
      if (splitAD(i, j)) { tri(a, d, b, A, D, B); tri(a, cc, d, A, Cc, D); }
      else { tri(a, cc, b, A, Cc, B); tri(b, cc, d, B, Cc, D); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  geo.computeVertexNormals();
  return { geo, base: Float32Array.from(base), dist: Uint8Array.from(dist), urban: Uint8Array.from(urban), tris: base.length / 3 };
}

function Terrain({ visited, selected, hovered, onSelect, setHover }: {
  visited: Map<string, unknown>; selected: string | null; hovered: string | null; onSelect: (s: Selection) => void; setHover: (h: string | null) => void;
}) {
  const data = useMemo(buildTerrain, []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }), []);
  useEffect(() => () => { data.geo.dispose(); material.dispose(); }, [data, material]);
  // 依「騎過的行政區 / 選取 / 滑過」重新上色
  useEffect(() => {
    const col = data.geo.attributes.color as THREE.BufferAttribute;
    const arr = col.array as Float32Array;
    const vis = new Uint8Array(DISTRICTS.length + 1);
    DISTRICTS.forEach((d, i) => { if (visited.has(d.name)) vis[i + 1] = 1; });
    const sel = selected ? DISTRICT_BY_NAME[selected]?.index + 1 : -1;
    const hov = hovered ? DISTRICT_BY_NAME[hovered]?.index + 1 : -1;
    const c = new THREE.Color();
    for (let t = 0; t < data.tris; t++) {
      c.setRGB(data.base[t * 3], data.base[t * 3 + 1], data.base[t * 3 + 2]);
      const d = data.dist[t];
      if (!d) c.lerp(C_FADE, 0.32);
      else if (d === sel) c.lerp(C_SEL, 0.6);
      else if (vis[d]) c.lerp(C_SUN, data.urban[t] ? 0.5 : 0.32);
      if (d && d === hov && d !== sel) c.offsetHSL(0, 0, 0.06);
      for (let v = 0; v < 3; v++) { arr[t * 9 + v * 3] = c.r; arr[t * 9 + v * 3 + 1] = c.g; arr[t * 9 + v * 3 + 2] = c.b; }
    }
    col.needsUpdate = true;
  }, [data, visited, selected, hovered]);
  const last = useRef<string | null>(null);
  return (
    <mesh
      geometry={data.geo}
      material={material}
      receiveShadow
      castShadow
      onClick={(e) => {
        e.stopPropagation();
        const d = districtAt(e.point.x, e.point.z);
        onSelect(d ? { kind: 'district', name: d } : null);
      }}
      onPointerMove={(e) => {
        const d = districtAt(e.point.x, e.point.z);
        if (d !== last.current) { last.current = d; setHover(d ? `d:${d}` : null); }
      }}
      onPointerOut={() => { last.current = null; setHover(null); }}
    />
  );
}

function Ocean({ night }: { night: boolean }) {
  const R = 360;
  const c = TAIWAN_TARGET;
  return (
    <group position={[c.x, 0, c.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[R, 96]} />
        <meshStandardMaterial color={night ? '#3d5a73' : '#86bccb'} transparent opacity={0.82} roughness={0.25} metalness={0.05} />
      </mesh>
      {/* 微縮模型底座 */}
      <mesh position={[0, -1.6, 0]}>
        <cylinderGeometry args={[R, R, 3.2, 96, 1, true]} />
        <meshStandardMaterial color={night ? '#2f4a60' : '#5f9fb2'} />
      </mesh>
      <mesh position={[0, -3.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[R, 96]} />
        <meshStandardMaterial color={night ? '#28405a' : '#4f8ea3'} />
      </mesh>
      <mesh position={[0, -6, 0]}>
        <cylinderGeometry args={[R, R * 0.97, 5.6, 96, 1]} />
        <meshStandardMaterial color="#c9ae7a" flatShading />
      </mesh>
    </group>
  );
}

function DistrictBorders() {
  const geo = useMemo(() => {
    const pts: number[] = [];
    for (const d of DISTRICTS) for (const r of d.rings) {
      for (let k = 0; k < r.length - 2; k += 2) {
        const x1 = r[k], z1 = r[k + 1], x2 = r[k + 2], z2 = r[k + 3];
        pts.push(x1, Math.max(surfaceY(x1, z1), 0) + 0.06, z1, x2, Math.max(surfaceY(x2, z2), 0) + 0.06, z2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  return (
    <lineSegments geometry={geo} raycast={() => null}>
      <lineBasicMaterial color="#ffffff" transparent opacity={0.55} depthWrite={false} />
    </lineSegments>
  );
}

/** 沿著地表取樣一條經緯度折線（每 ~0.4 km 一點），回傳貼地的 3D 點 */
function drape(path: [number, number][], lift: number, offset = 0): THREE.Vector3[] {
  const w = path.map(([lon, lat]) => toWorld(lon, lat));
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < w.length - 1; i++) {
    const [x1, z1] = w[i], [x2, z2] = w[i + 1];
    const len = Math.hypot(x2 - x1, z2 - z1);
    const nx = len ? -(z2 - z1) / len : 0, nz = len ? (x2 - x1) / len : 0;
    const n = Math.max(1, Math.ceil(len / 0.4));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const x = x1 + (x2 - x1) * t + nx * offset, z = z1 + (z2 - z1) * t + nz * offset;
      out.push(new THREE.Vector3(x, Math.max(surfaceY(x, z), 0) + lift, z));
    }
  }
  const [lx, lz] = w[w.length - 1];
  out.push(new THREE.Vector3(lx, Math.max(surfaceY(lx, lz), 0) + lift, lz));
  return out;
}

function Rivers({ bikeways, night }: { bikeways: boolean; night: boolean }) {
  const lines = useMemo(() => RIVERS.map((r) => ({ name: r.name, water: drape(r.path, 0.07), lane: r.bikeway ? drape(r.path, 0.1, 0.35) : null })), []);
  return (
    <group>
      {lines.map((l) => (
        <group key={l.name}>
          <Line points={l.water} color={night ? '#5f8fb0' : '#5fa8c8'} lineWidth={3.5} raycast={() => null} />
          {bikeways && l.lane && <Line points={l.lane} color="#f3cf72" lineWidth={2} dashed dashSize={0.5} gapSize={0.3} raycast={() => null} />}
        </group>
      ))}
    </group>
  );
}

// ---------------- GPS routes ----------------
function Routes({ routes, rides, selection, onSelect, hover, setHover }: {
  routes: RoutePreview[]; rides: Ride[]; selection: Selection; onSelect: (s: Selection) => void; hover: string | null; setHover: (h: string | null) => void;
}) {
  const byId = useMemo(() => new Map(rides.map((r) => [r.id, r])), [rides]);
  const lines = useMemo(() => routes.filter((r) => byId.has(r.ride_id) && r.preview.length > 1).map((r) => ({ id: r.ride_id, pts: drape(r.preview, 0.16) })), [routes, byId]);
  return (
    <group>
      {lines.map((l, i) => {
        const ride = byId.get(l.id)!;
        const key = `r:${l.id}`;
        const active = (selection?.kind === 'route' && selection.rideId === l.id) || hover === key;
        const color = rideTypeMeta(ride.ride_type).color;
        const end = l.pts[l.pts.length - 1];
        return (
          <group key={l.id}>
            <Line
              points={l.pts}
              color={active ? '#fff2c9' : color}
              lineWidth={active ? 6 : 4}
              onClick={(e) => { e.stopPropagation(); onSelect({ kind: 'route', rideId: l.id }); }}
              onPointerOver={(e) => { e.stopPropagation(); setHover(key); }}
              onPointerOut={() => setHover(null)}
            />
            <group position={end}>
              <Scaler base={0.7}>
                <PopIn delay={0.05 * i}>
                  <mesh castShadow position={[0, 0.3, 0]} material={mat('#8a6a4a')}><cylinderGeometry args={[0.02, 0.02, 0.6, 4]} /></mesh>
                  <mesh castShadow position={[0.12, 0.52, 0]} material={mat(color)}><boxGeometry args={[0.22, 0.14, 0.01]} /></mesh>
                </PopIn>
              </Scaler>
            </group>
          </group>
        );
      })}
    </group>
  );
}

// ---------------- decor ----------------
function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 地標周圍不放房子和樹，避免擋住 */
const KEEP_OUT: [number, number][] = [
  ...SPOTS.map((s) => toWorld(s.lon, s.lat)),
  ...Object.values(MILESTONE_SITES).map((m) => toWorld(m.lon, m.lat)),
];
const clearOf = (x: number, z: number, r: number) => KEEP_OUT.every(([a, b]) => (x - a) ** 2 + (z - b) ** 2 > r * r);

/** 每個雙北行政區的候選網格點 */
const DISTRICT_VERTS: number[][] = (() => {
  const out: number[][] = DISTRICTS.map(() => []);
  for (let k = 0; k < DCODE.length; k++) if (DCODE[k] && HCODE[k]) out[DCODE[k] - 1].push(k);
  return out;
})();

const WALLS = ['#f3e6cf', '#fbf8f1', '#f1dcc5', '#e9e2d3'].map((c) => new THREE.Color(c));
const ROOFS = ['#d48a6b', '#5f9fb2', '#e4b04a', '#bf6e50', '#86ad66'].map((c) => new THREE.Color(c));

/** 騎過的行政區長出房子：騎越多次，房子越多 */
function Houses({ visited, quality }: { visited: Map<string, { count: number }>; quality: 'high' | 'low' }) {
  const items = useMemo(() => {
    const list: { x: number; y: number; z: number; r: number; s: number; w: THREE.Color; roof: THREE.Color }[] = [];
    DISTRICTS.forEach((d, di) => {
      const v = visited.get(d.name);
      if (!v) return;
      const urban = URBAN_DISTRICTS.has(d.name);
      const target = Math.min(urban ? 16 : 7, (urban ? 3 : 1) + v.count * (urban ? 3 : 2));
      const cand = DISTRICT_VERTS[di].filter((k) => meters(HCODE[k]) < (urban ? 150 : 400) && clearOf(XS[k % NX], ZS[Math.floor(k / NX)], 1.3));
      const rand = mulberry32(di * 101 + 7);
      for (let n = 0; n < target && cand.length; n++) {
        const k = cand.splice(Math.floor(rand() * cand.length), 1)[0];
        const i = k % NX, j = Math.floor(k / NX);
        const x = XS[i] + (rand() - 0.5) * 0.3, z = ZS[j] + (rand() - 0.5) * 0.3;
        list.push({ x, y: groundY(x, z), z, r: rand() * Math.PI, s: 0.6 + rand() * 0.35, w: WALLS[n % WALLS.length], roof: ROOFS[Math.floor(rand() * ROOFS.length)] });
      }
    });
    return quality === 'low' ? list.slice(0, 160) : list;
  }, [visited, quality]);
  return <Instanced items={items} kind="house" />;
}

/** 雙北山區的森林：解鎖「森林區」後，樹木數量跟著里程增加 */
function Forest({ forestOn, totalKm, quality }: { forestOn: boolean; totalKm: number; quality: 'high' | 'low' }) {
  const cand = useMemo(() => {
    const out: number[] = [];
    for (let k = 0; k < DCODE.length; k++) { if (!DCODE[k] || !HCODE[k]) continue; const h = meters(HCODE[k]); if (h > 180 && h < 1150 && clearOf(XS[k % NX], ZS[Math.floor(k / NX)], 1.0)) out.push(k); }
    const rand = mulberry32(42);
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }, []);
  const items = useMemo(() => {
    const max = quality === 'high' ? 700 : 260;
    const n = Math.min(max, cand.length, forestOn ? 140 + Math.floor(totalKm * 0.5) : 70);
    const rand = mulberry32(9);
    const greens = ['#5d8a4a', '#4f7a42', '#6c9150'].map((c) => new THREE.Color(c));
    return cand.slice(0, n).map((k, idx) => {
      const i = k % NX, j = Math.floor(k / NX);
      const x = XS[i] + (rand() - 0.5) * 0.4, z = ZS[j] + (rand() - 0.5) * 0.4;
      return { x, y: groundY(x, z), z, r: rand() * Math.PI, s: (forestOn ? 0.7 : 0.45) + rand() * 0.4, w: greens[idx % 3], roof: greens[idx % 3] };
    });
  }, [cand, forestOn, totalKm, quality]);
  return <Instanced items={items} kind="tree" />;
}

function Instanced({ items, kind }: { items: { x: number; y: number; z: number; r: number; s: number; w: THREE.Color; roof: THREE.Color }[]; kind: 'house' | 'tree' }) {
  const a = useRef<THREE.InstancedMesh>(null);
  const b = useRef<THREE.InstancedMesh>(null);
  const geos = useMemo(() => {
    if (kind === 'house') {
      const wall = new THREE.BoxGeometry(0.5, 0.36, 0.42); wall.translate(0, 0.18, 0);
      const roof = new THREE.ConeGeometry(0.42, 0.26, 4); roof.rotateY(Math.PI / 4); roof.translate(0, 0.49, 0);
      return [wall, roof];
    }
    const low = new THREE.ConeGeometry(0.34, 0.62, 6); low.translate(0, 0.42, 0);
    const top = new THREE.ConeGeometry(0.24, 0.46, 6); top.translate(0, 0.78, 0);
    return [low, top];
  }, [kind]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.9 }), []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    items.forEach((it, i) => {
      m.compose(p.set(it.x, it.y - 0.02, it.z), q.setFromEuler(e.set(0, it.r, 0)), s.setScalar(it.s));
      a.current?.setMatrixAt(i, m); b.current?.setMatrixAt(i, m);
      a.current?.setColorAt(i, it.w); b.current?.setColorAt(i, kind === 'tree' ? it.w.clone().offsetHSL(0, 0, 0.04) : it.roof);
    });
    for (const r of [a, b]) {
      if (!r.current) continue;
      r.current.count = items.length;
      r.current.instanceMatrix.needsUpdate = true;
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
      r.current.computeBoundingSphere();
    }
  }, [items, kind]);
  const cap = Math.max(1, items.length);
  return (
    <group>
      <instancedMesh key={`a${cap}`} ref={a} args={[geos[0], material, cap]} castShadow receiveShadow raycast={() => null} />
      <instancedMesh key={`b${cap}`} ref={b} args={[geos[1], material, cap]} castShadow raycast={() => null} />
    </group>
  );
}

function Clouds({ count }: { count: number }) {
  const ref = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    const rand = mulberry32(5);
    return Array.from({ length: count }, () => ({ a: rand() * Math.PI * 2, r: 18 + rand() * 30, y: 14 + rand() * 6, s: 2.5 + rand() * 2.5, sp: 0.01 + rand() * 0.015 }));
  }, [count]);
  useFrame(({ clock }) => {
    ref.current?.children.forEach((c, i) => {
      const d = clouds[i];
      const a = d.a + clock.elapsedTime * d.sp;
      c.position.set(TAIPEI_TARGET.x + Math.cos(a) * d.r, d.y, TAIPEI_TARGET.z + Math.sin(a) * d.r);
    });
  });
  return <group ref={ref}>{clouds.map((c, i) => <group key={i}><Cloud scale={c.s} /></group>)}</group>;
}
