from django.conf import settings
from django.db import models


class VoiceSession(models.Model):
    STATUS_ACTIVE = "active"
    STATUS_ENDED = "ended"

    STATUS_CHOICES = (
        (STATUS_ACTIVE, "Active"),
        (STATUS_ENDED, "Ended"),
    )

    MODE_INTERVIEW = "interview"
    MODE_MEETING = "meeting"
    MODE_GENERAL = "general"

    MODE_CHOICES = (
        (MODE_INTERVIEW, "Interview"),
        (MODE_MEETING, "Meeting"),
        (MODE_GENERAL, "General"),
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="voice_sessions",
    )

    title = models.CharField(max_length=255, blank=True, null=True)
    mode = models.CharField(max_length=30, choices=MODE_CHOICES, default=MODE_INTERVIEW)
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default=STATUS_ACTIVE)

    source_app = models.CharField(
        max_length=100,
        blank=True,
        null=True,
        help_text="Example: google_meet, teams, zoom, manual_test",
    )

    is_deleted = models.BooleanField(default=False)

    started_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(blank=True, null=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "voice_sessions"
        ordering = ["-updated_at", "-started_at"]

    def __str__(self):
        return self.title or f"Voice Session #{self.id}"


class VoiceTranscriptChunk(models.Model):
    SPEAKER_UNKNOWN = "unknown"
    SPEAKER_OTHER = "other"
    SPEAKER_USER = "user"

    SPEAKER_CHOICES = (
        (SPEAKER_UNKNOWN, "Unknown"),
        (SPEAKER_OTHER, "Other Person"),
        (SPEAKER_USER, "User"),
    )

    session = models.ForeignKey(
        VoiceSession,
        on_delete=models.CASCADE,
        related_name="transcript_chunks",
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="voice_transcript_chunks",
    )

    speaker = models.CharField(
        max_length=30,
        choices=SPEAKER_CHOICES,
        default=SPEAKER_OTHER,
    )

    text = models.TextField()

    confidence = models.FloatField(default=0.0)
    started_at_ms = models.PositiveIntegerField(default=0)
    ended_at_ms = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "voice_transcript_chunks"
        ordering = ["created_at"]

    def __str__(self):
        return self.text[:80]


class VoiceAISuggestion(models.Model):
    session = models.ForeignKey(
        VoiceSession,
        on_delete=models.CASCADE,
        related_name="ai_suggestions",
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="voice_ai_suggestions",
    )

    transcript_chunk = models.ForeignKey(
        VoiceTranscriptChunk,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="ai_suggestions",
    )

    question_text = models.TextField()
    suggested_answer = models.TextField()

    ai_provider = models.CharField(max_length=50, blank=True, null=True)
    ai_model = models.CharField(max_length=100, blank=True, null=True)

    is_pinned = models.BooleanField(default=False)
    is_used = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "voice_ai_suggestions"
        ordering = ["-created_at"]

    def __str__(self):
        return self.question_text[:80]