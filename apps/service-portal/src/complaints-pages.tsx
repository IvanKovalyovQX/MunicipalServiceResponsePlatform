import { storeFile } from '@msrp/ui/complaints';
import { useParams } from 'react-router';
import { ComplaintCard } from './complaints/complaint-card.tsx';
import { ComplaintList } from './complaints/complaint-list.tsx';
import { LazyMap } from './complaints/complaint-map.tsx';
import type { ComplaintsPort } from './complaints/port.ts';
import { WaitingList } from './moderation/waiting-list.tsx';
import { api, saveLocale } from './session.ts';
import { Protected } from './staff-pages.tsx';

const server: ComplaintsPort = {
  listCities: (signal) => api.listCities(signal),
  listAllCities: (signal) => api.listAllCities(signal),
  listDistricts: (cityId, signal) => api.listDistricts(cityId, signal),
  listCategories: (cityId, signal) => api.listCategories(cityId, signal),
  listRejectionReasons: (cityId, signal) => api.listRejectionReasons(cityId, signal),
  getLimits: (cityId, signal) => api.getLimits(cityId, signal),
  getObject: (id, signal) => api.getObject(id, signal),
  listComplaints: (filters, cursor, signal) => api.listComplaints(filters, cursor, signal),
  listComplaintUnits: (cityId, signal) => api.listComplaintUnits(cityId, signal),
  getComplaint: (id, signal) => api.getComplaint(id, signal),
  act: (id, action, body) => api.act(id, action, body),
  listModeration: (cursor, signal) => api.listModeration(cursor, signal),
  moderate: (id, body) => api.moderate(id, body),
  listMedia: (signal) => api.listMedia(signal),
  createUpload: (request, signal) => api.createUpload(request, signal),
  store: storeFile,
  completeUpload: (id, signal) => api.completeUpload(id, signal),
  getMedia: (id, signal) => api.getMedia(id, signal),
  deleteMedia: (id) => api.deleteMedia(id),
};

export const ComplaintsPage = () => (
  <Protected key="/complaints" path="/complaints">
    {(me) => <ComplaintList me={me} port={server} onLanguage={saveLocale} />}
  </Protected>
);

export const UnroutedPage = () => (
  <Protected key="/complaints/unrouted" path="/complaints/unrouted">
    {(me) => <ComplaintList isUnrouted me={me} port={server} onLanguage={saveLocale} />}
  </Protected>
);

export const ModerationPage = () => (
  <Protected key="/moderation" path="/moderation">
    {(me) => <WaitingList me={me} port={server} onLanguage={saveLocale} />}
  </Protected>
);

export function ComplaintPage() {
  const { id = '' } = useParams();
  return (
    <Protected key={id} path="/complaints">
      {(me) => (
        <ComplaintCard me={me} id={id} port={server} map={LazyMap} onLanguage={saveLocale} />
      )}
    </Protected>
  );
}
