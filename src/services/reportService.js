import { api } from './apiClient';

/** The reader's time zone: it decides what "today" means. */
const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

const EXPORT_TIMEOUT_MS = 120_000; // a long report takes longer than a page's data

/** A report query as URL parameters; several categories become ?category=a&category=b. */
export function toParams({ period, dateFrom, dateTo, categories, paidBy, participant, min, max, granularity, sort, page, pageSize, report } = {}) {
  const params = new URLSearchParams();
  const set = (key, value) => value !== undefined && value !== null && value !== '' && params.set(key, String(value));
  set('period', period);
  if (period === 'custom') {
    set('date_from', dateFrom);
    set('date_to', dateTo);
  }
  set('timezone', timezone());
  (categories ?? []).forEach((c) => params.append('category', c));
  set('paid_by', paidBy);
  set('participant', participant);
  set('min_amount_minor', min);
  set('max_amount_minor', max);
  set('granularity', granularity);
  set('sort', sort);
  set('page', page);
  set('page_size', pageSize);
  set('report', report);
  return params;
}

const get = (tripId, path, query) => api.get(`/trips/${tripId}/reports/${path}`, { params: toParams(query) }).then((r) => r.data);

/** A failed download carries its error message as a file: read it. */
async function readBlobError(error) {
  const data = error.response?.data;
  if (data instanceof Blob) {
    try {
      error.response.data = JSON.parse(await data.text());
    } catch {
      error.response.data = null;
    }
  }
  return error;
}

export const fileNameOf = (response, fallback) => /filename="([^"]+)"/.exec(response.headers?.['content-disposition'] ?? '')?.[1] ?? fallback;

async function download(tripId, path, query, fallbackName) {
  try {
    const response = await api.get(`/trips/${tripId}/reports/export/${path}`, {
      params: toParams(query),
      responseType: 'blob',
      timeout: EXPORT_TIMEOUT_MS,
    });
    return { blob: response.data, name: fileNameOf(response, fallbackName) };
  } catch (error) {
    throw await readBlobError(error);
  }
}

/** Phase 9: reports. Every number comes from the server. */
export const reportService = {
  overview: (tripId, query) => get(tripId, 'overview', query),
  budget: (tripId) => get(tripId, 'budget'),
  top: (tripId, query) => get(tripId, 'top-expenses', query),
  member: (tripId, { userId, ...query }) => get(tripId, `members/${userId}`, query),
  csv: (tripId, query, report) => download(tripId, 'csv', { ...query, report }, `tripzy-${report}.csv`),
  pdf: (tripId, query) => download(tripId, 'pdf', query, 'tripzy-report.pdf'),
};
