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

const MAP_RENDER_POINT_THRESHOLD = 20000;

const getSparseMapPlotConfig = (
  data,
  palette,
  zValues,
  overrides = {},
  mapboxLayers = null,
) => {
  let { parameters, metadata } = data;
  let date = renderDate(parameters);
  let lat = renderLat(parameters);
  let lon = renderLon(parameters);
  let depth = renderDepth(data);

  let plotConfig = {
    tabTitle: 'Map',
    style: {
      width: overrides.width || '60vw',
      height: overrides.height || '40vw',
      minWidth: '510px',
      minHeight: overrides.minHeight || '340px',
    },
    data: [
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
    ],
    layout: {
      mapbox: {
        style: 'white-bg',
        layers:
          Array.isArray(mapboxLayers) && mapboxLayers.length > 0
            ? mapboxLayers
            : [{ ...BASE_SATELLITE_LAYER }],
        center: data.center,
        zoom: data.zoom,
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

  const overlayPolygons = useSelector((state) => state.overlayPolygons);
  const mapboxLayers = useChartPolygonOverlays(
    data && data.parameters,
    overlayPolygons,
  );

  let [paletteControlTuple, palette] = usePaletteControl();
  let [rangeControlTuple, rangeValues] = useColorscaleRangeControl([
    data.zMin,
    data.zMax,
  ]);
  let [markerControlTuple, markerOptions] = useMarkerOptions();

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

  // map plot uses palette and colorscaleRonge controls
  let mapPlot = getSparseMapPlotConfig(
    data,
    palette,
    rangeValues,
    overrides,
    mapboxLayers,
  );

  let controls = [paletteControlTuple, rangeControlTuple, markerControlTuple];

  const plots = [];

  if (pointCount && varyWithSize) {
    if (pointCount < MAP_RENDER_POINT_THRESHOLD) {
      plots.push(mapPlot);
    }
    plots.push(...scatterPlots);
  } else {
    plots.push(mapPlot);
    plots.push(...scatterPlots);
  }

  // function used by control panel to determine whether to disable a control
  // in a tabbed context; this is kludgy, and works off knowledge of the index of
  // both controls and tabs...
  // the ChartTemplate nests the contols passed to it in between default controls:
  // [ (0) Dowload CSV, ..., (n-1) Persist Mode Bar, (n) Close Chart ]
  // so we add 1 to get the index of the controls we pass
  let getShouldDisableControl =
    (totalCharts) =>
    ({ controlIndex, activeTabIndex }) => {
      switch (activeTabIndex) {
        case 0: // map
          return totalCharts > 4 ? [3].includes(controlIndex) : false; // disable markerControl
        default:
          // scatter plots
          return [1, 2].includes(controlIndex); // disable palette and rangeControl
      }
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
