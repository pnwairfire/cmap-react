import { apiUrl, fetchOptions } from './config';

const DEFAULT_TIMEOUT_MS = 20000;

const buildQueryString = (params = {}) => {
  const searchParams = new URLSearchParams();
  Object.keys(params).forEach((key) => {
    const val = params[key];
    if (val !== undefined && val !== null && val !== '') {
      searchParams.set(key, String(val));
    }
  });
  return searchParams.toString();
};

const buildCompositeSignal = (userSignal, timeoutMs = DEFAULT_TIMEOUT_MS) => {
  const hasTimeout =
    typeof AbortSignal !== 'undefined' &&
    typeof AbortSignal.timeout === 'function';
  const hasAny =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.any === 'function';

  if (userSignal && hasTimeout && hasAny) {
    return AbortSignal.any([userSignal, AbortSignal.timeout(timeoutMs)]);
  }
  if (userSignal) {
    return userSignal;
  }
  if (hasTimeout) {
    return AbortSignal.timeout(timeoutMs);
  }
  return undefined;
};

const fetchPolygonCollection = async (endpointPath, params = {}, options = {}) => {
  const qs = buildQueryString(params);
  const url = `${apiUrl}${endpointPath}${qs ? `?${qs}` : ''}`;
  const signal = buildCompositeSignal(options.signal, options.timeoutMs);

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      ...(signal ? { signal } : {}),
    });
    if (!response.ok) {
      return {
        failed: true,
        status: response.status,
        error: `HTTP ${response.status}`,
      };
    }
    return await response.json();
  } catch (err) {
    if (
      err &&
      (err.name === 'AbortError' || err.name === 'TimeoutError')
    ) {
      return {
        aborted: err.name === 'AbortError',
        timedOut: err.name === 'TimeoutError',
        failed: err.name === 'TimeoutError',
        error:
          err.name === 'TimeoutError'
            ? 'Polygon overlay request timed out'
            : 'Cancelled',
      };
    }
    return {
      failed: true,
      error: (err && err.message) || 'Network error fetching polygon overlays',
    };
  }
};

const polygonRequests = {
  fetchFirePerimeters: (params, options) =>
    fetchPolygonCollection('/api/data/polygons/fire-perimeters', params, options),
  fetchHmsSmokePlumes: (params, options) =>
    fetchPolygonCollection('/api/data/polygons/hms-smoke', params, options),
  buildQueryString,
};

export default polygonRequests;
