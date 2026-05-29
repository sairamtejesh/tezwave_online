import apiClient from "./client";

export async function sendOtp(payload) {
  const response = await apiClient.post("/api/otp/send/", payload);
  return response.data;
}

export async function verifyOtp(payload) {
  const response = await apiClient.post("/api/otp/verify/", payload);
  return response.data;
}

export async function signup(payload) {
  const response = await apiClient.post("/api/auth/signup/", payload);
  return response.data;
}

export async function login(payload) {
  const response = await apiClient.post("/api/auth/login/", payload);
  return response.data;
}

export async function logout() {
  const response = await apiClient.post("/api/auth/logout/");
  return response.data;
}

export async function getMe() {
  const response = await apiClient.get("/api/auth/me/");
  return response.data;
}

export async function forgotPassword(payload) {
  const response = await apiClient.post("/api/auth/forgot-password/", payload);
  return response.data;
}

export async function resetPassword(payload) {
  const response = await apiClient.post("/api/auth/reset-password/", payload);
  return response.data;
}
