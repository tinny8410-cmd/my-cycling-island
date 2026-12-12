import type { Milestone, Mood, Profile, RideType, Weather } from './types';

// 類別色已以 dataviz validator 驗證（色盲可辨、依固定順序配色，請勿任意調換順序）
export const RIDE_TYPES: { value: RideType; label: string; emoji: string; color: string }[] = [
  { value: 'leisure', label: '休閒散步', emoji: '🌿', color: '#3f8f4f' },
  { value: 'riverside', label: '河濱海岸', emoji: '🌊', color: '#2f7fc4' },
  { value: 'commute', label: '通勤日常', emoji: '🏙️', color: '#e0712f' },
  { value: 'gravel', label: '林道碎石', emoji: '🪨', color: '#1f9f8a' },
  { value: 'long', label: '長途旅行', emoji: '🧭', color: '#d9a300' },
  { value: 'training', label: '訓練', emoji: '⏱️', color: '#d9679b' },
  { value: 'climb', label: '爬坡登山', emoji: '⛰️', color: '#7a5bc9' },
  { value: 'other', label: '其他', emoji: '🚲', color: '#d84a4a' },
];

export const rideTypeMeta = (t: RideType) => RIDE_TYPES.find((r) => r.value === t) ?? RIDE_TYPES[RIDE_TYPES.length - 1];

export const MOODS: { value: Mood; label: string; emoji: string }[] = [
  { value: 'great', label: '超開心', emoji: '😆' },
  { value: 'good', label: '愉快', emoji: '😊' },
  { value: 'okay', label: '普通', emoji: '🙂' },
  { value: 'tired', label: '有點累', emoji: '😮‍💨' },
  { value: 'tough', label: '好硬', emoji: '🥵' },
];

export const WEATHERS: { value: Weather; label: string; emoji: string }[] = [
  { value: 'sunny', label: '晴天', emoji: '☀️' },
  { value: 'cloudy', label: '多雲', emoji: '⛅' },
  { value: 'overcast', label: '陰天', emoji: '☁️' },
  { value: 'rain', label: '下雨', emoji: '🌧️' },
  { value: 'windy', label: '大風', emoji: '🍃' },
  { value: 'hot', label: '炎熱', emoji: '🥵' },
  { value: 'cold', label: '寒冷', emoji: '🧣' },
];

/** 雙北行政區（可自由新增其他地區） */
export const AREA_PRESETS = {
  臺北市: ['中正區', '大同區', '中山區', '松山區', '大安區', '萬華區', '信義區', '士林區', '北投區', '內湖區', '南港區', '文山區'],
  新北市: [
    '板橋區', '三重區', '中和區', '永和區', '新莊區', '新店區', '樹林區', '鶯歌區', '三峽區', '淡水區', '汐止區', '瑞芳區',
    '土城區', '蘆洲區', '五股區', '泰山區', '林口區', '深坑區', '石碇區', '坪林區', '三芝區', '石門區', '八里區', '平溪區',
    '雙溪區', '貢寮區', '金山區', '萬里區', '烏來區',
  ],
};

export const DEFAULT_MILESTONES: Milestone[] = [
  { id: 'first_road', label: '第一條道路', km: 0 },
  { id: 'bike_station', label: '自行車站', km: 50 },
  { id: 'monument', label: '紀念碑', km: 100 },
  { id: 'mountain_hut', label: '登山小屋', km: 200 },
  { id: 'forest', label: '森林區', km: 300 },
  { id: 'campsite', label: '湖畔露營地', km: 400 },
  { id: 'lighthouse', label: '燈塔', km: 500 },
  { id: 'memorial_plaza', label: '紀念廣場', km: 1000 },
];

export const DEFAULT_PROFILE: Profile = {
  display_name: '騎士',
  milestones: DEFAULT_MILESTONES,
  render_mode: 'auto',
  default_hide_radius_m: 300,
  keep_gpx_raw: true,
  climb_goal_m: 1000,
};
