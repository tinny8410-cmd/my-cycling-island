import type { LandmarkId } from '@/lib/types';

export type Selection =
  | { kind: 'district'; name: string }
  | { kind: 'spot'; id: string }
  | { kind: 'landmark'; id: LandmarkId }
  | { kind: 'route'; rideId: string }
  | null;

/** 鏡頭目標：看某個選取物、雙北全景或全台灣 */
export interface Focus { view: 'taipei' | 'taiwan' | 'selection'; selection?: Selection; key: number }

export interface RoutePreview { ride_id: string; preview: [number, number][] }
