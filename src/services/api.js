const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1'
).replace(/\/+$/, '');

export const ADMIN_SESSION_KEY = 'sppg_admin_session';
export const ADMIN_REMEMBER_KEY = 'sppg_admin_remember';
export const ADMIN_TOKEN_KEY = 'sppg_admin_token';
export const ADMIN_PROFILE_KEY = 'sppg_admin_profile';
export const AUTH_EXPIRED_EVENT = 'sppg:auth-expired';

export class ApiError extends Error {
  constructor(message, { status = 0, errorCode = 'REQUEST_ERROR', details = null, meta = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errorCode = errorCode;
    this.details = details;
    this.meta = meta;
  }
}

export function getStoredAdminToken() {
  try {
    const sessionToken = sessionStorage.getItem(ADMIN_TOKEN_KEY);
    if (sessionToken) {
      return sessionToken;
    }

    if (localStorage.getItem(ADMIN_REMEMBER_KEY) === 'true') {
      const rememberedToken = localStorage.getItem(ADMIN_TOKEN_KEY);
      if (rememberedToken) {
        sessionStorage.setItem(ADMIN_TOKEN_KEY, rememberedToken);
        sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
        const rememberedProfile = localStorage.getItem(ADMIN_PROFILE_KEY);
        if (rememberedProfile) {
          sessionStorage.setItem(ADMIN_PROFILE_KEY, rememberedProfile);
        }
        return rememberedToken;
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function getStoredAdminProfile() {
  try {
    const raw =
      sessionStorage.getItem(ADMIN_PROFILE_KEY) ||
      (localStorage.getItem(ADMIN_REMEMBER_KEY) === 'true'
        ? localStorage.getItem(ADMIN_PROFILE_KEY)
        : null);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function hasActiveAdminSession() {
  try {
    return Boolean(getStoredAdminToken());
  } catch {
    return false;
  }
}

export function persistAdminSession({ token, admin = null, rememberMe = false }) {
  try {
    if (token) {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
      sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
    }
    if (admin) {
      sessionStorage.setItem(ADMIN_PROFILE_KEY, JSON.stringify(admin));
    }

    if (rememberMe && token) {
      localStorage.setItem(ADMIN_REMEMBER_KEY, 'true');
      localStorage.setItem(ADMIN_TOKEN_KEY, token);
      if (admin) {
        localStorage.setItem(ADMIN_PROFILE_KEY, JSON.stringify(admin));
      }
    } else {
      localStorage.removeItem(ADMIN_REMEMBER_KEY);
      localStorage.removeItem(ADMIN_TOKEN_KEY);
      localStorage.removeItem(ADMIN_PROFILE_KEY);
    }
  } catch {
    // Abaikan jika browser membatasi akses storage
  }
}

export function clearAdminSessionStorage() {
  try {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_PROFILE_KEY);
    localStorage.removeItem(ADMIN_REMEMBER_KEY);
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    localStorage.removeItem(ADMIN_PROFILE_KEY);
    // Bersihkan key sesi lama jika masih tersisa
    sessionStorage.removeItem('sppg_admin_auth');
    localStorage.removeItem('sppg_admin_auth');
    sessionStorage.removeItem('sppg_admin_authenticated');
    localStorage.removeItem('sppg_admin_authenticated');
  } catch {
    // Abaikan jika browser membatasi akses storage
  }
}

function buildQueryString(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

async function apiRequest(path, { method = 'GET', body, params, auth = true, responseType = 'json' } = {}) {
  const url = `${API_BASE_URL}${path}${buildQueryString(params)}`;
  const headers = {};

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (auth) {
    const token = getStoredAdminToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      'Tidak dapat terhubung ke server backend. Pastikan server API berjalan di ' + API_BASE_URL,
      { status: 0, errorCode: 'NETWORK_ERROR' }
    );
  }

  if (responseType === 'text') {
    if (!response.ok) {
      let errPayload = null;
      try {
        errPayload = await response.json();
      } catch {
        errPayload = null;
      }
      if (response.status === 401 && auth) {
        clearAdminSessionStorage();
        window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
      }
      throw new ApiError(
        errPayload?.message || `Permintaan gagal (HTTP ${response.status})`,
        {
          status: response.status,
          errorCode: errPayload?.meta?.error_code || 'HTTP_ERROR',
          details: errPayload?.meta?.details || null,
          meta: errPayload?.meta || null,
        }
      );
    }
    return response.text();
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || payload?.success === false) {
    if (response.status === 401 && auth) {
      clearAdminSessionStorage();
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
    }

    const firstDetailReason =
      Array.isArray(payload?.meta?.details) && payload.meta.details.length > 0
        ? payload.meta.details[0]?.reason
        : null;

    throw new ApiError(
      payload?.message || firstDetailReason || `Permintaan gagal (HTTP ${response.status})`,
      {
        status: response.status,
        errorCode: payload?.meta?.error_code || 'HTTP_ERROR',
        details: payload?.meta?.details || null,
        meta: payload?.meta || null,
      }
    );
  }

  return payload;
}

/* =========================================================
   AUTH ENDPOINTS
   ========================================================= */
export async function loginAdmin({ username, password, remember_me = false }) {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: { username, password, remember_me },
    auth: false,
  });
}

export async function fetchCurrentAdmin() {
  return apiRequest('/auth/me', { method: 'GET', auth: true });
}

export async function logoutAdmin() {
  return apiRequest('/auth/logout', { method: 'POST', auth: true });
}

/* =========================================================
   PUBLIC STAFF ATTENDANCE ENDPOINTS
   ========================================================= */
export async function fetchPublicAttendanceBootstrap() {
  return apiRequest('/public/attendance-bootstrap', {
    method: 'GET',
    auth: false,
  });
}

export async function submitStaffAttendance({ staff_id, attendance_type, latitude, longitude }) {
  return apiRequest('/attendance/check', {
    method: 'POST',
    body: { staff_id, attendance_type, latitude, longitude },
    auth: false,
  });
}

/* =========================================================
   DASHBOARD MONITORING & ATTENDANCE ADMIN ENDPOINTS
   ========================================================= */
export async function fetchMonitoringDashboard({ date, search, unit } = {}) {
  return apiRequest('/dashboard/monitoring', {
    method: 'GET',
    params: { date, search, unit },
    auth: true,
  });
}

export async function createBackupAttendance(payload) {
  return apiRequest('/attendance/backup', {
    method: 'POST',
    body: payload,
    auth: true,
  });
}

export async function createExceptionAttendance(payload) {
  return apiRequest('/attendance/exception', {
    method: 'POST',
    body: payload,
    auth: true,
  });
}

export async function deleteAttendanceLog(id) {
  return apiRequest(`/attendance/${id}`, {
    method: 'DELETE',
    auth: true,
  });
}

/* =========================================================
   MASTER STAFF ENDPOINTS
   ========================================================= */
export async function fetchStaffList({ search, unit, unit_id, unit_label, status, page = 1, limit = 100 } = {}) {
  return apiRequest('/staff', {
    method: 'GET',
    params: { search, unit, unit_id, unit_label, status, page, limit },
    auth: true,
  });
}

export async function createStaffMember(payload) {
  return apiRequest('/staff', {
    method: 'POST',
    body: payload,
    auth: true,
  });
}

export async function updateStaffMember(id, payload) {
  return apiRequest(`/staff/${id}`, {
    method: 'PUT',
    body: payload,
    auth: true,
  });
}

export async function deleteStaffMember(id) {
  return apiRequest(`/staff/${id}`, {
    method: 'DELETE',
    auth: true,
  });
}

/* =========================================================
   MASTER UNITS & WORK SCHEDULES ENDPOINTS
   ========================================================= */
export async function fetchUnitList({ search, category, page = 1, limit = 100 } = {}) {
  return apiRequest('/units', {
    method: 'GET',
    params: { search, category, page, limit },
    auth: true,
  });
}

export async function createWorkUnit(payload) {
  return apiRequest('/units', {
    method: 'POST',
    body: payload,
    auth: true,
  });
}

export async function updateWorkUnit(id, payload) {
  return apiRequest(`/units/${id}`, {
    method: 'PUT',
    body: payload,
    auth: true,
  });
}

export async function deleteWorkUnit(id) {
  return apiRequest(`/units/${id}`, {
    method: 'DELETE',
    auth: true,
  });
}

/* =========================================================
   GEOFENCE / TITIK LOKASI ENDPOINTS
   ========================================================= */
export async function fetchGeofenceConfig() {
  return apiRequest('/geofence', {
    method: 'GET',
    auth: true,
  });
}

export async function updateGeofenceConfig(payload) {
  return apiRequest('/geofence', {
    method: 'PUT',
    body: payload,
    auth: true,
  });
}

export async function resetGeofenceConfig() {
  return apiRequest('/geofence/reset', {
    method: 'POST',
    auth: true,
  });
}

/* =========================================================
   REPORTS & EXPORT ENDPOINTS
   ========================================================= */
export async function fetchAttendanceReport({ period, start_date, end_date, unit, status, search, page, limit, all } = {}) {
  return apiRequest('/reports/attendance', {
    method: 'GET',
    params: { period, start_date, end_date, unit, status, search, page, limit, all },
    auth: true,
  });
}

export async function fetchAttendanceReportCsv({ period, start_date, end_date, unit, status, search } = {}) {
  return apiRequest('/reports/attendance/export.csv', {
    method: 'GET',
    params: { period, start_date, end_date, unit, status, search },
    auth: true,
    responseType: 'text',
  });
}
