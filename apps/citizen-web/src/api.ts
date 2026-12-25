import type {
  AuthProviders,
  Category,
  City,
  CityLimits,
  ComplaintHistoryPage,
  ComplaintSubscription,
  CreateUpload,
  District,
  FollowedComplaint,
  GeoObject,
  Locale,
  Me,
  MediaItem,
  NearbyObjects,
  ObjectSearchPage,
  OwnComplaint,
  OwnComplaintPage,
  PublicComplaint,
  RegisterRequest,
  ReopenComplaint,
  ReopenedComplaint,
  SimilarComplaintPage,
  SubmitComplaint,
  SubmittedComplaint,
  UnattachedMedia,
  UploadTicket,
} from '@msrp/contracts';
import { ApiError, HttpClient } from '@msrp/ui/http';

export { ApiError };

/** A path with its query. What is missing is left out. */
const withQuery = (path: string, query: Record<string, string | null | undefined>): string => {
  const known = Object.entries(query).filter((entry): entry is [string, string] => !!entry[1]);
  return known.length > 0 ? `${path}?${new URLSearchParams(known)}` : path;
};
const at = (path: string, id: string, rest = '') => `${path}/${encodeURIComponent(id)}${rest}`;

export class ApiClient extends HttpClient {
  listCities(signal?: AbortSignal): Promise<City[]> {
    return this.all<City>('/cities', signal);
  }

  listDistricts(cityId: string, signal?: AbortSignal): Promise<District[]> {
    return this.all<District>(`/cities/${encodeURIComponent(cityId)}/districts`, signal);
  }

  searchObjects(
    cityId: string,
    q: string,
    { cursor, signal }: { cursor?: string | null; signal?: AbortSignal } = {},
  ): Promise<ObjectSearchPage> {
    const query = new URLSearchParams({ cityId, q, ...(cursor ? { cursor } : {}) });
    return this.json('GET', `/objects/search?${query}`, { signal });
  }

  getObject(id: string, signal?: AbortSignal): Promise<GeoObject> {
    return this.json('GET', `/objects/${encodeURIComponent(id)}`, { signal });
  }

  listStreetSegments(id: string, signal?: AbortSignal): Promise<GeoObject[]> {
    return this.all(`/objects/${encodeURIComponent(id)}/segments?limit=200`, signal);
  }

  async listNearby(id: string, signal?: AbortSignal): Promise<GeoObject[]> {
    const path = `/objects/${encodeURIComponent(id)}/nearby`;
    return (await this.json<NearbyObjects>('GET', path, { signal })).items;
  }

  listCategories(cityId: string, signal?: AbortSignal): Promise<Category[]> {
    return this.all(at('/cities', cityId, '/categories'), signal);
  }

  getLimits(cityId: string, signal?: AbortSignal): Promise<CityLimits> {
    return this.json('GET', at('/cities', cityId, '/limits'), { signal });
  }

  objectHistory(
    objectId: string,
    cursor: string | null,
    signal?: AbortSignal,
  ): Promise<ComplaintHistoryPage> {
    const path = withQuery(at('/objects', objectId, '/complaints'), { cursor });
    return this.json('GET', path, { signal });
  }

  /** The public view of a complaint. */
  getComplaint(id: string, signal?: AbortSignal): Promise<PublicComplaint> {
    return this.json('GET', at('/complaints', id), { signal });
  }

  ownComplaints(
    objectId: string | null,
    cursor: string | null,
    signal?: AbortSignal,
  ): Promise<OwnComplaintPage> {
    return this.json('GET', withQuery('/me/complaints', { objectId, cursor }), { signal });
  }

  getOwnComplaint(id: string, signal?: AbortSignal): Promise<OwnComplaint> {
    return this.json('GET', at('/me/complaints', id), { signal });
  }

  similarComplaints(
    objectId: string,
    categoryId: string,
    cursor: string | null,
    signal?: AbortSignal,
  ): Promise<SimilarComplaintPage> {
    const path = withQuery('/me/similar-complaints', { objectId, categoryId, cursor });
    return this.json('GET', path, { signal });
  }

  getSubscription(id: string, signal?: AbortSignal): Promise<ComplaintSubscription> {
    return this.json('GET', at('/complaints', id, '/subscription'), { signal });
  }

  setSubscribed(id: string, subscribed: boolean): Promise<void> {
    return this.send(subscribed ? 'PUT' : 'DELETE', at('/complaints', id, '/subscription'));
  }

  /** What a subscriber may see of a rejected complaint. */
  getFollowedComplaint(id: string, signal?: AbortSignal): Promise<FollowedComplaint> {
    return this.json('GET', at('/me/followed-complaints', id), { signal });
  }

  /** Repeating a request that was saved is safe: it is answered as the first time. */
  reopen(id: string, body: ReopenComplaint): Promise<ReopenedComplaint> {
    return this.json('POST', at('/complaints', id, '/reopen'), { body });
  }

  /** The same key with the same content never makes a second complaint (CMP-09). */
  submitComplaint(body: SubmitComplaint, key: string): Promise<SubmittedComplaint> {
    return this.json('POST', '/complaints', { body, headers: { 'idempotency-key': key } });
  }

  /** Own files that belong to no complaint. */
  listMedia(signal?: AbortSignal): Promise<UnattachedMedia[]> {
    return this.all('/media', signal);
  }

  createUpload(body: CreateUpload, signal?: AbortSignal): Promise<UploadTicket> {
    return this.json('POST', '/media/uploads', { body, signal });
  }

  completeUpload(id: string, signal?: AbortSignal): Promise<MediaItem> {
    return this.json('POST', at('/media', id, '/complete'), { signal });
  }

  getMedia(id: string, signal?: AbortSignal): Promise<MediaItem> {
    return this.json('GET', at('/media', id), { signal });
  }

  deleteMedia(id: string): Promise<void> {
    return this.send('DELETE', at('/media', id));
  }

  listProviders(signal?: AbortSignal): Promise<AuthProviders> {
    return this.json('GET', '/auth/providers', { signal });
  }

  /** The signed-in resident, or null for a guest. */
  async getMe(signal?: AbortSignal): Promise<Me | null> {
    try {
      return await this.json<Me>('GET', '/me', { signal });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  }

  saveLocale(locale: Locale): Promise<Me> {
    return this.json('PATCH', '/me', { body: { locale } });
  }

  deleteAccount(): Promise<void> {
    return this.send('DELETE', '/me');
  }

  register(request: RegisterRequest): Promise<void> {
    return this.send('POST', '/auth/register', request);
  }

  resendConfirmation(email: string): Promise<void> {
    return this.send('POST', '/auth/email/resend', { email });
  }

  confirmEmail(token: string, password: string): Promise<{ returnTo: string }> {
    return this.json('POST', '/auth/email/confirm', { body: { token, password } });
  }

  signIn(email: string, password: string): Promise<Me> {
    return this.json('POST', '/auth/login', { body: { email, password } });
  }

  signOut(): Promise<void> {
    return this.send('POST', '/auth/logout');
  }

  forgotPassword(email: string): Promise<void> {
    return this.send('POST', '/auth/password/forgot', { email });
  }

  resetPassword(token: string, password: string): Promise<void> {
    return this.send('POST', '/auth/password/reset', { token, password });
  }
}
