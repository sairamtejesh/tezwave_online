import apiClient from "./client";

export async function getPaymentConfig() {
  const response = await apiClient.get("/api/payments/config/");
  return response.data;
}

export async function createPaymentOrder(payload) {
  const response = await apiClient.post("/api/payments/create-order/", payload);
  return response.data;
}

export async function verifyPayment(payload) {
  const response = await apiClient.post("/api/payments/verify/", payload);
  return response.data;
}

export async function syncPayment(payload) {
  const response = await apiClient.post("/api/payments/sync/", payload);
  return response.data;
}

export async function getPaymentHistory() {
  const response = await apiClient.get("/api/payments/history/");
  return response.data;
}
