// client/src/api.js
import axios from 'axios';

const BASE_URL = 'http://localhost:4000/api';

// --- token helpers (localStorage) ---
export function getToken() {
  return localStorage.getItem('token');
}
export function saveToken(token) {
  localStorage.setItem('token', token);
  setAuthHeader(token);
}
export function clearToken() {
  localStorage.removeItem('token');
  setAuthHeader(null);
}

// --- axios instance ---
const api = axios.create({
  baseURL: BASE_URL,
  // you can set other defaults here (timeout, headers, etc.)
});

// attach token to every request if present
export function setAuthHeader(token) {
  if (token) {
    api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common['Authorization'];
  }
}

// initialize header from existing token on load
setAuthHeader(getToken());

// --- auth endpoints ---
export const login = async (username, password) => {
  const res = await api.post('/auth/login', { username, password });
  // expected response: { token, role, studentId }
  if (res.data && res.data.token) {
    saveToken(res.data.token);
  }
  return res.data;
};

export const logout = () => {
  clearToken();
};

// optional: whoami
export const me = () => api.get('/me');

// --- student endpoints (existing) ---
export const getStudents = () => api.get('/students'); // requires staff token
export const getStudentSemesters = (studentId) => api.get(`/student/${studentId}/semesters`);
export const getStudentCredits = (studentId, includeCurrent = false) =>
  api.get(`/student/${studentId}/credits`, { params: { includeCurrent } });
export const addOrUpdateStudent = (data) => api.post('/student', data); // staff only
export const uploadSemesterResults = (data) => api.post('/results/semester', data); // staff only
export const bulkUploadSemesters = (records) => api.post('/results/bulk-semesters', { records });
export const getLedgerEntries = (studentId) => api.get(`/ledgers/${studentId}`);

// admin helpers
export const seedDemo = () => api.post('/admin/seed-demo'); // if protected, must be called by staff token
export const createDemoUsers = () => api.post('/admin/create-demo-users'); // dev only

// --- export the configured axios instance if you need it directly ---
export { api, BASE_URL };
