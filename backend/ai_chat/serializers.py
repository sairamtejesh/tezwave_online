from rest_framework import serializers

from .models import ChatSession, ChatMessage


class AskAIRequestSerializer(serializers.Serializer):
    session_id = serializers.IntegerField(required=False, allow_null=True)
    question = serializers.CharField(required=True)
    mode = serializers.CharField(required=False, default="general")


class ChatMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChatMessage
        fields = [
            "id",
            "role",
            "content",
            "ai_provider",
            "ai_model",
            "prompt_tokens",
            "completion_tokens",
            "total_tokens",
            "feedback",
            "created_at",
        ]


class ChatSessionSerializer(serializers.ModelSerializer):
    messages_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = ChatSession
        fields = [
            "id",
            "title",
            "is_archived",
            "is_deleted",
            "messages_count",
            "created_at",
            "updated_at",
        ]


class ChatSessionDetailSerializer(serializers.ModelSerializer):
    messages = ChatMessageSerializer(many=True, read_only=True)

    class Meta:
        model = ChatSession
        fields = [
            "id",
            "title",
            "is_archived",
            "is_deleted",
            "messages",
            "created_at",
            "updated_at",
        ]

class MessageFeedbackSerializer(serializers.Serializer):
    feedback = serializers.ChoiceField(
        choices=["like", "dislike", "none"],
        required=True,
    )


class ChatSessionRenameSerializer(serializers.Serializer):
    title = serializers.CharField(required=True, max_length=255)

    def validate_title(self, value):
        title = value.strip()

        if not title:
            raise serializers.ValidationError("Title cannot be empty.")

        return title


class ChatSessionArchiveSerializer(serializers.Serializer):
    is_archived = serializers.BooleanField(required=True)


class AIUsageSummarySerializer(serializers.Serializer):
    plan_name = serializers.CharField()
    plan_type = serializers.CharField()

    daily_count = serializers.IntegerField()
    daily_limit = serializers.IntegerField()
    remaining_daily = serializers.IntegerField()

    monthly_count = serializers.IntegerField()
    monthly_limit = serializers.IntegerField()
    remaining_monthly = serializers.IntegerField()

    is_daily_limit_reached = serializers.BooleanField()
    is_monthly_limit_reached = serializers.BooleanField()
    should_show_upgrade_warning = serializers.BooleanField()