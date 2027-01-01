import type {
  AccessDecisionRequest,
  AccessRequest,
  AdminCity,
  AdminDepartment,
  AdminUnit,
  AnalyticsSummary,
  Category,
  City,
  CityLimits,
  CloseComplaint,
  CreateAccessRequest,
  CreateStaffUpload,
  District,
  GeoObject,
  Locale,
  MediaItem,
  ModerateComplaint,
  ModerationPage,
  ModerationResult,
  RecoveryCodes,
  RejectComplaint,
  RejectionReason,
  RejectionReasons,
  ReleaseComplaint,
  SecondFactorRequest,
  StaffAccount,
  StaffActionResult,
  StaffComplaint,
  StaffComplaintPage,
  StaffComplaintUnits,
  StaffLoginResult,
  StaffMe,
  StaffRoleRequest,
  TakeComplaint,
  TransferComplaint,
  TwoFactorSetup,
  UnattachedMedia,
  Unit,
  UploadTicket,
} from '@msrp/contracts';
import { HttpClient, type Method } from '@msrp/ui/http';
import { toQuery, type Choice } from './statistics/periods.ts';

export type AccountAction = 'block' | 'unblock' | '2fa-reset';

/** What each action on a complaint sends. */
export interface ActionBodies {
  take: TakeComplaint;
  release: ReleaseComplaint;
  transfer: TransferComplaint;
  reject: RejectComplaint;
  close: CloseComplaint;
}

const segment = encodeURIComponent;

/** Requests that need the session. The server measures the idle time from the last one. */
export const usesSession = (method: Method, path: string) =>
  path.startsWith('/admin/') ||
  (path.startsWith('/staff/') &&
    !path.startsWith('/staff/auth/') &&
    !(method === 'POST' && path === '/staff/access-requests'));

export class PortalApi extends HttpClient {
  listCities(signal?: AbortSignal): Promise<City[]> {
    return this.all('/cities', signal);
  }

  /** Every city, also a disabled one. Only a platform admin may ask. */
  listAllCities(signal?: AbortSignal): Promise<AdminCity[]> {
    return this.all('/admin/cities', signal);
  }

  listUnits(cityId: string, signal?: AbortSignal): Promise<Unit[]> {
    return this.all(`/cities/${segment(cityId)}/units`, signal);
  }

  /** Also of a city that is not open yet, hidden districts too. Only a platform admin may ask. */
  listAdminUnits(cityId: string, signal?: AbortSignal): Promise<AdminUnit[]> {
    return this.all(`/admin/cities/${segment(cityId)}/units`, signal);
  }

  listDepartments(cityId: string, signal?: AbortSignal): Promise<AdminDepartment[]> {
    return this.all(`/admin/cities/${segment(cityId)}/departments`, signal);
  }

  requestAccess(request: CreateAccessRequest): Promise<void> {
    return this.send('POST', '/staff/access-requests', request);
  }

  listPendingRequests(signal?: AbortSignal): Promise<AccessRequest[]> {
    return this.all('/staff/access-requests?status=PENDING', signal);
  }

  decide(id: string, decision: AccessDecisionRequest): Promise<AccessRequest> {
    return this.json('POST', `/staff/access-requests/${segment(id)}/decision`, { body: decision });
  }

  signIn(email: string, password: string): Promise<StaffLoginResult> {
    return this.json('POST', '/staff/auth/login', { body: { email, password } });
  }

  /** Every call replaces the key. */
  setUpTwoFactor(): Promise<TwoFactorSetup> {
    return this.json('POST', '/staff/auth/2fa/setup');
  }

  confirmTwoFactor(code: string): Promise<RecoveryCodes> {
    return this.json('POST', '/staff/auth/2fa/confirm', { body: { code } });
  }

  acknowledgeCodes(): Promise<StaffMe> {
    return this.json('POST', '/staff/auth/2fa/recovery-codes/acknowledge');
  }

  verifyTwoFactor(factor: SecondFactorRequest): Promise<StaffMe> {
    return this.json('POST', '/staff/auth/2fa', { body: factor });
  }

  signOut(): Promise<void> {
    return this.send('POST', '/staff/auth/logout');
  }

  forgotPassword(email: string): Promise<void> {
    return this.send('POST', '/staff/auth/password/forgot', { email });
  }

  setPassword(token: string, password: string): Promise<void> {
    return this.send('POST', '/staff/auth/password/reset', { token, password });
  }

  getMe(signal?: AbortSignal): Promise<StaffMe> {
    return this.json('GET', '/staff/me', { signal });
  }

  saveLocale(locale: Locale): Promise<StaffMe> {
    return this.json('PATCH', '/staff/me', { body: { locale } });
  }

  listStaff(signal?: AbortSignal): Promise<StaffAccount[]> {
    return this.all('/staff/accounts', signal);
  }

  changeAccount(id: string, action: AccountAction): Promise<StaffAccount> {
    return this.json('POST', `/staff/accounts/${segment(id)}/${action}`);
  }

  changeRole(id: string, role: StaffRoleRequest): Promise<StaffAccount> {
    return this.json('PUT', `/staff/accounts/${segment(id)}/role`, { body: role });
  }

  listDistricts(cityId: string, signal?: AbortSignal): Promise<District[]> {
    return this.all(`/cities/${segment(cityId)}/districts`, signal);
  }

  listCategories(cityId: string, signal?: AbortSignal): Promise<Category[]> {
    return this.all(`/cities/${segment(cityId)}/categories`, signal);
  }

  async listRejectionReasons(cityId: string, signal?: AbortSignal): Promise<RejectionReason[]> {
    const path = `/cities/${segment(cityId)}/rejection-reasons`;
    return (await this.json<RejectionReasons>('GET', path, { signal })).items;
  }

  getLimits(cityId: string, signal?: AbortSignal): Promise<CityLimits> {
    return this.json('GET', `/cities/${segment(cityId)}/limits`, { signal });
  }

  getObject(id: string, signal?: AbortSignal): Promise<GeoObject> {
    return this.json('GET', `/objects/${segment(id)}`, { signal });
  }

  /** `filters` is a query without the cursor. */
  listComplaints(
    filters: string,
    cursor: string | null,
    signal?: AbortSignal,
  ): Promise<StaffComplaintPage> {
    const query = new URLSearchParams(filters);
    if (cursor) query.set('cursor', cursor);
    const path = query.size > 0 ? `/staff/complaints?${query}` : '/staff/complaints';
    return this.json('GET', path, { signal });
  }

  /** What the list can be filtered by. The city is only for a platform admin, who has none. */
  listComplaintUnits(cityId: string | null, signal?: AbortSignal): Promise<StaffComplaintUnits> {
    const query = cityId ? `?cityId=${segment(cityId)}` : '';
    return this.json('GET', `/staff/complaints/units${query}`, { signal });
  }

  getComplaint(id: string, signal?: AbortSignal): Promise<StaffComplaint> {
    return this.json('GET', `/staff/complaints/${segment(id)}`, { signal });
  }

  /** Repeating a request that was saved is safe: it is answered as the first time. */
  act<A extends keyof ActionBodies>(
    id: string,
    action: A,
    body: ActionBodies[A],
  ): Promise<StaffActionResult> {
    return this.json('POST', `/staff/complaints/${segment(id)}/${action}`, { body });
  }

  /** Complaints that wait for a decision about what the public sees. */
  listModeration(cursor: string | null, signal?: AbortSignal): Promise<ModerationPage> {
    const query = cursor ? `?cursor=${segment(cursor)}` : '';
    return this.json('GET', `/staff/moderation${query}`, { signal });
  }

  /** Repeating a decision that was saved is safe: it is answered as the first time. */
  moderate(id: string, body: ModerateComplaint): Promise<ModerationResult> {
    return this.json('POST', `/staff/complaints/${segment(id)}/moderation`, { body });
  }

  /** Without a period: the present month. The city is only for a platform admin. */
  getStatistics(choice: Choice, signal?: AbortSignal): Promise<AnalyticsSummary> {
    const query = toQuery(choice);
    const path = '/staff/analytics/summary';
    return this.json('GET', query ? `${path}?${query}` : path, { signal });
  }

  listMedia(signal?: AbortSignal): Promise<UnattachedMedia[]> {
    return this.all('/staff/media', signal);
  }

  createUpload({ kind, size }: CreateStaffUpload, signal?: AbortSignal): Promise<UploadTicket> {
    // The city of staff is known, and the server accepts no other field.
    return this.json('POST', '/staff/media/uploads', { body: { kind, size }, signal });
  }

  completeUpload(id: string, signal?: AbortSignal): Promise<MediaItem> {
    return this.json('POST', `/staff/media/${segment(id)}/complete`, { signal });
  }

  getMedia(id: string, signal?: AbortSignal): Promise<MediaItem> {
    return this.json('GET', `/staff/media/${segment(id)}`, { signal });
  }

  deleteMedia(id: string): Promise<void> {
    return this.send('DELETE', `/staff/media/${segment(id)}`);
  }
}
