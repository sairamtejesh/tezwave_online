from django.urls import path

from .views import (
    VoiceAccessStatusAPIView,
    VoiceSessionStartAPIView,
    VoiceLiveAnswerAPIView,
    VoiceAudioTranscriptionAPIView,
    VoiceSessionListAPIView,
    VoiceSessionDetailAPIView,
    VoiceSessionEndAPIView,
    VoiceSessionDeleteAPIView,
)

urlpatterns = [
    path("access-status/", VoiceAccessStatusAPIView.as_view(), name="voice-access-status"),
    path("sessions/start/", VoiceSessionStartAPIView.as_view(), name="voice-session-start"),
    path("live-answer/", VoiceLiveAnswerAPIView.as_view(), name="voice-live-answer"),
    path("transcribe-audio/", VoiceAudioTranscriptionAPIView.as_view(), name="voice-transcribe-audio"),

    path("sessions/", VoiceSessionListAPIView.as_view(), name="voice-session-list"),
    path("sessions/<int:session_id>/", VoiceSessionDetailAPIView.as_view(), name="voice-session-detail"),
    path("sessions/<int:session_id>/end/", VoiceSessionEndAPIView.as_view(), name="voice-session-end"),
    path("sessions/<int:session_id>/delete/", VoiceSessionDeleteAPIView.as_view(), name="voice-session-delete"),
]
