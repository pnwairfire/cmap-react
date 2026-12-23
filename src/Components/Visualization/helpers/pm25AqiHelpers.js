// EPA PM2.5 AQI color scale, category classification, and discrete station point helpers
// Breakpoints follow the U.S. EPA May 2024 PM2.5 NAAQS/AQI standard (40 CFR Part 58 Appendix G)
// with official AirNow hex colors.

export const EPA_PM25_AQI_PALETTE_NAME = 'EPA AQI (PM2.5)';

export const EPA_PM25_AQI_CATEGORIES = [
  {
    index: 0,
    label: 'Good',
    shortLabel: 'Good',
    rangeLabel: '0–9.0',
    aqiLow: 0,
    aqiHigh: 50,
    concLow: 0.0,
    concHigh: 9.0,
    color: '#00e400',
  },
  {
    index: 1,
    label: 'Moderate',
    shortLabel: 'Moderate',
    rangeLabel: '9.1–35.4',
    aqiLow: 51,
    aqiHigh: 100,
    concLow: 9.1,
    concHigh: 35.4,
    color: '#ffff00',
  },
  {
    index: 2,
    label: 'Unhealthy for Sensitive Groups',
    shortLabel: 'USG',
    rangeLabel: '35.5–55.4',
    aqiLow: 101,
    aqiHigh: 150,
    concLow: 35.5,
    concHigh: 55.4,
    color: '#ff7e00',
  },
  {
    index: 3,
    label: 'Unhealthy',
    shortLabel: 'Unhealthy',
    rangeLabel: '55.5–125.4',
    aqiLow: 151,
    aqiHigh: 200,
    concLow: 55.5,
    concHigh: 125.4,
    color: '#ff0000',
  },
  {
    index: 4,
    label: 'Very Unhealthy',
    shortLabel: 'Very Unhealthy',
    rangeLabel: '125.5–225.4',
    aqiLow: 201,
    aqiHigh: 300,
    concLow: 125.5,
    concHigh: 225.4,
    color: '#8f3f97',
  },
  {
    index: 5,
    label: 'Hazardous',
    shortLabel: 'Hazardous',
    rangeLabel: '≥225.5',
    aqiLow: 301,
    aqiHigh: 500,
    concLow: 225.5,
    concHigh: 325.4,
    color: '#7e0023',
  },
];

const PM25_PATTERN = /\bpm\s*2[._]?5\b|pm25/i;

/**
 * Determine whether a CMAP dataset variable represents PM2.5 concentration.
 */
export const isPm25Variable = (metadata = {}, parameters = {}) => {
  const candidates = [
    parameters && parameters.fields,
    metadata && metadata.Variable,
    metadata && metadata.Short_Name,
    metadata && metadata.Long_Name,
  ];
  return candidates.some(
    (field) => typeof field === 'string' && PM25_PATTERN.test(field),
  );
};

/**
 * Truncate PM2.5 concentration to 1 decimal place (and clamp negatives to 0)
 * per EPA 40 CFR Part 58 Appendix G before breakpoint lookup.
 */
export const truncatePm25 = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return 0;
  }
  return Math.floor(num * 10 + 1e-9) / 10;
};

/**
 * Return the EPA PM2.5 AQI category object for a given concentration (ug/m3).
 */
export const getPm25AqiCategory = (value) => {
  const c = truncatePm25(value);
  for (let i = 0; i < EPA_PM25_AQI_CATEGORIES.length - 1; i++) {
    if (c <= EPA_PM25_AQI_CATEGORIES[i].concHigh) {
      return EPA_PM25_AQI_CATEGORIES[i];
    }
  }
  return EPA_PM25_AQI_CATEGORIES[EPA_PM25_AQI_CATEGORIES.length - 1];
};

/**
 * Calculate the numeric US EPA PM2.5 AQI value for a concentration in ug/m3.
 * Extends linearly above 325.4 ug/m3 (Beyond the AQI).
 */
export const calculatePm25Aqi = (value) => {
  const c = truncatePm25(value);
  const cat = getPm25AqiCategory(c);
  const slope = (cat.aqiHigh - cat.aqiLow) / (cat.concHigh - cat.concLow);
  return Math.round(slope * (c - cat.concLow) + cat.aqiLow);
};

/**
 * Map a PM2.5 concentration (ug/m3) to its official EPA AQI hex color.
 */
export const pm25ToAqiColor = (value) => getPm25AqiCategory(value).color;

/**
 * Map a PM2.5 concentration (ug/m3) to the center of its discrete AQI band (0.5..5.5)
 * for equal-height stepped colorbar rendering in Plotly.
 */
export const pm25ToAqiBandValue = (value) =>
  getPm25AqiCategory(value).index + 0.5;

/**
 * Build a stepped 6-band Plotly colorscale covering [0, 6] for EPA PM2.5 AQI categories.
 */
export const buildPm25AqiColorscale = () => {
  const count = EPA_PM25_AQI_CATEGORIES.length;
  const stops = [];
  EPA_PM25_AQI_CATEGORIES.forEach((cat, idx) => {
    stops.push([idx / count, cat.color]);
    stops.push([(idx + 1) / count, cat.color]);
  });
  return stops;
};

/**
 * Build a Plotly colorbar configuration for the 6 discrete EPA PM2.5 AQI categories.
 */
export const buildPm25AqiColorbar = () => ({
  title: {
    text: 'EPA AQI<br>[µg/m³]',
    font: { color: '#ffffff', size: 11 },
  },
  tickmode: 'array',
  tickvals: EPA_PM25_AQI_CATEGORIES.map((cat) => cat.index + 0.5),
  ticktext: EPA_PM25_AQI_CATEGORIES.map(
    (cat) => `${cat.shortLabel}<br>${cat.rangeLabel}`,
  ),
  tickfont: { color: '#ffffff', size: 10 },
  ticks: '',
  thickness: 18,
  len: 0.9,
  outlinecolor: 'rgba(255, 255, 255, 0.3)',
  outlinewidth: 1,
});

/**
 * Compute a sensible default continuous numeric range [min, max] for PM2.5
 * when a user switches from EPA AQI to a continuous colorscale (e.g. Viridis).
 */
export const getDefaultPm25ContinuousRange = (values = []) => {
  let maxVal = 0;
  for (let i = 0; i < values.length; i++) {
    const v = Number(values[i]);
    if (Number.isFinite(v) && v > maxVal) {
      maxVal = v;
    }
  }
  const upper = Math.max(55.4, Math.ceil(maxVal));
  return [0, upper];
};

const formatTimestamp = (ts) => {
  if (typeof ts !== 'string' || !ts) {
    return '';
  }
  return ts.slice(0, 19).replace('T', ' ');
};

/**
 * Aggregate multi-timestamp sparse observations by discrete (lat, lon) station
 * so each station renders as a single crisp point on the 2D map, sorted ascending
 * by mean value so higher-concentration points render on top of lower ones.
 */
export const aggregateSparseMapPoints = (data = {}) => {
  const { lats = [], lons = [], variableValues = [], times = [] } = data;
  const stationMap = new Map();

  for (let i = 0; i < variableValues.length; i++) {
    const lat = Number(lats[i]);
    const lon = Number(lons[i]);
    const val = Number(variableValues[i]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(val)) {
      continue;
    }

    const key = `${lat.toFixed(5)},${lon.toFixed(5)}`;
    const ts = Array.isArray(times) ? times[i] : null;
    let entry = stationMap.get(key);
    if (!entry) {
      entry = {
        lat,
        lon,
        sum: val,
        count: 1,
        min: val,
        max: val,
        firstTime: ts,
        lastTime: ts,
      };
      stationMap.set(key, entry);
    } else {
      entry.sum += val;
      entry.count += 1;
      if (val < entry.min) entry.min = val;
      if (val > entry.max) entry.max = val;
      if (ts) {
        if (!entry.firstTime || ts < entry.firstTime) entry.firstTime = ts;
        if (!entry.lastTime || ts > entry.lastTime) entry.lastTime = ts;
      }
    }
  }

  const stations = Array.from(stationMap.values()).map((entry) => ({
    ...entry,
    mean: entry.sum / entry.count,
  }));

  // Draw higher PM2.5 / worse AQI stations on top of lower-AQI stations
  stations.sort((a, b) => a.mean - b.mean || a.max - b.max);

  const outLats = [];
  const outLons = [];
  const outValues = [];
  const outBandValues = [];
  const outColors = [];
  const outHovertext = [];

  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const cat = getPm25AqiCategory(s.mean);
    const aqi = calculatePm25Aqi(s.mean);

    outLats.push(s.lat);
    outLons.push(s.lon);
    outValues.push(s.mean);
    outBandValues.push(cat.index + 0.5);
    outColors.push(cat.color);

    if (s.count === 1) {
      const timeStr = formatTimestamp(s.firstTime);
      const timeLine = timeStr ? `<br>Time: ${timeStr}` : '';
      outHovertext.push(
        `PM2.5: ${s.mean.toFixed(1)} µg/m³` +
          `<br>EPA AQI: ${aqi} (${cat.label})` +
          timeLine +
          `<br>Lat: ${s.lat.toFixed(2)}°, Lon: ${s.lon.toFixed(2)}°`,
      );
    } else {
      outHovertext.push(
        `Mean PM2.5: ${s.mean.toFixed(1)} µg/m³ (n=${s.count})` +
          `<br>EPA AQI: ${aqi} (${cat.label})` +
          `<br>Range: ${s.min.toFixed(1)} – ${s.max.toFixed(1)} µg/m³` +
          `<br>Lat: ${s.lat.toFixed(2)}°, Lon: ${s.lon.toFixed(2)}°`,
      );
    }
  }

  return {
    lats: outLats,
    lons: outLons,
    values: outValues,
    bandValues: outBandValues,
    colors: outColors,
    hovertext: outHovertext,
    stationCount: stations.length,
  };
};

const latToMercatorY = (lat) => {
  const clamped = Math.max(-85, Math.min(85, lat));
  const rad = (clamped * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
};

/**
 * Compute a Web Mercator Mapbox zoom level that frames the data bounding box cleanly
 * with comfortable visual margin so discrete station points are well separated.
 */
export const computeMapFitZoom = ({
  latMin,
  latMax,
  lonMin,
  lonMax,
  fallbackZoom = 3,
} = {}) => {
  const minLat = Number(latMin);
  const maxLat = Number(latMax);
  const minLon = Number(lonMin);
  const maxLon = Number(lonMax);

  if (
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLat) ||
    !Number.isFinite(minLon) ||
    !Number.isFinite(maxLon)
  ) {
    return fallbackZoom;
  }

  const latSpan = Math.abs(maxLat - minLat);
  const lonSpan = Math.abs(maxLon - minLon);

  if (latSpan < 0.01 && lonSpan < 0.01) {
    return 7;
  }

  const lonFraction = Math.max(lonSpan, 0.05) / 360;
  const latFraction =
    Math.max(
      Math.abs(latToMercatorY(maxLat) - latToMercatorY(minLat)),
      0.001,
    ) /
    (2 * Math.PI);

  // Target ~720x440 map canvas with ~15% padding (Mapbox GL 512px base tiles)
  const lonZoom = Math.log2(620 / 512 / lonFraction);
  const latZoom = Math.log2(380 / 512 / latFraction);

  const zoom = Math.min(lonZoom, latZoom);
  return Math.round(Math.max(0.5, Math.min(11, zoom)) * 100) / 100;
};
