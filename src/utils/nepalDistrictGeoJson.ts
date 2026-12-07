export type GeoPosition = [number, number];
type GeoRing = GeoPosition[];

export interface DistrictGeoFeature {
  type: 'Feature';
  properties: {
    district: string;
    province: number;
  };
  geometry: {
    type: 'Polygon';
    coordinates: GeoRing[];
  };
}

export interface NepalGeoJsonCollection {
  type: 'FeatureCollection';
  features: DistrictGeoFeature[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePosition(value: unknown): GeoPosition | null {
  if (
    !Array.isArray(value) ||
    value.length < 2 ||
    typeof value[0] !== 'number' ||
    typeof value[1] !== 'number' ||
    !Number.isFinite(value[0]) ||
    !Number.isFinite(value[1])
  ) {
    return null;
  }
  return [value[0], value[1]];
}

function parseFeature(value: unknown, index: number): DistrictGeoFeature {
  if (!isRecord(value) || !isRecord(value.properties) || !isRecord(value.geometry)) {
    throw new Error(`Invalid Nepal district feature at index ${index}`);
  }

  const { district, province } = value.properties;
  const { type, coordinates } = value.geometry;
  if (
    value.type !== 'Feature' ||
    typeof district !== 'string' ||
    typeof province !== 'number' ||
    !Number.isInteger(province) ||
    province < 1 ||
    province > 7 ||
    type !== 'Polygon' ||
    !Array.isArray(coordinates) ||
    coordinates.length === 0
  ) {
    throw new Error(`Invalid Nepal district feature at index ${index}`);
  }

  const rings = coordinates.map((ring) => {
    if (!Array.isArray(ring) || ring.length < 4) {
      throw new Error(`Invalid boundary ring for ${district}`);
    }

    return ring.map((point) => {
      const position = parsePosition(point);
      if (!position) {
        throw new Error(`Invalid boundary coordinate for ${district}`);
      }
      return position;
    });
  });

  return {
    type: 'Feature',
    properties: { district, province },
    geometry: { type: 'Polygon', coordinates: rings },
  };
}

export async function loadNepalDistrictsGeoJson(
  signal: AbortSignal
): Promise<NepalGeoJsonCollection> {
  const response = await fetch('/assets/nepal-districts.geojson', { signal });
  if (!response.ok) {
    throw new Error(`Nepal district map request failed with HTTP ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!isRecord(data) || data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new Error('Nepal district map has an invalid GeoJSON collection');
  }

  const features = data.features.map(parseFeature);
  if (
    features.length !== 77 ||
    new Set(features.map((feature) => feature.properties.district)).size !== 77
  ) {
    throw new Error(`Expected 77 unique Nepal districts, found ${features.length}`);
  }

  return { type: 'FeatureCollection', features };
}
