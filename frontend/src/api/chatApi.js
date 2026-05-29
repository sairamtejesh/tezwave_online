import apiClient from "./client";

export async function askAi(payload) {
  const response = await apiClient.post("/api/chat/ask/", payload);
  return response.data;
}

export async function getChatSessions(archived = false) {
  const response = await apiClient.get(
    `/api/chat/sessions/?archived=${archived ? "true" : "false"}`
  );
  return response.data;
}

export async function getChatSessionDetail(sessionId) {
  const response = await apiClient.get(`/api/chat/sessions/${sessionId}/`);
  return response.data;
}

export async function deleteChatSession(sessionId) {
  const response = await apiClient.delete(
    `/api/chat/sessions/${sessionId}/delete/`
  );
  return response.data;
}

export async function renameChatSession(sessionId, title) {
  const response = await apiClient.patch(
    `/api/chat/sessions/${sessionId}/rename/`,
    { title }
  );
  return response.data;
}

export async function archiveChatSession(sessionId, isArchived) {
  const response = await apiClient.patch(
    `/api/chat/sessions/${sessionId}/archive/`,
    { is_archived: isArchived }
  );
  return response.data;
}

export async function updateMessageFeedback(messageId, feedback) {
  const response = await apiClient.post(
    `/api/chat/messages/${messageId}/feedback/`,
    { feedback }
  );
  return response.data;
}

export async function getAiUsageSummary() {
  const response = await apiClient.get("/api/chat/usage-summary/");
  return response.data;
}
