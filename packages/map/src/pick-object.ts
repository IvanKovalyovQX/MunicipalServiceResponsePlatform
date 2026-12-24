/** From this zoom the objects are large enough to be told apart. */
export const SELECT_ZOOM = 15;

/** Layers of a district map from bottom to top. The topmost object is the one a click selects. */
export const OBJECT_LAYERS = ['streets', 'areas', 'buildings'] as const;

export interface MapFeature {
  readonly layer: string;
  readonly id: string;
  /** Square metres. */
  readonly area: number;
}

export type ClickAction =
  | { readonly kind: 'zoom' }
  | { readonly kind: 'select'; readonly id: string }
  | { readonly kind: 'none' };

const rank = ({ layer }: MapFeature) => (OBJECT_LAYERS as readonly string[]).indexOf(layer);

/** MAP-05: building, then area, then street section. Of one type, the smaller object wins. */
export const pickObject = (features: readonly MapFeature[]): string | null =>
  features.toSorted((a, b) => rank(b) - rank(a) || a.area - b.area)[0]?.id ?? null;

/** What a click does. A closer look comes first where a finger covers several objects. */
export function clickAction(zoom: number, features: readonly MapFeature[]): ClickAction {
  if (zoom < SELECT_ZOOM) return { kind: 'zoom' };
  const id = pickObject(features);
  return id ? { kind: 'select', id } : { kind: 'none' };
}
