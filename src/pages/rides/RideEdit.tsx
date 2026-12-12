import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useApp } from '@/app/AppContext';
import { RideForm, rideToInput } from '@/components/RideForm';
import { Empty, PageHeader, Spinner, useToast } from '@/components/ui';
import type { PhotoItem } from '@/components/PhotoManager';
import type { Ride } from '@/lib/types';

export default function RideEdit() {
  const { id } = useParams();
  const { store, refresh } = useApp();
  const nav = useNavigate();
  const toast = useToast();
  const [ride, setRide] = useState<Ride | null | undefined>(undefined);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);

  useEffect(() => {
    if (!store || !id) return;
    (async () => {
      const r = await store.getRide(id);
      setRide(r);
      if (r) setPhotos((await store.listPhotos(r.id)).map((p) => ({ key: p.id, id: p.id, url: p.url, caption: p.caption, width: p.width, height: p.height })));
    })().catch(() => setRide(null));
  }, [store, id]);

  if (!store || ride === undefined) return <Spinner />;
  if (!ride) return <Empty icon="🔍" title="找不到這筆紀錄" />;
  return (
    <>
      <PageHeader eyebrow="Edit Ride" title={`編輯：${ride.title}`} subtitle={ride.has_route ? (ride.source === 'manual' ? '此紀錄的路線是自動規劃的；可以重新選起訖點、途經點再算一次，新路線會取代舊的。' : '此紀錄包含 GPS 路線；數據可自由調整，原始軌跡不會被改動。') : undefined} />
      <RideForm
        initial={rideToInput(ride)}
        existingPhotos={photos}
        initialCoverKey={ride.cover_photo_id}
        store={store}
        submitLabel="儲存變更"
        allowPlanner={!ride.has_route || ride.source === 'manual'}
        onCancel={() => nav(-1)}
        onSaved={async (r) => { await refresh(); toast('已儲存變更'); nav(`/rides/${r.id}`, { replace: true }); }}
      />
    </>
  );
}
