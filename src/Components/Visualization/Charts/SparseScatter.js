// Wrapper for scatter / line plots

import { format } from 'd3-format';

import {
  renderDate,
  renderLat,
  renderLon,
  renderDepth,
  truncate60,
  capitalizeFirst,
} from './chartHelpers';
import {
  calculatePm25Aqi,
  getPm25AqiCategory,
  isPm25Variable,
  pm25ToAqiColor,
} from '../helpers/pm25AqiHelpers';
import { DEFAULT_MARKER_COLOR } from './ChartControls/MarkerControl';

const formatValueLine = (value, fieldName, unit, isPm25) => {
  if (isPm25) {
    const num = Number(value);
    const cat = getPm25AqiCategory(num);
    const aqi = calculatePm25Aqi(num);
    return `PM2.5: ${num.toFixed(1)} µg/m³<br>EPA AQI: ${aqi} (${cat.label})`;
  }
  let formatter = value > 1 && value < 1000 ? '.2f' : '.2e';
  return `${fieldName}: ${format(formatter)(value)} [${unit}]`;
};

const getHovertext = (data, scatterType, isPm25) => {
  let { variableValues, times, parameters, metadata, lats, lons, depths } =
    data;

  switch (scatterType) {
    case 'latitude':
      return variableValues.map((value, i) => {
        return `Lat: ${lats[i].toFixed(2)}<br>${formatValueLine(
          value,
          parameters.fields,
          metadata.Unit,
          isPm25,
        )}`;
      });

    case 'longitude':
      return variableValues.map((value, i) => {
        return `Lon: ${lons[i].toFixed(2)}<br>${formatValueLine(
          value,
          parameters.fields,
          metadata.Unit,
          isPm25,
        )}`;
      });

    case 'depth':
      return variableValues.map((value, i) => {
        const depth = depths && depths[i] ? depths[i].toFixed(2) : 'NA';
        return `Depth: ${depth}<br>${formatValueLine(
          value,
          parameters.fields,
          metadata.Unit,
          isPm25,
        )}`;
      });

    case 'time':
    default:
      return variableValues.map((value, i) => {
        const valLine = formatValueLine(
          value,
          parameters.fields,
          metadata.Unit,
          isPm25,
        );
        if (Array.isArray(times)) {
          let time = times[i].slice(0, 20);
          time = typeof time === 'string' && time.replace('T', ' ');
          return `Time: ${time}<br>${valLine}`;
        } else {
          return valLine;
        }
      });
  }
};

// data -> scatterType -> { x, y }
const getValues = (data, scatterType) => {
  switch (scatterType) {
    case 'latitude':
      return { x: data.lats, y: data.variableValues };
    case 'longitude':
      return { x: data.lons, y: data.variableValues };
    case 'depth':
      return { x: data.variableValues, y: data.depths };
    case 'time':
    default:
      return { x: data.times, y: data.variableValues };
  }
};

// data -> scatterType -> [x title, y title]
const getTitles = (data, scatterType) => {
  let scatterTypeTitle = capitalizeFirst(scatterType);
  let {
    metadata: { Long_Name },
  } = data;
  switch (scatterType) {
    case 'depth':
      return [truncate60(Long_Name), 'Depth[m]'];
    case 'time':
    case 'latitude':
    case 'longitude':
    default:
      return [scatterTypeTitle, truncate60(Long_Name)];
  }
};

const getSparseScatterConfig = (props) => {
  const { markerOptions, data, scatterType, overrides = {} } = props;

  const { parameters, metadata, variableValues } = data;
  const isPm25 = isPm25Variable(metadata, parameters);

  let hovertext = getHovertext(data, scatterType, isPm25);
  let date = renderDate(parameters);
  let lat = renderLat(parameters);
  let lon = renderLon(parameters);
  let depth = renderDepth(data);
  let { x, y } = getValues(data, scatterType);
  let [xTitle, yTitle] = getTitles(data, scatterType);

  const hasCustomColor =
    markerOptions &&
    markerOptions.color &&
    markerOptions.color !== DEFAULT_MARKER_COLOR;
  const markerColor =
    isPm25 && !hasCustomColor
      ? variableValues.map(pm25ToAqiColor)
      : markerOptions.color;

  let plot = {
    tabTitle: capitalizeFirst(scatterType),
    style: {
      width: overrides.width || '60vw',
      height: overrides.height || '40vw',
      minWidth: '510px',
      minHeight: overrides.minHeight || '340px',
    },
    data: [
      {
        x,
        y,
        mode: 'markers',
        name: truncate60(metadata.Long_Name),
        type: variableValues.length > 10000 ? 'scattergl' : 'scatter',
        marker: {
          opacity: markerOptions.opacity,
          size: markerOptions.size,
          color: markerColor,
        },
        hoverinfo: 'text',
        hovertext,
      },
    ],
    layout: {
      xaxis: {
        title: xTitle,
        color: '#ffffff',
        exponentformat: 'power',
      },
      yaxis: {
        title: yTitle,
        color: '#ffffff',
        exponentformat: 'power',
        autorange: scatterType === 'depth' ? 'reversed' : true,
      },
    },
    titleArgs: [metadata, date, lat, lon, depth],
    annotationArgs: [metadata.Distributor, metadata.Data_Source, overrides],
    cmapOverrides: overrides, // make this available to the ChartTemplate
  };

  return plot;
};

export default getSparseScatterConfig;
