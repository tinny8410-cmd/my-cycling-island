import { useNavigate } from 'react-router-dom';
import { useApp } from '@/app/AppContext';
import { RideForm, emptyRide } from '@/components/RideForm';
import { PageHeader, Spinner, useToast } from '@/components/ui';
import { useMemo } from 'react';

export default function RideNew() {
  const { store, refresh } = useApp();
  const nav = useNavigate();
  const toast = useToast();
  const initial = useMemo(emptyRide, []);
  if (!store) return <Spinner />;
  return (
    <>
      <PageHeader eyebrow="New Ride" title="新增騎乘紀錄" subtitle={<>手動輸入數據，或改用 <a className="font-semibold text-sea-600 underline" href="#" onClick={(e) => { e.preventDefault(); nav('/rides/import'); }}>GPX 匯入</a> 自動解析。</>} />
      <RideForm
        initial={initial}
        store={store}
        onCancel={() => nav(-1)}
        onSaved={async (r) => { await refresh(); toast('已新增騎乘紀錄 🎉'); nav(`/rides/${r.id}`, { replace: true }); }}
      />
    </>
  );
}
