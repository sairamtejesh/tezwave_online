import apiClient from "./client";

export async function getVoiceAccessStatus() {
  const response = await apiClient.get("/api/voice/access-status/");
  return response.data;
}

export async function startVoiceSession(payload) {
  const response = await apiClient.post("/api/voice/sessions/start/", payload);
  return response.data;
}

export async function sendLiveAnswer(payload) {
  const response = await apiClient.post("/api/voice/live-answer/", payload);
  return response.data;
}

export async function transcribeAudio({ audioBlob, filename = "audio.webm", sourceApp = "desktop_audio" }) {
  const formData = new FormData();

  formData.append("audio", audioBlob, filename);
  formData.append("source_app", sourceApp);

  const response = await apiClient.post("/api/voice/transcribe-audio/", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return response.data;
}

export async function getVoiceSessions() {
  const response = await apiClient.get("/api/voice/sessions/");
  return response.data;
}

export async function getVoiceSessionDetail(sessionId) {
  const response = await apiClient.get(`/api/voice/sessions/${sessionId}/`);
  return response.data;
}

export async function endVoiceSession(sessionId) {
  const response = await apiClient.post(`/api/voice/sessions/${sessionId}/end/`, {});
  return response.data;
}

export async function deleteVoiceSession(sessionId) {
  const response = await apiClient.delete(`/api/voice/sessions/${sessionId}/delete/`);
  return response.data;
}
