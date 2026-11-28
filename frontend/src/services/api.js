import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000/api/v1";

export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || "http://127.0.0.1:5000";

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("safestay_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || "";
    const isAuthBypassRoute =
      url.includes("/auth/login") || url.includes("/verify/scan");
    if (status === 401 && !isAuthBypassRoute) {
      localStorage.removeItem("safestay_token");
      localStorage.removeItem("safestay_user");
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  login: (payload) => api.post("/auth/login", payload).then((r) => r.data),
  me: () => api.get("/auth/me").then((r) => r.data),
};

export const govApi = {
  checkin: (payload) => api.post("/gov/checkin", payload).then((r) => r.data),
};

export const touristApi = {
  getQr: (credentialId, tampered = false) =>
    api
      .get(`/tourist/credential/${encodeURIComponent(credentialId)}/qr`, {
        params: tampered ? { tampered: "true" } : undefined,
      })
      .then((r) => r.data),
  getZones: () => api.get("/zones").then((r) => r.data),
  sendPing: (payload) => api.post("/location/ping", payload).then((r) => r.data),
  triggerSos: (payload) => api.post("/sos/trigger", payload).then((r) => r.data),
  getSosCaptcha: () => api.get("/sos/captcha").then((r) => r.data),
  cancelSos: (incidentId, payload) =>
    api
      .post(`/sos/${encodeURIComponent(incidentId)}/cancel`, payload)
      .then((r) => r.data),
  getIncidents: (params) => api.get("/incidents", { params }).then((r) => r.data),
};

export const verifyApi = {
  scan: (qrPayload, scannerLocation) =>
    api.post("/verify/scan", { qrPayload, scannerLocation }).then((r) => r.data),
  getAudits: (limit = 30) =>
    api.get("/verify/audits", { params: { limit } }).then((r) => r.data),
};

export const policeApi = {
  getIncidents: (params) => api.get("/incidents", { params }).then((r) => r.data),
  resolveIncident: (incidentId, notes) =>
    api
      .patch(`/incidents/${encodeURIComponent(incidentId)}/resolve`, { notes })
      .then((r) => r.data),
  downloadEfirBlob: (incidentId) =>
    api
      .get(`/incidents/${encodeURIComponent(incidentId)}/efir`, {
        responseType: "blob",
      })
      .then((r) => r.data),
};

export default api;
