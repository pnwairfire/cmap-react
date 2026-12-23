// Container for grouped plots for sparse data

import { withStyles } from '@material-ui/core/styles';
import React, { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { sparseMapStyles } from './chartStyles';
import getSparseScatterConfig from './SparseScatter';
import { usePaletteControl } from './ChartControls/PaletteControl';
import {
  renderDate,
  renderLat,
  renderLon,
  renderDepth,
  truncate60,
} from './chartHelpers';
import { useColorscaleRangeControl } from './ChartControls/ColorscaleRangeControl';
import { useMarkerOptions } from './ChartControls/MarkerControl';
import ChartTemplate from './ChartTemplate';
import polygonRequests from '../../../api/polygonRequests';
import {
  BASE_SATELLITE_LAYER,
  buildPlotlyMapboxOverlayLayers,
  resolveEffectiveOverlayBounds,
} from '../helpers/polygonOverlayHelpers';
import {
  EPA_PM25_AQI_PALETTE_NAME,
  aggregateSparseMapPoints,
  buildPm25AqiColorbar,
  buildPm25AqiColorscale,
  computeMapFitZoom,
  getDefaultPm25ContinuousRange,
  isPm25Variable,
} from '../helpers/pm25AqiHelpers';

const MAP_RENDER_POINT_THRESHOLD = 20000;
const DEFAULT_PM25_MARKER_SIZE = 8;
const DEFAULT_PM25_MARKER_OPACITY = 0.92;

export const getSparseMapPlotConfig = (
  data,
  palette,
  zValues,
  overrides = {},
  mapboxLayers = null,
  options = {},
) => {
  let { parameters, metadata } = data;
  let date = renderDate(parameters);
  let lat = renderLat(parameters);
  let lon = renderLon(parameters);
  let depth = renderDepth(data);

  const isPm25 =
    options.isPm25 !== undefined
      ? options.isPm25
      : isPm25Variable(metadata, parameters);
  const isAqiPalette = palette === EPA_PM25_AQI_PALETTE_NAME;

  let traces;
  let layoutMargin;
  let mapZoom = data.zoom;

  if (isPm25) {
    const points = options.aggregatedPoints || aggregateSparseMapPoints(data);
    const markerSize = Math.max(
      2,
      Number(
        options.markerOptions && options.markerOptions.size !== undefined
          ? options.markerOptions.size
          : DEFAULT_PM25_MARKER_SIZE,
      ) || DEFAULT_PM25_MARKER_SIZE,
    );
    const markerOpacity = Math.min(
      1,
      Math.max(
        0.1,
        Number(
          options.markerOptions && options.markerOptions.opacity !== undefined
            ? options.markerOptions.opacity
            : DEFAULT_PM25_MARKER_OPACITY,
        ) || DEFAULT_PM25_MARKER_OPACITY,
      ),
    );

    mapZoom = computeMapFitZoom({
      latMin: data.latMin,
      latMax: data.latMax,
      lonMin: data.lonMin,
      lonMax: data.lonMax,
      fallbackZoom: data.zoom,
    });

    const outlineTrace = {
      type: 'scattermapbox',
      mode: 'markers',
      lon: points.lons,
      lat: points.lats,
      marker: {
        size: markerSize + 2,
        color: 'rgba(15, 15, 15, 0.85)',
        opacity: Math.min(1, markerOpacity),
      },
      hoverinfo: 'skip',
      showlegend: false,
      name: '',
    };

    const markerConfig = isAqiPalette
      ? {
          size: markerSize,
          opacity: markerOpacity,
          color: points.bandValues,
          cauto: false,
          cmin: 0,
          cmax: 6,
          autocolorscale: false,
          colorscale: buildPm25AqiColorscale(),
          colorbar: buildPm25AqiColorbar(),
        }
      : {
          size: markerSize,
          opacity: markerOpacity,
          color: points.values,
          cauto: false,
          cmin: Number(zValues[0]),
          cmax: Number(zValues[1]),
          autocolorscale: false,
          colorscale: palette,
          colorbar: {
            title: {
              text: `[${(metadata && metadata.Unit) || 'µg/m³'}]`,
            },
            exponentformat: 'power',
          },
        };

    const pointsTrace = {
      type: 'scattermapbox',
      mode: 'markers',
      lon: points.lons,
      lat: points.lats,
      marker: markerConfig,
      hoverinfo: 'text',
      hovertext: points.hovertext,
      name: truncate60(metadata.Long_Name),
      showlegend: false,
    };

    traces = [outlineTrace, pointsTrace];

    if (isAqiPalette) {
      layoutMargin = {
        t: 115,
        b: 115,
        l: 40,
        r: 130,
      };
    }
  } else {
    traces = [
      {
        zauto: false,
        zmin: zValues[0],
        zmax: zValues[1],
        lon: data.lons,
        lat: data.lats,
        z: data.variableValues,
        autocolorscale: false,
        colorscale: palette,
        radius: 6,
        name: truncate60(metadata.Long_Name),
        type: 'densitymapbox',
        colorbar: {
          title: {
            text: `[${data.metadata.Unit}]`,
          },
          exponentformat: 'power',
        },
      },
    ];
  }

  let plotConfig = {
    tabTitle: 'Map',
    style: {
      width: overrides.width || '60vw',
      height: overrides.height || '40vw',
      minWidth: '510px',
      minHeight: overrides.minHeight || '340px',
    },
    data: traces,
    layout: {
      ...(layoutMargin ? { margin: layoutMargin } : {}),
      showlegend: false,
      mapbox: {
        style: 'white-bg',
        layers:
          Array.isArray(mapboxLayers) && mapboxLayers.length > 0
            ? mapboxLayers
            : [{ ...BASE_SATELLITE_LAYER }],
        center: data.center,
        zoom: mapZoom,
      },
    },
    config: {
      mapboxAccessToken:
        'pk.eyJ1IjoiZGVuaG9sdHoiLCJhIjoiY2p1ZW9obTNhMDVxZjQzcDRvMmdlcDN2aiJ9.HvLaX2bcradeE5T-lpTc8w',
    },
    titleArgs: [metadata, date, lat, lon, depth],
    annotationArgs: [metadata.Distributor, metadata.Data_Source, overrides],
    cmapOverrides: overrides,
  };
  return plotConfig;
};

const useChartPolygonOverlays = (parameters, overlayPolygons) => {
  const showFirePerimeters = Boolean(
    overlayPolygons && overlayPolygons.showFirePerimeters,
  );
  const showHmsSmoke = Boolean(overlayPolygons && overlayPolygons.showHmsSmoke);
  const smokeDensities = (overlayPolygons && overlayPolygons.smokeDensities) || [
    'Light',
    'Medium',
    'Heavy',
  ];

  const [fireCollection, setFireCollection] = useState(null);
  const [smokeCollection, setSmokeCollection] = useState(null);

  const rawLat1 = parameters && parameters.lat1;
  const rawLat2 = parameters && parameters.lat2;
  const rawLon1 = parameters && parameters.lon1;
  const rawLon2 = parameters && parameters.lon2;
  const rawDt1 = parameters && parameters.dt1;
  const rawDt2 = parameters && parameters.dt2;

  const { lat1, lat2, lon1, lon2, dt1, dt2 } = useMemo(
    () =>
      resolveEffectiveOverlayBounds({
        lat1: rawLat1,
        lat2: rawLat2,
        lon1: rawLon1,
        lon2: rawLon2,
        dt1: rawDt1,
        dt2: rawDt2,
      }),
    [rawLat1, rawLat2, rawLon1, rawLon2, rawDt1, rawDt2],
  );
  const densitiesKey = smokeDensities.join(',');

  useEffect(() => {
    if (!showFirePerimeters) {
      setFireCollection(null);
      return undefined;
    }
    const controller = new AbortController();
    polygonRequests
      .fetchFirePerimeters(
        { lat1, lat2, lon1, lon2, dt1, dt2 },
        { signal: controller.signal },
      )
      .then((res) => {
        if (res && !res.failed && !res.aborted) {
          setFireCollection(res);
        }
      });
    return () => controller.abort();
  }, [showFirePerimeters, lat1, lat2, lon1, lon2, dt1, dt2]);

  useEffect(() => {
    if (!showHmsSmoke || !densitiesKey) {
      setSmokeCollection(null);
      return undefined;
    }
    const controller = new AbortController();
    polygonRequests
      .fetchHmsSmokePlumes(
        { lat1, lat2, lon1, lon2, dt1, dt2, densities: densitiesKey },
        { signal: controller.signal },
      )
      .then((res) => {
        if (res && !res.failed && !res.aborted) {
          setSmokeCollection(res);
        }
      });
    return () => controller.abort();
  }, [showHmsSmoke, lat1, lat2, lon1, lon2, dt1, dt2, densitiesKey]);

  const effectiveFire =
    fireCollection ||
    (overlayPolygons &&
      overlayPolygons.firePerimeters &&
      overlayPolygons.firePerimeters.data);
  const effectiveSmoke =
    smokeCollection ||
    (overlayPolygons &&
      overlayPolygons.hmsSmoke &&
      overlayPolygons.hmsSmoke.data);

  return buildPlotlyMapboxOverlayLayers({
    showHmsSmoke,
    smokeCollection: effectiveSmoke,
    smokeDensities,
    showFirePerimeters,
    fireCollection: effectiveFire,
  });
};

const SparseMapComponent = (props) => {
  const { chart, chartIndex, overrides = {} } = props;
  const { data } = chart;

  const { pointCount } = data;
  const { varyWithSize } = overrides;

  const isPm25 = isPm25Variable(data && data.metadata, data && data.parameters);

  const aggregatedPoints = useMemo(
    () => (isPm25 ? aggregateSparseMapPoints(data) : null),
    [isPm25, data],
  );

  const defaultRangeValues = useMemo(
    () =>
      isPm25
        ? getDefaultPm25ContinuousRange(
            aggregatedPoints ? aggregatedPoints.values : data.variableValues,
          )
        : [data.zMin, data.zMax],
    [isPm25, aggregatedPoints, data.variableValues, data.zMin, data.zMax],
  );

  const overlayPolygons = useSelector((state) => state.overlayPolygons);
  const mapboxLayers = useChartPolygonOverlays(
    data && data.parameters,
    overlayPolygons,
  );

  let [paletteControlTuple, palette] = usePaletteControl(
    isPm25 ? EPA_PM25_AQI_PALETTE_NAME : 'heatmap',
    {
      extraOptions: isPm25 ? [EPA_PM25_AQI_PALETTE_NAME] : [],
    },
  );
  let [rangeControlTuple, rangeValues] =
    useColorscaleRangeControl(defaultRangeValues);
  let [markerControlTuple, markerOptions] = useMarkerOptions(
    isPm25
      ? {
          size: DEFAULT_PM25_MARKER_SIZE,
          opacity: DEFAULT_PM25_MARKER_OPACITY,
        }
      : undefined,
  );

  let scatterTypes = ['time', 'latitude', 'longitude'];
  if (data.hasDepth) {
    scatterTypes.push('depth');
  }
  // scatter plots use markerOptions
  let scatterPlots = scatterTypes.map((scatterType) => {
    return getSparseScatterConfig({
      data,
      scatterType,
      markerOptions,
      overrides,
    });
  });

  // map plot uses palette, range, and (for discrete PM2.5 points) markerOptions controls
  let mapPlot = getSparseMapPlotConfig(
    data,
    palette,
    rangeValues,
    overrides,
    mapboxLayers,
    {
      isPm25,
      aggregatedPoints,
      markerOptions,
    },
  );

  let controls = [paletteControlTuple, rangeControlTuple, markerControlTuple];

  const plots = [];
  const effectiveMapPointCount =
    isPm25 && aggregatedPoints ? aggregatedPoints.stationCount : pointCount;
  const hasMapTab =
    !(pointCount && varyWithSize) ||
    effectiveMapPointCount < MAP_RENDER_POINT_THRESHOLD;

  if (hasMapTab) {
    plots.push(mapPlot);
  }
  plots.push(...scatterPlots);

  // function used by control panel to determine whether to disable a control
  // in a tabbed context; this is kludgy, and works off knowledge of the index of
  // both controls and tabs...
  // the ChartTemplate nests the contols passed to it in between default controls:
  // [ (0) Dowload CSV, ..., (n-1) Persist Mode Bar, (n) Close Chart ]
  // so we add 1 to get the index of the controls we pass
  const isAqiPalette = palette === EPA_PM25_AQI_PALETTE_NAME;
  let getShouldDisableControl =
    (totalCharts) =>
    ({ controlIndex, activeTabIndex }) => {
      if (hasMapTab && activeTabIndex === 0) {
        if (isPm25) {
          // EPA AQI uses fixed health breakpoints; enable range control only for continuous palettes
          return isAqiPalette ? [2].includes(controlIndex) : false;
        }
        return totalCharts > 4 ? [3].includes(controlIndex) : false; // disable markerControl
      }
      // scatter plots
      return [1, 2].includes(controlIndex); // disable palette and rangeControl
    };

  let sparseMapChartConfig = {
    downloadCSVArgs: [data, data.csvDownloadArgs],
    chartData: chart,
    chartIndex,
    chartControls: controls,
    isTabbedContent: true, // each plot has a 'tabTitle' property
    getShouldDisableControl: getShouldDisableControl(plots.length),
    plots,
  };

  return <ChartTemplate {...sparseMapChartConfig} />;
};

const SparseMap = React.memo(SparseMapComponent);
SparseMap.displayName = 'SparseMap';

export default withStyles(sparseMapStyles)(SparseMap);
