import {
  EPA_PM25_AQI_CATEGORIES,
  EPA_PM25_AQI_PALETTE_NAME,
  aggregateSparseMapPoints,
  buildPm25AqiColorbar,
  buildPm25AqiColorscale,
  calculatePm25Aqi,
  computeMapFitZoom,
  getDefaultPm25ContinuousRange,
  getPm25AqiCategory,
  isPm25Variable,
  pm25ToAqiBandValue,
  pm25ToAqiColor,
  truncatePm25,
} from '../pm25AqiHelpers';
import { getSparseMapPlotConfig } from '../../Charts/SparseMap';
import getSparseScatterConfig from '../../Charts/SparseScatter';
import { DEFAULT_MARKER_COLOR } from '../../Charts/ChartControls/MarkerControl';

describe('pm25AqiHelpers', () => {
  test('isPm25Variable detects PM2.5 variables and ignores unrelated variables', () => {
    expect(isPm25Variable({ Variable: 'pm25' }, {})).toBe(true);
    expect(isPm25Variable({ Short_Name: 'pm25' }, {})).toBe(true);
    expect(
      isPm25Variable({ Long_Name: 'Ambient PM2.5 Concentration' }, {}),
    ).toBe(true);
    expect(isPm25Variable({}, { fields: 'pm25' })).toBe(true);
    expect(isPm25Variable({ Variable: 'pm2_5' }, {})).toBe(true);

    expect(
      isPm25Variable(
        { Variable: 'pm10', Long_Name: 'Particulate Matter 10' },
        { fields: 'pm10' },
      ),
    ).toBe(false);
    expect(
      isPm25Variable(
        { Variable: 'temp', Long_Name: 'Sea Surface Temperature' },
        { fields: 'temp' },
      ),
    ).toBe(false);
    expect(isPm25Variable({}, {})).toBe(false);
  });

  test('truncatePm25 clamps negatives and truncates to 1 decimal place', () => {
    expect(truncatePm25(-3.4)).toBe(0);
    expect(truncatePm25(0)).toBe(0);
    expect(truncatePm25(9.09)).toBe(9.0);
    expect(truncatePm25(9.1)).toBe(9.1);
    expect(truncatePm25(35.49)).toBe(35.4);
    expect(truncatePm25(35.5)).toBe(35.5);
    expect(truncatePm25(NaN)).toBe(0);
  });

  test('EPA May 2024 PM2.5 AQI categories, colors, and AQI values match official breakpoints', () => {
    const cases = [
      [-1.0, 'Good', '#00e400', 0, 0.5],
      [0.0, 'Good', '#00e400', 0, 0.5],
      [9.0, 'Good', '#00e400', 50, 0.5],
      [9.09, 'Good', '#00e400', 50, 0.5],
      [9.1, 'Moderate', '#ffff00', 51, 1.5],
      [35.4, 'Moderate', '#ffff00', 100, 1.5],
      [35.5, 'Unhealthy for Sensitive Groups', '#ff7e00', 101, 2.5],
      [55.4, 'Unhealthy for Sensitive Groups', '#ff7e00', 150, 2.5],
      [55.5, 'Unhealthy', '#ff0000', 151, 3.5],
      [125.4, 'Unhealthy', '#ff0000', 200, 3.5],
      [125.5, 'Very Unhealthy', '#8f3f97', 201, 4.5],
      [225.4, 'Very Unhealthy', '#8f3f97', 300, 4.5],
      [225.5, 'Hazardous', '#7e0023', 301, 5.5],
      [325.4, 'Hazardous', '#7e0023', 500, 5.5],
      [425.3, 'Hazardous', '#7e0023', 699, 5.5],
    ];

    cases.forEach(([conc, expectedLabel, expectedColor, expectedAqi, expectedBand]) => {
      const cat = getPm25AqiCategory(conc);
      expect(cat.label).toBe(expectedLabel);
      expect(pm25ToAqiColor(conc)).toBe(expectedColor);
      expect(calculatePm25Aqi(conc)).toBe(expectedAqi);
      expect(pm25ToAqiBandValue(conc)).toBe(expectedBand);
    });
  });

  test('buildPm25AqiColorscale and buildPm25AqiColorbar construct 6 discrete EPA bands', () => {
    const scale = buildPm25AqiColorscale();
    expect(scale).toHaveLength(EPA_PM25_AQI_CATEGORIES.length * 2);
    expect(scale[0]).toEqual([0, '#00e400']);
    expect(scale[scale.length - 1]).toEqual([1, '#7e0023']);

    const colorbar = buildPm25AqiColorbar();
    expect(colorbar.tickvals).toEqual([0.5, 1.5, 2.5, 3.5, 4.5, 5.5]);
    expect(colorbar.ticktext).toHaveLength(6);
    expect(colorbar.ticktext[0]).toContain('Good');
    expect(colorbar.ticktext[0]).toContain('0–9.0');
    expect(colorbar.ticktext[5]).toContain('Hazardous');
    expect(colorbar.ticktext[5]).toContain('≥225.5');
  });

  test('aggregateSparseMapPoints merges multi-hour station observations and sorts ascending by mean', () => {
    const aggregated = aggregateSparseMapPoints({
      lats: [43.6, 43.6, 45.5, 47.6],
      lons: [-116.2, -116.2, -122.6, -122.3],
      variableValues: [40.0, 80.0, 5.0, 20.0],
      times: [
        '2025-08-09T00:00:00Z',
        '2025-08-09T01:00:00Z',
        '2025-08-09T00:00:00Z',
        '2025-08-09T00:00:00Z',
      ],
    });

    expect(aggregated.stationCount).toBe(3);
    // Sorted ascending: 5.0 (Good) -> 20.0 (Moderate) -> 60.0 (Unhealthy)
    expect(aggregated.values).toEqual([5.0, 20.0, 60.0]);
    expect(aggregated.colors).toEqual(['#00e400', '#ffff00', '#ff0000']);
    expect(aggregated.bandValues).toEqual([0.5, 1.5, 3.5]);

    // Single-observation station hover includes timestamp
    expect(aggregated.hovertext[0]).toContain('PM2.5: 5.0 µg/m³');
    expect(aggregated.hovertext[0]).toContain('Good');
    expect(aggregated.hovertext[0]).toContain('2025-08-09 00:00:00');

    // Multi-observation station hover includes mean, sample count, and range
    expect(aggregated.hovertext[2]).toContain('Mean PM2.5: 60.0 µg/m³ (n=2)');
    expect(aggregated.hovertext[2]).toContain('Unhealthy');
    expect(aggregated.hovertext[2]).toContain('Range: 40.0 – 80.0 µg/m³');
  });

  test('computeMapFitZoom returns sensible Web Mercator zoom across spatial scales', () => {
    const westernUs = computeMapFitZoom({
      latMin: 32,
      latMax: 49,
      lonMin: -125,
      lonMax: -104,
    });
    expect(westernUs).toBeGreaterThan(3.0);
    expect(westernUs).toBeLessThan(4.5);

    const metro = computeMapFitZoom({
      latMin: 43.3,
      latMax: 43.9,
      lonMin: -116.6,
      lonMax: -115.8,
    });
    expect(metro).toBeGreaterThan(7.0);

    const singleStation = computeMapFitZoom({
      latMin: 43.6,
      latMax: 43.6,
      lonMin: -116.2,
      lonMax: -116.2,
    });
    expect(singleStation).toBe(7);

    expect(computeMapFitZoom({ fallbackZoom: 2 })).toBe(2);
  });

  test('getDefaultPm25ContinuousRange anchors at 0 and covers at least USG (55.4)', () => {
    expect(getDefaultPm25ContinuousRange([3, 12, 16])).toEqual([0, 55.4]);
    expect(getDefaultPm25ContinuousRange([10, 142.3])).toEqual([0, 143]);
  });
});

describe('SparseMap & SparseScatter PM2.5 plot configs', () => {
  const samplePm25Data = {
    parameters: {
      dt1: '2025-08-09T00:00:00.000Z',
      dt2: '2025-08-10T00:00:00.000Z',
      lat1: 32,
      lat2: 49,
      lon1: -125,
      lon2: -104,
      fields: 'pm25',
      tableName: 'tblAirNow',
    },
    metadata: {
      Dataset_Name: 'AirNow Hourly Ambient PM2.5 Concentration (2020-2025)',
      Short_Name: 'pm25',
      Variable: 'pm25',
      Long_Name: 'Ambient PM2.5 Concentration',
      Unit: 'UG/M3',
      Data_Source: 'US EPA AirNow',
      Distributor: 'USFS AirFire / US EPA',
    },
    hasDepth: false,
    lats: [43.6, 43.6, 45.5],
    lons: [-116.2, -116.2, -122.6],
    times: [
      '2025-08-09T00:00:00Z',
      '2025-08-09T01:00:00Z',
      '2025-08-09T00:00:00Z',
    ],
    variableValues: [15.0, 25.0, 5.0],
    zMin: '0.000',
    zMax: '16.00',
    latMin: 32,
    latMax: 49,
    lonMin: -125,
    lonMax: -104,
    center: { lat: 40.5, lon: -114.5 },
    zoom: 2,
    pointCount: 3,
  };

  test('getSparseMapPlotConfig renders discrete scattermapbox points with EPA AQI colorscale for PM2.5', () => {
    const config = getSparseMapPlotConfig(
      samplePm25Data,
      EPA_PM25_AQI_PALETTE_NAME,
      [0, 55.4],
      {},
      null,
      { markerOptions: { size: 8, opacity: 0.92 } },
    );

    expect(config.data).toHaveLength(2);
    const [outlineTrace, pointsTrace] = config.data;

    expect(outlineTrace.type).toBe('scattermapbox');
    expect(outlineTrace.mode).toBe('markers');
    expect(outlineTrace.hoverinfo).toBe('skip');
    expect(outlineTrace.marker.size).toBe(10);

    expect(pointsTrace.type).toBe('scattermapbox');
    expect(pointsTrace.mode).toBe('markers');
    expect(pointsTrace.lon).toHaveLength(2); // aggregated from 3 rows -> 2 stations
    expect(pointsTrace.marker.size).toBe(8);
    expect(pointsTrace.marker.cmin).toBe(0);
    expect(pointsTrace.marker.cmax).toBe(6);
    expect(pointsTrace.marker.color).toEqual([0.5, 1.5]);
    expect(pointsTrace.marker.colorscale).toEqual(buildPm25AqiColorscale());
    expect(pointsTrace.marker.colorbar.tickvals).toEqual([
      0.5, 1.5, 2.5, 3.5, 4.5, 5.5,
    ]);
    expect(config.layout.mapbox.zoom).toBeGreaterThan(3);
    expect(config.layout.margin.r).toBeGreaterThanOrEqual(120);
  });

  test('getSparseMapPlotConfig keeps discrete points when user switches PM2.5 to a continuous palette', () => {
    const config = getSparseMapPlotConfig(
      samplePm25Data,
      'Viridis',
      [0, 100],
      {},
      null,
    );

    expect(config.data).toHaveLength(2);
    const pointsTrace = config.data[1];
    expect(pointsTrace.type).toBe('scattermapbox');
    expect(pointsTrace.marker.colorscale).toBe('Viridis');
    expect(pointsTrace.marker.cmin).toBe(0);
    expect(pointsTrace.marker.cmax).toBe(100);
    expect(pointsTrace.marker.color).toEqual([5.0, 20.0]);
  });

  test('getSparseMapPlotConfig preserves densitymapbox for non-PM2.5 datasets', () => {
    const oceanData = {
      ...samplePm25Data,
      parameters: { ...samplePm25Data.parameters, fields: 'salinity' },
      metadata: {
        ...samplePm25Data.metadata,
        Short_Name: 'salinity',
        Variable: 'salinity',
        Long_Name: 'Sea Surface Salinity',
        Unit: 'PSU',
      },
    };
    const config = getSparseMapPlotConfig(oceanData, 'heatmap', [30, 36]);
    expect(config.data).toHaveLength(1);
    expect(config.data[0].type).toBe('densitymapbox');
    expect(config.data[0].zmin).toBe(30);
    expect(config.data[0].zmax).toBe(36);
  });

  test('getSparseScatterConfig applies EPA AQI colors and hover text to PM2.5 scatter tabs', () => {
    const plot = getSparseScatterConfig({
      data: samplePm25Data,
      scatterType: 'time',
      markerOptions: { size: 8, opacity: 0.9, color: DEFAULT_MARKER_COLOR },
    });

    expect(plot.data[0].marker.color).toEqual([
      '#ffff00',
      '#ffff00',
      '#00e400',
    ]);
    expect(plot.data[0].hovertext[0]).toContain('PM2.5: 15.0 µg/m³');
    expect(plot.data[0].hovertext[0]).toContain('Moderate');

    // Respects explicit user color override
    const customPlot = getSparseScatterConfig({
      data: samplePm25Data,
      scatterType: 'time',
      markerOptions: { size: 8, opacity: 0.9, color: '#00aaff' },
    });
    expect(customPlot.data[0].marker.color).toBe('#00aaff');
  });
});
