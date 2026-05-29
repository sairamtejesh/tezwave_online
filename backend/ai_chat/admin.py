from django.contrib import admin

from .models import ChatSession, ChatMessage, AIUsageLog


class ChatMessageInline(admin.TabularInline):
    model = ChatMessage
    extra = 0
    readonly_fields = (
        "user",
        "role",
        "content",
        "ai_provider",
        "ai_model",
        "prompt_tokens",
        "completion_tokens",
        "total_tokens",
        "feedback",
        "created_at",
    )

    can_delete = False


@admin.register(ChatSession)
class ChatSessionAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "title",
        "is_archived",
        "is_deleted",
        "created_at",
        "updated_at",
    )

    list_filter = (
        "is_archived",
        "is_deleted",
        "created_at",
    )

    search_fields = (
        "user__email",
        "title",
    )

    ordering = ("-updated_at",)
    inlines = [ChatMessageInline]


@admin.register(ChatMessage)
class ChatMessageAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "session",
        "user",
        "role",
        "short_content",
        "feedback",
        "ai_provider",
        "ai_model",
        "total_tokens",
        "created_at",
    )

    list_filter = (
        "role",
        "feedback",
        "ai_provider",
        "created_at",
    )

    search_fields = (
        "user__email",
        "content",
        "session__title",
    )

    ordering = ("-created_at",)

    def short_content(self, obj):
        return obj.content[:80]

    short_content.short_description = "Content"


@admin.register(AIUsageLog)
class AIUsageLogAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "session",
        "ai_provider",
        "ai_model",
        "total_tokens",
        "is_success",
        "created_at",
    )

    list_filter = (
        "is_success",
        "ai_provider",
        "created_at",
    )

    search_fields = (
        "user__email",
        "question",
        "error_message",
    )

    ordering = ("-created_at",)