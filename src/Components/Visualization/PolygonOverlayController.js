// Coordinates fetching and ArcGIS 3D Globe rendering for Fire Perimeters & HMS Smoke Plumes
import React, { useEffect, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import polygonRequests from '../../api/polygonRequests';
import { setOverlayPolygonLayerState } from '../../Redux/actions/visualization';
import {
  FIRE_PERIMETER_STYLE,
  SMOKE_DENSITY_STYLES,
  geojsonGeometryToEsriRings,
  resolveEffectiveOverlayBounds,
} from './helpers/polygonOverlayHelpers';

const formatPopupDate = (isoStr) => {
  if (!isoStr) return 'N/A';
  const d = new Date(isoStr);
  return Number.isNaN(d.getTime()) ? String(isoStr) : d.toUTCString();
};

const PolygonOverlayController = (props) => {
  const { firePerimetersLayer, hmsSmokeLayer, esriModules } = props;
  const dispatch = useDispatch();

  const overlayPolygons = useSelector((state) => state.overlayPolygons || {});
  const {
    showFirePerimeters = false,
    showHmsSmoke = false,
    smokeDensities = ['Light', 'Medium', 'Heavy'],
    bounds = {},
    firePerimeters = {},
    hmsSmoke = {},
  } = overlayPolygons;

  const rawLat1 = bounds.lat1;
  const rawLat2 = bounds.lat2;
  const rawLon1 = bounds.lon1;
  const rawLon2 = bounds.lon2;
  const rawDt1 = bounds.dt1;
  const rawDt2 = bounds.dt2;

  const effectiveBounds = useMemo(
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
  const { lat1, lat2, lon1, lon2, dt1, dt2 } = effectiveBounds;
  const densitiesKey = (smokeDensities || []).join(',');

  // Fetch Fire Perimeters when enabled or bounds change
  useEffect(() => {
    if (!showFirePerimeters) {
      if (firePerimetersLayer) {
        firePerimetersLayer.removeAll();
      }
      return undefined;
    }

    const controller = new AbortController();
    dispatch(
      setOverlayPolygonLayerState('firePerimeters', {
        loading: true,
        error: null,
      }),
    );

    polygonRequests
      .fetchFirePerimeters(
        { lat1, lat2, lon1, lon2, dt1, dt2 },
        { signal: controller.signal },
      )
      .then((res) => {
        if (res && res.aborted) return;
        if (!res || res.failed) {
          dispatch(
            setOverlayPolygonLayerState('firePerimeters', {
              loading: false,
              error: (res && res.error) || 'Failed to load fire perimeters',
            }),
          );
          return;
        }
        dispatch(
          setOverlayPolygonLayerState('firePerimeters', {
            data: res,
            loading: false,
            error: null,
          }),
        );
      });

    return () => {
      controller.abort();
    };
  }, [
    showFirePerimeters,
    lat1,
    lat2,
    lon1,
    lon2,
    dt1,
    dt2,
    dispatch,
    firePerimetersLayer,
  ]);

  // Fetch HMS Smoke Plumes when enabled or bounds/densities change
  useEffect(() => {
    if (!showHmsSmoke) {
      if (hmsSmokeLayer) {
        hmsSmokeLayer.removeAll();
      }
      return undefined;
    }

    if (!densitiesKey) {
      if (hmsSmokeLayer) {
        hmsSmokeLayer.removeAll();
      }
      dispatch(
        setOverlayPolygonLayerState('hmsSmoke', {
          data: { type: 'FeatureCollection', features: [], meta: {} },
          loading: false,
          error: null,
        }),
      );
      return undefined;
    }

    const controller = new AbortController();
    dispatch(
      setOverlayPolygonLayerState('hmsSmoke', {
        loading: true,
        error: null,
      }),
    );

    polygonRequests
      .fetchHmsSmokePlumes(
        {
          lat1,
          lat2,
          lon1,
          lon2,
          dt1,
          dt2,
          densities: densitiesKey,
        },
        { signal: controller.signal },
      )
      .then((res) => {
        if (res && res.aborted) return;
        if (!res || res.failed) {
          dispatch(
            setOverlayPolygonLayerState('hmsSmoke', {
              loading: false,
              error: (res && res.error) || 'Failed to load HMS smoke plumes',
            }),
          );
          return;
        }
        dispatch(
          setOverlayPolygonLayerState('hmsSmoke', {
            data: res,
            loading: false,
            error: null,
          }),
        );
      });

    return () => {
      controller.abort();
    };
  }, [
    showHmsSmoke,
    lat1,
    lat2,
    lon1,
    lon2,
    dt1,
    dt2,
    densitiesKey,
    dispatch,
    hmsSmokeLayer,
  ]);

  // Render Fire Perimeters onto ArcGIS GraphicsLayer
  useEffect(() => {
    if (!firePerimetersLayer || !esriModules || !esriModules.Graphic) {
      return;
    }
    firePerimetersLayer.removeAll();

    if (
      !showFirePerimeters ||
      !firePerimeters.data ||
      !Array.isArray(firePerimeters.data.features)
    ) {
      return;
    }

    const fireSymbol = {
      type: 'simple-fill',
      color: FIRE_PERIMETER_STYLE.fillRgba,
      outline: {
        color: FIRE_PERIMETER_STYLE.outlineRgba,
        width: FIRE_PERIMETER_STYLE.lineWidth,
      },
    };

    const graphics = [];
    firePerimeters.data.features.forEach((feat) => {
      const rings = geojsonGeometryToEsriRings(feat && feat.geometry);
      if (!rings.length) return;
      const p = (feat && feat.properties) || {};

      graphics.push(
        new esriModules.Graphic({
          geometry: {
            type: 'polygon',
            rings,
            spatialReference: { wkid: 4326 },
          },
          symbol: fireSymbol,
          attributes: {
            incident_name: p.incident_name || 'Unnamed Incident',
            acres:
              p.acres !== null && p.acres !== undefined
                ? Number(p.acres).toLocaleString()
                : 'N/A',
            time: formatPopupDate(p.time),
            discovery_time: formatPopupDate(p.discovery_time),
            incident_type: p.incident_type || 'N/A',
            state: p.state || 'N/A',
            source: p.source || 'NIFC WFIGS',
          },
          popupTemplate: {
            title: 'Fire Perimeter: {incident_name}',
            content: [
              {
                type: 'fields',
                fieldInfos: [
                  { fieldName: 'acres', label: 'Mapped Area (acres)' },
                  { fieldName: 'time', label: 'Perimeter Timestamp' },
                  { fieldName: 'discovery_time', label: 'Discovery Time' },
                  { fieldName: 'incident_type', label: 'Incident Type' },
                  { fieldName: 'state', label: 'State' },
                  { fieldName: 'source', label: 'Source' },
                ],
              },
            ],
          },
        }),
      );
    });

    if (graphics.length > 0) {
      firePerimetersLayer.addMany(graphics);
    }
  }, [showFirePerimeters, firePerimeters.data, firePerimetersLayer, esriModules]);

  // Render HMS Smoke Plumes onto ArcGIS GraphicsLayer
  useEffect(() => {
    if (!hmsSmokeLayer || !esriModules || !esriModules.Graphic) {
      return;
    }
    hmsSmokeLayer.removeAll();

    if (
      !showHmsSmoke ||
      !hmsSmoke.data ||
      !Array.isArray(hmsSmoke.data.features)
    ) {
      return;
    }

    const allowedDensities = new Set(
      densitiesKey ? densitiesKey.split(',') : [],
    );
    const graphics = [];

    hmsSmoke.data.features.forEach((feat) => {
      const p = (feat && feat.properties) || {};
      const density = p.density || 'Light';
      if (!allowedDensities.has(density)) return;

      const rings = geojsonGeometryToEsriRings(feat && feat.geometry);
      if (!rings.length) return;

      const tierStyle =
        SMOKE_DENSITY_STYLES[density] || SMOKE_DENSITY_STYLES.Light;

      graphics.push(
        new esriModules.Graphic({
          geometry: {
            type: 'polygon',
            rings,
            spatialReference: { wkid: 4326 },
          },
          symbol: {
            type: 'simple-fill',
            color: tierStyle.fillRgba,
            outline: {
              color: tierStyle.outlineRgba,
              width: 1,
            },
          },
          attributes: {
            density,
            satellite: p.satellite || 'NOAA HMS',
            start_time: formatPopupDate(p.start_time || p.time),
            end_time: formatPopupDate(p.end_time),
          },
          popupTemplate: {
            title: 'NOAA HMS Smoke Plume ({density})',
            content: [
              {
                type: 'fields',
                fieldInfos: [
                  { fieldName: 'density', label: 'Smoke Density' },
                  { fieldName: 'satellite', label: 'Satellite' },
                  { fieldName: 'start_time', label: 'Start Time (UTC)' },
                  { fieldName: 'end_time', label: 'End Time (UTC)' },
                ],
              },
            ],
          },
        }),
      );
    });

    if (graphics.length > 0) {
      hmsSmokeLayer.addMany(graphics);
    }
  }, [
    showHmsSmoke,
    hmsSmoke.data,
    densitiesKey,
    hmsSmokeLayer,
    esriModules,
  ]);

  return null;
};

export default React.memo(PolygonOverlayController);
