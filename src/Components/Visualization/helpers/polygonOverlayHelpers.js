// Pure geometry & layer helpers for ArcGIS 3D Globe and 2D Plotly SparseMap overlays

export const SMOKE_DENSITIES_ORDERED = ['Light', 'Medium', 'Heavy'];

export const SMOKE_DENSITY_STYLES = {
  Light: {
    fillRgba: [185, 185, 185, 0.24],
    outlineRgba: [150, 150, 150, 0.45],
    colorHex: '#b9b9b9',
    opacity: 0.24,
  },
  Medium: {
    fillRgba: [120, 120, 120, 0.36],
    outlineRgba: [90, 90, 90, 0.55],
    colorHex: '#787878',
    opacity: 0.36,
  },
  Heavy: {
    fillRgba: [65, 65, 65, 0.5],
    outlineRgba: [40, 40, 40, 0.7],
    colorHex: '#414141',
    opacity: 0.5,
  },
};

export const FIRE_PERIMETER_STYLE = {
  fillRgba: [255, 87, 34, 0.25],
  outlineRgba: [255, 61, 0, 0.95],
  fillHex: '#ff5722',
  fillOpacity: 0.22,
  lineHex: '#ff3d00',
  lineWidth: 2,
};

export const BASE_SATELLITE_LAYER = {
  sourcetype: 'raster',
  source: [
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  ],
  below: 'traces',
};

/**
 * Convert a GeoJSON Polygon or MultiPolygon geometry into flat rings for ArcGIS Polygon.
 */
export const geojsonGeometryToEsriRings = (geometry) => {
  if (!geometry || !geometry.type || !Array.isArray(geometry.coordinates)) {
    return [];
  }
  if (geometry.type === 'Polygon') {
    return geometry.coordinates.filter(
      (ring) => Array.isArray(ring) && ring.length >= 4,
    );
  }
  if (geometry.type === 'MultiPolygon') {
    const rings = [];
    geometry.coordinates.forEach((poly) => {
      if (Array.isArray(poly)) {
        poly.forEach((ring) => {
          if (Array.isArray(ring) && ring.length >= 4) {
            rings.push(ring);
          }
        });
      }
    });
    return rings;
  }
  return [];
};

/**
 * Partition an HMS Smoke FeatureCollection into per-density FeatureCollections.
 */
export const splitSmokeCollectionByDensity = (
  featureCollection,
  enabledDensities = SMOKE_DENSITIES_ORDERED,
) => {
  const buckets = {
    Light: [],
    Medium: [],
    Heavy: [],
  };
  if (
    !featureCollection ||
    !Array.isArray(featureCollection.features) ||
    !Array.isArray(enabledDensities)
  ) {
    return buckets;
  }

  const allowed = new Set(enabledDensities);
  featureCollection.features.forEach((feat) => {
    const density =
      (feat && feat.properties && feat.properties.density) || 'Light';
    if (allowed.has(density) && buckets[density]) {
      buckets[density].push(feat);
    }
  });

  return buckets;
};

/**
 * Build Plotly layout.mapbox.layers combining base satellite imagery with active GeoJSON overlays.
 */
export const buildPlotlyMapboxOverlayLayers = ({
  showHmsSmoke = false,
  smokeCollection = null,
  smokeDensities = SMOKE_DENSITIES_ORDERED,
  showFirePerimeters = false,
  fireCollection = null,
} = {}) => {
  const layers = [{ ...BASE_SATELLITE_LAYER }];

  if (
    showHmsSmoke &&
    smokeCollection &&
    Array.isArray(smokeCollection.features) &&
    smokeCollection.features.length > 0
  ) {
    const buckets = splitSmokeCollectionByDensity(
      smokeCollection,
      smokeDensities,
    );
    SMOKE_DENSITIES_ORDERED.forEach((tier) => {
      const tierFeatures = buckets[tier];
      if (tierFeatures && tierFeatures.length > 0) {
        const style = SMOKE_DENSITY_STYLES[tier];
        layers.push({
          sourcetype: 'geojson',
          source: {
            type: 'FeatureCollection',
            features: tierFeatures,
          },
          type: 'fill',
          color: style.colorHex,
          opacity: style.opacity,
          below: 'traces',
        });
      }
    });
  }

  if (
    showFirePerimeters &&
    fireCollection &&
    Array.isArray(fireCollection.features) &&
    fireCollection.features.length > 0
  ) {
    layers.push({
      sourcetype: 'geojson',
      source: fireCollection,
      type: 'fill',
      color: FIRE_PERIMETER_STYLE.fillHex,
      opacity: FIRE_PERIMETER_STYLE.fillOpacity,
      below: 'traces',
    });
    layers.push({
      sourcetype: 'geojson',
      source: fireCollection,
      type: 'line',
      color: FIRE_PERIMETER_STYLE.lineHex,
      opacity: 0.9,
      line: { width: FIRE_PERIMETER_STYLE.lineWidth },
      below: 'traces',
    });
  }

  return layers;
};

const getStableDefaultEndDate = () => {
  const now = new Date();
  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      23,
      59,
      59,
      0,
    ),
  );
};

/**
 * Normalize spatial/temporal bounds from VizControlPanel or chart parameters,
 * providing sensible CONUS/recent defaults when unset (0..0 or 1900-01-01).
 */
export const resolveEffectiveOverlayBounds = (raw = {}) => {
  const lat1Num = parseFloat(raw.lat1);
  const lat2Num = parseFloat(raw.lat2);
  const lon1Num = parseFloat(raw.lon1);
  const lon2Num = parseFloat(raw.lon2);

  const hasValidSpatial =
    Number.isFinite(lat1Num) &&
    Number.isFinite(lat2Num) &&
    Number.isFinite(lon1Num) &&
    Number.isFinite(lon2Num) &&
    !(lat1Num === 0 && lat2Num === 0 && lon1Num === 0 && lon2Num === 0);

  const lat1 = hasValidSpatial ? lat1Num : 24;
  const lat2 = hasValidSpatial ? lat2Num : 50;
  const lon1 = hasValidSpatial ? lon1Num : -126;
  const lon2 = hasValidSpatial ? lon2Num : -66;

  const isPlaceholderStart =
    !raw.dt1 || String(raw.dt1).startsWith('1900-01-01');
  const isPlaceholderEnd =
    !raw.dt2 || String(raw.dt2).startsWith('1900-01-01');
  const dt2Date = isPlaceholderEnd
    ? getStableDefaultEndDate()
    : new Date(raw.dt2);
  const validDt2 = Number.isNaN(dt2Date.getTime())
    ? getStableDefaultEndDate()
    : dt2Date;

  let validDt1;
  if (isPlaceholderStart) {
    validDt1 = new Date(validDt2.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else {
    const parsedDt1 = new Date(raw.dt1);
    validDt1 = Number.isNaN(parsedDt1.getTime())
      ? new Date(validDt2.getTime() - 7 * 24 * 60 * 60 * 1000)
      : parsedDt1;
  }

  return {
    lat1,
    lat2,
    lon1,
    lon2,
    dt1: validDt1.toISOString(),
    dt2: validDt2.toISOString(),
  };
};
