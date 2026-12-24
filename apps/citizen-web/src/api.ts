import type {
  AuthProviders,
  City,
  District,
  GeoObject,
  Locale,
  Me,
  NearbyObjects,
  ObjectSearchPage,
  RegisterRequest,
} from '@msrp/contracts';
import { ApiError, HttpClient } from '@msrp/ui/http';

export { ApiError };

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
