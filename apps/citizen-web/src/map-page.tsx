import type { BoundingBox, City, District, GeoObject } from '@msrp/contracts';
import { toLocale, useTranslation, type TFunction } from '@msrp/i18n';
import type { MapLabels } from '@msrp/map';
import { StateMessage } from '@msrp/ui';
import type { Loadable } from '@msrp/ui/app';
import { ObjectSearch, StreetSections, type SearchObjects } from '@msrp/ui/objects';
import { parseQuery } from 'geo-service/search-text';
import { useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useMatch, useNavigate, useParams, useSearchParams } from 'react-router';
import { useCityLanguage } from './city-language.ts';
import {
  DataState,
  NoCityState,
  NotFound,
  useCities,
  useDistricts,
  useObject,
  useSections,
} from './map-data.tsx';
import {
  idFrom,
  isObjectId,
  mapPath,
  objectPath,
  resultPath,
  unionBox,
  windowOrigin,
  type WindowOrigin,
} from './map-location.ts';
import { MapPanel } from './map-panel.tsx';
import { MapParts } from './map-parts.ts';
import { coveredLeft, MapScreen, uncoveredHeight } from './map-screen.tsx';
import { ObjectDialog } from './object-dialog.tsx';
import { canReport, ReportDialog } from './report-dialog.tsx';
import { api } from './session.tsx';

const isTooShort = (query: string) => parseQuery(query).problem === 'TOO_SHORT';

const mapLabels = (t: TFunction, title: 'city.map' | 'district.map'): MapLabels => ({
  map: t(title),
  zoomIn: t('map.zoomIn'),
  zoomOut: t('map.zoomOut'),
});

/** Replaces the map with a message if it cannot be opened. The panel keeps working. */
function MapOrError({ children }: { children: (onError: () => void) => ReactNode }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  if (failed) return <StateMessage kind="error" text={t('state.mapError')} />;
  return children(() => setFailed(true));
}

/** The map of a city or of one of its districts, the search, and the window of an object. */
export function MapPage() {
  const { i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const { cityId = '' } = useParams();
  const districtId = useMatch('/cities/:cityId/districts/:districtId')?.params.districtId;
  const location = useLocation();
  const [query] = useSearchParams();
  const objectId = districtId ? idFrom(query, 'object') : null;
  const streetId = districtId ? idFrom(query, 'street') : null;
  const isReport = query.get('view') === 'report';

  const cities = useCities();
  const districts = useDistricts(cityId);
  const object = useObject(objectId);
  const sections = useSections(streetId);
  const searchField = useRef<HTMLInputElement>(null);

  const search = useCallback<SearchObjects>(
    (text, options) => api.searchObjects(cityId, text, options),
    [cityId],
  );
  const city = cities.status === 'ready' && cities.data.find(({ id }) => id === cityId);
  const district =
    districts.status === 'ready' && districts.data.find(({ id }) => id === districtId);
  useCityLanguage(city || undefined);
  /** Nothing else of an old address is shown then: no object, no search. */
  const isNoCityOpen = cities.status === 'ready' && cities.data.length === 0 && !district;
  const hasObject = objectId !== null && !isNoCityOpen;

  const street = sections.status === 'ready' ? sections.data[0] : undefined;
  const shown = object.status === 'ready' ? object.data : street;
  const title = isNoCityOpen
    ? undefined
    : (shown?.title[locale] ?? (district || city || undefined)?.name[locale]);

  let map: ReactNode;
  if (isNoCityOpen || (!city && !(districtId && districts.status === 'ready'))) {
    // The list of cities says why, also when the districts answer first.
    map = <NoCityState cities={cities} />;
  } else if (districts.status !== 'ready') map = <DataState value={districts} />;
  else if (districtId) {
    map = district ? (
      <DistrictView
        key={district.id}
        district={district}
        object={object}
        objectId={objectId}
        streetId={streetId}
        sections={sections}
      />
    ) : (
      <NotFound />
    );
  } else if (city) map = <CityView key={city.id} city={city} />;

  return (
    <>
      <MapScreen
        map={map}
        title={title}
        choice={(objectId ?? streetId) && !isNoCityOpen ? location.key : null}
        hasWindow={hasObject}
      >
        <MapPanel
          cities={cities.status === 'ready' ? cities.data : undefined}
          cityId={cityId}
          district={district || undefined}
          city={(!districtId && city) || undefined}
          districts={districts.status === 'ready' ? districts.data : undefined}
          sections={
            district &&
            streetId !== null && (
              <StreetSections
                sections={sections}
                link={(section, content) => (
                  <Link
                    to={objectPath({ cityId, districtId: district.id, streetId }, section)}
                    state={{ closesWithBack: true } satisfies WindowOrigin}
                  >
                    {content}
                  </Link>
                )}
              />
            )
          }
          search={
            districts.status === 'ready' &&
            !isNoCityOpen && (
              <ObjectSearch
                key={cityId}
                search={search}
                isTooShort={isTooShort}
                link={(item, content) => <Link to={resultPath(cityId, item)}>{content}</Link>}
                inputRef={searchField}
              />
            )
          }
        />
      </MapScreen>
      {districtId &&
        hasObject &&
        (isReport && city && object.status === 'ready' && canReport(object.data) ? (
          <ReportDialog
            place={{ cityId, districtId, streetId, isReport }}
            object={object.data}
            city={city}
            searchField={searchField}
          />
        ) : (
          <ObjectDialog
            place={{ cityId, districtId, streetId }}
            object={object}
            searchField={searchField}
          />
        ))}
    </>
  );
}

function CityView({ city }: { city: City }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { CityMap } = useContext(MapParts);
  return (
    <MapOrError>
      {(onError) => (
        <CityMap
          tilesUrl={city.tilesUrl}
          bbox={city.bbox}
          locale={toLocale(i18n.language)}
          coveredLeft={coveredLeft}
          labels={mapLabels(t, 'city.map')}
          onDistrictSelect={(id) => void navigate(`/cities/${city.id}/districts/${id}`)}
          onError={onError}
        />
      )}
    </MapOrError>
  );
}

interface DistrictViewProps {
  readonly district: District;
  readonly object: Loadable<GeoObject>;
  readonly objectId: string | null;
  readonly streetId: string | null;
  readonly sections: Loadable<readonly GeoObject[]>;
}

function DistrictView({ district, object, objectId, streetId, sections }: DistrictViewProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { DistrictMap } = useContext(MapParts);
  const { clickedIn } = windowOrigin(useLocation().state);
  // The browser history also remembers clicks in maps that are gone, for example before a reload.
  const [thisMap] = useState(() => performance.timeOrigin + performance.now());

  const street = streetId !== null && sections.status === 'ready' ? sections.data : null;
  const sectionIds = useMemo(() => street?.map(({ id }) => id) ?? null, [street]);
  const streetBox = useMemo(() => unionBox(street?.map(({ bbox }) => bbox) ?? []), [street]);

  const shown = objectId && object.status === 'ready' ? object.data : null;
  const objectBox = shown?.status === 'ACTIVE' ? shown.bbox : null;
  // A clicked object is in sight already, and moving the map more than needed would be confusing.
  const isClicked = clickedIn === thisMap;
  let view: BoundingBox | null = streetBox;
  if (objectId) view = isClicked ? null : objectBox;
  const place = { cityId: district.cityId, districtId: district.id, streetId };
  return (
    <MapOrError>
      {(onError) => (
        <DistrictMap
          tilesUrl={district.tilesUrl}
          bbox={district.bbox}
          coveredLeft={coveredLeft}
          uncoveredHeight={uncoveredHeight}
          labels={mapLabels(t, 'district.map')}
          objectId={isObjectId(objectId) ? objectId : null}
          sectionIds={sectionIds}
          view={view}
          keepClear={objectBox}
          onObjectSelect={(id) => {
            const state: WindowOrigin = { closesWithBack: true, clickedIn: thisMap };
            void navigate(mapPath({ ...place, objectId: id }), { state });
          }}
          onError={onError}
        />
      )}
    </MapOrError>
  );
}
