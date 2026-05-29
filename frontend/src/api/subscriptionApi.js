import apiClient from "./client";

export async function getSubscriptionPlans() {
  const response = await apiClient.get("/api/subscriptions/plans/");
  return response.data;
}

export async function getMySubscription() {
  const response = await apiClient.get("/api/subscriptions/my-subscription/");
  return response.data;
}
