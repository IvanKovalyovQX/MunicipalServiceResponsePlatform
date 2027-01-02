import type {
  AddCategory,
  AddDepartment,
  AddRejectionReason,
  AdminCategory,
  AdminCategoryRouting,
  AdminCity,
  AdminDepartment,
  AdminRejectionReason,
  AdminRoutingRule,
  AdminUnit,
  ChangeCategory,
  ChangeCity,
  ChangeCitySettings,
  ChangeDepartment,
  ChangeOverdueThreshold,
  ChangeRejectionReason,
  ChangeRoutingRule,
  City,
  BoundaryChanges,
  BoundaryDraft,
  BoundaryDraftChange,
  CityBoundaryPublication,
  CityMapUpdate,
  ConfirmBoundaryDraft,
  FollowDistrict,
  CitySettings,
  CreateCity,
  Locale,
  MapEffects,
  MapPublication,
  SecondFactorRequest,
  StaffAccount,
  StaffLoginResult,
  StaffMe,
} from '@msrp/contracts';
import { HttpClient, type Method } from '@msrp/ui/http';

const segment = encodeURIComponent;

/** Requests that need the session. The server measures the idle time from the last one. */
export const usesSession = (_method: Method, path: string) =>
  path.startsWith('/admin/') || (path.startsWith('/staff/') && !path.startsWith('/staff/auth/'));

/** Setting up the second factor is not here: only the staff portal does that (D-06). */
export class AdminApi extends HttpClient {
  signIn(email: string, password: string): Promise<StaffLoginResult> {
    return this.json('POST', '/staff/auth/login', { body: { email, password } });
  }

  verifyTwoFactor(factor: SecondFactorRequest): Promise<StaffMe> {
    return this.json('POST', '/staff/auth/2fa', { body: factor });
  }

  signOut(): Promise<void> {
    return this.send('POST', '/staff/auth/logout');
  }

  getMe(signal?: AbortSignal): Promise<StaffMe> {
    return this.json('GET', '/staff/me', { signal });
  }

  saveLocale(locale: Locale): Promise<StaffMe> {
    return this.json('PATCH', '/staff/me', { body: { locale } });
  }

  /** Everybody, in every city. */
  listStaffAccounts(signal?: AbortSignal): Promise<StaffAccount[]> {
    return this.all('/staff/accounts', signal);
  }

  listCities(signal?: AbortSignal): Promise<City[]> {
    return this.all('/cities', signal);
  }

  /** Disabled ones too. */
  listAdminCities(signal?: AbortSignal): Promise<AdminCity[]> {
    return this.all('/admin/cities', signal);
  }

  createCity(city: CreateCity): Promise<AdminCity> {
    return this.json('POST', '/admin/cities', { body: city });
  }

  changeCity(id: string, change: ChangeCity): Promise<AdminCity> {
    return this.json('PUT', `/admin/cities/${segment(id)}`, { body: change });
  }

  getMapUpdate(cityId: string, signal?: AbortSignal): Promise<CityMapUpdate> {
    return this.json('GET', `/admin/cities/${segment(cityId)}/map-update`, { signal });
  }

  startMapUpdate(cityId: string): Promise<CityMapUpdate> {
    return this.json('POST', `/admin/cities/${segment(cityId)}/map-update`);
  }

  cancelMapUpdate(cityId: string, updateId: string): Promise<CityMapUpdate> {
    const path = `/admin/cities/${segment(cityId)}/map-update/${segment(updateId)}/cancel`;
    return this.json('POST', path);
  }

  /** Nobody can stop it afterwards. `reviewed` only when the report has warnings. */
  publishMapUpdate(
    cityId: string,
    updateId: string,
    confirmation: MapPublication,
  ): Promise<CityMapUpdate> {
    const path = `/admin/cities/${segment(cityId)}/map-update/${segment(updateId)}/publish`;
    return this.json('POST', path, { body: confirmation });
  }

  getMapEffects(cityId: string, updateId: string, signal?: AbortSignal): Promise<MapEffects> {
    const path = `/admin/cities/${segment(cityId)}/map-update/${segment(updateId)}/effects`;
    return this.json('GET', path, { signal });
  }

  getBoundaryDraft(cityId: string, signal?: AbortSignal): Promise<BoundaryDraft> {
    return this.json('GET', `/admin/cities/${segment(cityId)}/boundary-draft`, { signal });
  }

  /** Of exactly the draft that the admin sees: the server refuses any other one. */
  getBoundaryChanges(
    cityId: string,
    { version, base }: Pick<BoundaryDraft, 'version' | 'base'>,
    signal?: AbortSignal,
  ): Promise<BoundaryChanges> {
    const query = new URLSearchParams({ version: String(version), base });
    return this.json('GET', `/admin/cities/${segment(cityId)}/boundary-draft/changes?${query}`, {
      signal,
    });
  }

  getBoundaryPublication(cityId: string, signal?: AbortSignal): Promise<CityBoundaryPublication> {
    return this.json('GET', `/admin/cities/${segment(cityId)}/boundary-draft/publication`, {
      signal,
    });
  }

  /** Nothing else than what the admin saw is published. It cannot be stopped. */
  publishBoundaryDraft(
    cityId: string,
    seen: ConfirmBoundaryDraft,
    signal?: AbortSignal,
  ): Promise<CityBoundaryPublication> {
    return this.json('POST', `/admin/cities/${segment(cityId)}/boundary-draft/publication`, {
      ...{ body: seen, signal },
    });
  }

  /** Of the answer that the admin saw: the server refuses when the draft has changed since. */
  discardBoundaryDraft(
    cityId: string,
    { version, base }: Pick<BoundaryDraft, 'version' | 'base'>,
  ): Promise<BoundaryDraft> {
    return this.saveBoundaryDraft(cityId, { version, base, districts: [] });
  }

  /** The whole draft: a district that is not in it is as published again. Never sent twice. */
  saveBoundaryDraft(cityId: string, body: BoundaryDraftChange): Promise<BoundaryDraft> {
    return this.json('PUT', `/admin/cities/${segment(cityId)}/boundary-draft`, { body });
  }

  /** ADM-04. Nothing on the map changes before the next map update from the panel. */
  followOpenStreetMap(cityId: string, districtId: string, wanted: FollowDistrict): Promise<void> {
    const path = `/admin/cities/${segment(cityId)}/districts/${segment(districtId)}/follow-osm`;
    return this.send('PUT', path, wanted);
  }

  listCategories(cityId: string, signal?: AbortSignal): Promise<AdminCategory[]> {
    return this.all(`/admin/cities/${segment(cityId)}/categories`, signal);
  }

  listDepartments(cityId: string, signal?: AbortSignal): Promise<AdminDepartment[]> {
    return this.all(`/admin/cities/${segment(cityId)}/departments`, signal);
  }

  listRouting(cityId: string, signal?: AbortSignal): Promise<AdminCategoryRouting[]> {
    return this.all(`/admin/cities/${segment(cityId)}/routing-rules`, signal);
  }

  listUnits(cityId: string, signal?: AbortSignal): Promise<AdminUnit[]> {
    return this.all(`/admin/cities/${segment(cityId)}/units`, signal);
  }

  changeRoute(
    categoryId: string,
    districtId: string,
    change: ChangeRoutingRule,
  ): Promise<AdminRoutingRule> {
    const path = `/admin/categories/${segment(categoryId)}/routing-rules/${segment(districtId)}`;
    return this.json('PUT', path, { body: change });
  }

  changeThreshold(unitId: string, change: ChangeOverdueThreshold): Promise<AdminUnit> {
    return this.json('PUT', `/admin/units/${segment(unitId)}/overdue-threshold`, { body: change });
  }

  getSettings(cityId: string, signal?: AbortSignal): Promise<CitySettings> {
    return this.json('GET', `/admin/cities/${segment(cityId)}/settings`, { signal });
  }

  changeSettings(cityId: string, change: ChangeCitySettings): Promise<CitySettings> {
    return this.json('PUT', `/admin/cities/${segment(cityId)}/settings`, { body: change });
  }

  listReasons(cityId: string, signal?: AbortSignal): Promise<AdminRejectionReason[]> {
    return this.all(`/admin/cities/${segment(cityId)}/rejection-reasons`, signal);
  }

  addReason(cityId: string, reason: AddRejectionReason): Promise<AdminRejectionReason> {
    const path = `/admin/cities/${segment(cityId)}/rejection-reasons`;
    return this.json('POST', path, { body: reason });
  }

  changeReason(id: string, change: ChangeRejectionReason): Promise<AdminRejectionReason> {
    return this.json('PUT', `/admin/rejection-reasons/${segment(id)}`, { body: change });
  }

  addDepartment(cityId: string, department: AddDepartment): Promise<AdminDepartment> {
    return this.json('POST', `/admin/cities/${segment(cityId)}/departments`, { body: department });
  }

  changeDepartment(id: string, change: ChangeDepartment): Promise<AdminDepartment> {
    return this.json('PUT', `/admin/departments/${segment(id)}`, { body: change });
  }

  deleteDepartment(id: string, version: number): Promise<void> {
    return this.send('DELETE', `/admin/departments/${segment(id)}?version=${version}`);
  }

  addCategory(cityId: string, category: AddCategory): Promise<AdminCategory> {
    return this.json('POST', `/admin/cities/${segment(cityId)}/categories`, { body: category });
  }

  changeCategory(id: string, change: ChangeCategory): Promise<AdminCategory> {
    return this.json('PUT', `/admin/categories/${segment(id)}`, { body: change });
  }

  deleteCategory(id: string, version: number): Promise<void> {
    return this.send('DELETE', `/admin/categories/${segment(id)}?version=${version}`);
  }
}
