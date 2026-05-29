import axios from "axios";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "https://api.tezwave.online";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("crack_ai_token");

  if (token) {
    config.headers.Authorization = `Token ${token}`;
  }

  return config;
});

export default apiClient;
