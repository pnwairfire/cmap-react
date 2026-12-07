import {
  geojsonGeometryToEsriRings,
  splitSmokeCollectionByDensity,
  buildPlotlyMapboxOverlayLayers,
  resolveEffectiveOverlayBounds,
} from '../polygonOverlayHelpers';
import visualizationReducer from '../../../../Redux/Reducers/visualization';
import {
  setOverlayFirePerimetersVisible,
  setOverlayHmsSmokeVisible,
  setOverlaySmokeDensities,
  setOverlayPolygonBounds,
  setOverlayPolygonLayerState,
} from '../../../../Redux/actions/visualization';

describe('polygonOverlayHelpers', () => {
  test('geojsonGeometryToEsriRings handles Polygon and MultiPolygon', () => {
    const poly = {
      type: 'Polygon',
      coordinates: [
        [
          [-122, 45],
          [-121, 45],
          [-121, 46],
          [-122, 46],
          [-122, 45],
        ],
      ],
    };
    expect(geojsonGeometryToEsriRings(poly)).toHaveLength(1);

    const multi = {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [-122, 45],
            [-121, 45],
            [-121, 46],
            [-122, 46],
            [-122, 45],
          ],
        ],
        [
          [
            [-120, 43],
            [-119, 43],
            [-119, 44],
            [-120, 44],
            [-120, 43],
          ],
        ],
      ],
    };
    expect(geojsonGeometryToEsriRings(multi)).toHaveLength(2);
    expect(geojsonGeometryToEsriRings(null)).toEqual([]);
  });

  test('splitSmokeCollectionByDensity partitions Light, Medium, Heavy and filters disabled tiers', () => {
    const fc = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { density: 'Light' }, geometry: {} },
        { type: 'Feature', properties: { density: 'Heavy' }, geometry: {} },
        { type: 'Feature', properties: { density: 'Medium' }, geometry: {} },
      ],
    };

    const buckets = splitSmokeCollectionByDensity(fc, ['Light', 'Heavy']);
    expect(buckets.Light).toHaveLength(1);
    expect(buckets.Medium).toHaveLength(0);
    expect(buckets.Heavy).toHaveLength(1);
  });

  test('buildPlotlyMapboxOverlayLayers orders satellite base, smoke tiers, and fire fill/line below traces', () => {
    const smokeFc = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { density: 'Light' }, geometry: { type: 'Polygon', coordinates: [] } },
        { type: 'Feature', properties: { density: 'Heavy' }, geometry: { type: 'Polygon', coordinates: [] } },
      ],
    };
    const fireFc = {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { incident_name: 'Test Fire' }, geometry: { type: 'Polygon', coordinates: [] } },
      ],
    };

    const layers = buildPlotlyMapboxOverlayLayers({
      showHmsSmoke: true,
      smokeCollection: smokeFc,
      smokeDensities: ['Light', 'Heavy'],
      showFirePerimeters: true,
      fireCollection: fireFc,
    });

    // 1 raster base + 2 smoke tiers (Light, Heavy) + 2 fire layers (fill + line) = 5 layers
    expect(layers).toHaveLength(5);
    expect(layers[0].sourcetype).toBe('raster');
    expect(layers[1].type).toBe('fill');
    expect(layers[2].type).toBe('fill');
    expect(layers[3].type).toBe('fill');
    expect(layers[4].type).toBe('line');
    layers.forEach((layer) => {
      expect(layer.below).toBe('traces');
    });
  });

  test('resolveEffectiveOverlayBounds substitutes CONUS and recent 7-day defaults when unset', () => {
    const resolved = resolveEffectiveOverlayBounds({
      lat1: 0,
      lat2: 0,
      lon1: 0,
      lon2: 0,
      dt1: '1900-01-01T00:00:00.000Z',
      dt2: '2024-07-25T12:00:00.000Z',
    });

    expect(resolved.lat1).toBe(24);
    expect(resolved.lat2).toBe(50);
    expect(resolved.lon1).toBe(-126);
    expect(resolved.lon2).toBe(-66);
    expect(resolved.dt1).toBe('2024-07-18T12:00:00.000Z');
    expect(resolved.dt2).toBe('2024-07-25T12:00:00.000Z');
  });

  test('resolveEffectiveOverlayBounds returns stable UTC day-boundary defaults when dt1/dt2 are unset', () => {
    const first = resolveEffectiveOverlayBounds({
      dt1: '1900-01-01T00:00:00.000Z',
    });
    const second = resolveEffectiveOverlayBounds({});

    expect(first.dt1).toBe(second.dt1);
    expect(first.dt2).toBe(second.dt2);
    expect(first.dt2.endsWith('T23:59:59.000Z')).toBe(true);
    expect(first.dt1.endsWith('T23:59:59.000Z')).toBe(true);
  });

  test('visualizationReducer updates overlayPolygons slice cleanly', () => {
    const baseState = {
      overlayPolygons: {
        showFirePerimeters: false,
        showHmsSmoke: false,
        smokeDensities: ['Light', 'Medium', 'Heavy'],
        bounds: { lat1: 24, lat2: 50, lon1: -126, lon2: -66 },
        firePerimeters: { data: null, loading: false, error: null },
        hmsSmoke: { data: null, loading: false, error: null },
      },
    };

    let next = visualizationReducer(
      baseState,
      setOverlayFirePerimetersVisible(true),
    );
    expect(next.overlayPolygons.showFirePerimeters).toBe(true);

    next = visualizationReducer(next, setOverlayHmsSmokeVisible(true));
    expect(next.overlayPolygons.showHmsSmoke).toBe(true);

    next = visualizationReducer(next, setOverlaySmokeDensities(['Heavy']));
    expect(next.overlayPolygons.smokeDensities).toEqual(['Heavy']);

    next = visualizationReducer(
      next,
      setOverlayPolygonBounds({ lat1: 40, lat2: 49 }),
    );
    expect(next.overlayPolygons.bounds.lat1).toBe(40);
    expect(next.overlayPolygons.bounds.lat2).toBe(49);

    next = visualizationReducer(
      next,
      setOverlayPolygonLayerState('firePerimeters', { loading: true }),
    );
    expect(next.overlayPolygons.firePerimeters.loading).toBe(true);
  });
});
