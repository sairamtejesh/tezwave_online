from django.urls import path

from .views import (
    AskAIAPIView,
    ChatSessionListAPIView,
    ChatSessionDetailAPIView,
    ChatSessionDeleteAPIView,
    ChatMessageFeedbackAPIView,
    ChatSessionRenameAPIView,
    ChatSessionArchiveAPIView,
    AIUsageSummaryAPIView,
)

urlpatterns = [
    path("ask/", AskAIAPIView.as_view(), name="ask-ai"),

    path("sessions/", ChatSessionListAPIView.as_view(), name="chat-sessions"),
    path("sessions/<int:session_id>/", ChatSessionDetailAPIView.as_view(), name="chat-session-detail"),
    path("sessions/<int:session_id>/delete/", ChatSessionDeleteAPIView.as_view(), name="chat-session-delete"),
    path("sessions/<int:session_id>/rename/", ChatSessionRenameAPIView.as_view(), name="chat-session-rename"),
    path("sessions/<int:session_id>/archive/", ChatSessionArchiveAPIView.as_view(), name="chat-session-archive"),

    path("messages/<int:message_id>/feedback/", ChatMessageFeedbackAPIView.as_view(), name="chat-message-feedback"),

    path("usage-summary/", AIUsageSummaryAPIView.as_view(), name="ai-usage-summary"),
]