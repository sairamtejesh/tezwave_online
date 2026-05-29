from rest_framework import serializers

from .models import VoiceSession, VoiceTranscriptChunk, VoiceAISuggestion


class VoiceSessionCreateSerializer(serializers.Serializer):
    title = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    mode = serializers.ChoiceField(
        choices=["interview", "meeting", "general"],
        default="interview",
    )
    source_app = serializers.CharField(required=False, allow_blank=True, allow_null=True)


class VoiceSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = VoiceSession
        fields = [
            "id",
            "title",
            "mode",
            "status",
            "source_app",
            "started_at",
            "ended_at",
            "updated_at",
        ]


class LiveTranscriptSerializer(serializers.Serializer):
    session_id = serializers.IntegerField(required=False, allow_null=True)
    text = serializers.CharField(required=True)
    speaker = serializers.ChoiceField(
        choices=["unknown", "other", "user"],
        default="other",
    )
    mode = serializers.ChoiceField(
        choices=["interview", "meeting", "general"],
        default="interview",
    )
    source_app = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    confidence = serializers.FloatField(required=False, default=0.0)
    started_at_ms = serializers.IntegerField(required=False, default=0)
    ended_at_ms = serializers.IntegerField(required=False, default=0)


class VoiceTranscriptChunkSerializer(serializers.ModelSerializer):
    class Meta:
        model = VoiceTranscriptChunk
        fields = [
            "id",
            "speaker",
            "text",
            "confidence",
            "started_at_ms",
            "ended_at_ms",
            "created_at",
        ]


class VoiceAISuggestionSerializer(serializers.ModelSerializer):
    class Meta:
        model = VoiceAISuggestion
        fields = [
            "id",
            "question_text",
            "suggested_answer",
            "ai_provider",
            "ai_model",
            "is_pinned",
            "is_used",
            "created_at",
        ]


class VoiceSessionDetailSerializer(serializers.ModelSerializer):
    transcript_chunks = VoiceTranscriptChunkSerializer(many=True, read_only=True)
    ai_suggestions = VoiceAISuggestionSerializer(many=True, read_only=True)

    class Meta:
        model = VoiceSession
        fields = [
            "id",
            "title",
            "mode",
            "status",
            "source_app",
            "transcript_chunks",
            "ai_suggestions",
            "started_at",
            "ended_at",
            "updated_at",
        ]


class AudioTranscriptionSerializer(serializers.Serializer):
    audio = serializers.FileField(required=True)
    source_app = serializers.CharField(required=False, allow_blank=True, allow_null=True)