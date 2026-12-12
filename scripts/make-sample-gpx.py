"""產生示範用 GPX（合成資料，僅供測試匯入流程；非真實騎乘紀錄）"""
import math, random, datetime, sys, os

def hav(a, b):
    R = 6371008.8
    la1, lo1, la2, lo2 = map(math.radians, (a[1], a[0], b[1], b[0]))
    d = math.sin((la2-la1)/2)**2 + math.cos(la1)*math.cos(la2)*math.sin((lo2-lo1)/2)**2
    return 2*R*math.asin(math.sqrt(d))

def make(name, waypoints, start, speed_kmh, ele_fn, seed, out, hr_base):
    random.seed(seed)
    pts = []
    total = sum(hav(waypoints[i], waypoints[i+1]) for i in range(len(waypoints)-1))
    t = start; dist = 0
    for i in range(len(waypoints)-1):
        a, b = waypoints[i], waypoints[i+1]
        seg = hav(a, b); n = max(1, int(seg / 12))
        for k in range(n):
            f = k / n
            lon = a[0] + (b[0]-a[0])*f + random.gauss(0, 0.000012)
            lat = a[1] + (b[1]-a[1])*f + random.gauss(0, 0.000012)
            frac = dist / total
            ele = ele_fn(frac) + random.gauss(0, 0.6)
            grade = (ele_fn(min(1, frac+0.002)) - ele_fn(frac)) / (total*0.002 + 1e-9)
            v = max(6, speed_kmh * (1 - grade*6) + random.gauss(0, 1.2))
            pts.append((lon, lat, ele, t, int(hr_base + grade*600 + random.gauss(0, 3))))
            step = seg / n; dist += step
            t += datetime.timedelta(seconds=step / (v/3.6))
            # 偶爾停下來休息
            if random.random() < 0.0015:
                t += datetime.timedelta(seconds=random.randint(90, 300))
    b = waypoints[-1]; pts.append((b[0], b[1], ele_fn(1), t, hr_base))
    with open(out, 'w', encoding='utf-8') as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="My Cycling Island sample generator" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">\n')
        f.write(f'  <metadata><name>{name}</name><desc>Synthetic sample track for testing imports.</desc></metadata>\n  <trk><name>{name}</name><trkseg>\n')
        for lon, lat, ele, tt, hr in pts:
            f.write(f'    <trkpt lat="{lat:.6f}" lon="{lon:.6f}"><ele>{ele:.1f}</ele><time>{tt.strftime("%Y-%m-%dT%H:%M:%SZ")}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>{hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>\n')
        f.write('  </trkseg></trk>\n</gpx>\n')
    print(out, len(pts), round(total/1000, 2), 'km')

out = sys.argv[1]
# 1. 大稻埕 → 社子島 → 關渡 河濱（示意路線）
river = [(121.5086,25.0567),(121.5078,25.0640),(121.5060,25.0720),(121.5035,25.0800),(121.4985,25.0860),(121.4925,25.0905),(121.4870,25.0960),(121.4820,25.1010),(121.4770,25.1065),(121.4720,25.1120),(121.4680,25.1170),(121.4655,25.1210),(121.4640,25.1250)]
make('大稻埕 → 關渡 河濱晨騎（示範）', river, datetime.datetime(2026,11,22,22,10,0), 22, lambda f: 6 + 4*math.sin(f*math.pi*3)**2, 1, os.path.join(out,'riverside-dadaocheng-guandu.gpx'), 128)
# 2. 至善路 → 風櫃嘴 爬坡（示意路線）
climb = [(121.5480,25.0990),(121.5560,25.1030),(121.5630,25.1080),(121.5680,25.1135),(121.5720,25.1180),(121.5765,25.1215),(121.5800,25.1260),(121.5830,25.1300),(121.5855,25.1340),(121.5876,25.1376)]
make('至善路 → 風櫃嘴 爬坡（示範）', climb, datetime.datetime(2026,12,6,0,30,0), 14, lambda f: 60 + 520*(f**1.15), 2, os.path.join(out,'climb-fengguizui.gpx'), 140)
