import type {
  AccessDecisionRequest,
  AccessRequest,
  City,
  CreateAccessRequest,
  Locale,
  RecoveryCodes,
  SecondFactorRequest,
  StaffAccount,
  StaffLoginResult,
  StaffMe,
  StaffRoleRequest,
  TwoFactorSetup,
  Unit,
} from '@msrp/contracts';
import { HttpClient, type Method } from '@msrp/ui/http';

export type AccountAction = 'block' | 'unblock' | '2fa-reset';

const segment = encodeURIComponent;

/** Requests that need the session. The server measures the idle time from the last one. */
export const usesSession = (method: Method, path: string) =>
  path.startsWith('/staff/') &&
  !path.startsWith('/staff/auth/') &&
  !(method === 'POST' && path === '/staff/access-requests');

export class PortalApi extends HttpClient {
  listCities(signal?: AbortSignal): Promise<City[]> {
    return this.all('/cities', signal);
  }

  listUnits(cityId: string, signal?: AbortSignal): Promise<Unit[]> {
    return this.all(`/cities/${segment(cityId)}/units`, signal);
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
}
