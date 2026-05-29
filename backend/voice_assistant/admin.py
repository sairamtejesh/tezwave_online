from django.contrib import admin

from .models import VoiceSession, VoiceTranscriptChunk, VoiceAISuggestion


class VoiceTranscriptChunkInline(admin.TabularInline):
    model = VoiceTranscriptChunk
    extra = 0
    readonly_fields = (
        "user",
        "speaker",
        "text",
        "confidence",
        "started_at_ms",
        "ended_at_ms",
        "created_at",
    )
    can_delete = False


class VoiceAISuggestionInline(admin.TabularInline):
    model = VoiceAISuggestion
    extra = 0
    readonly_fields = (
        "user",
        "question_text",
        "suggested_answer",
        "ai_provider",
        "ai_model",
        "is_pinned",
        "is_used",
        "created_at",
    )
    can_delete = False


@admin.register(VoiceSession)
class VoiceSessionAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "title",
        "mode",
        "status",
        "source_app",
        "is_deleted",
        "started_at",
        "ended_at",
        "updated_at",
    )

    list_filter = (
        "mode",
        "status",
        "source_app",
        "is_deleted",
        "started_at",
    )

    search_fields = (
        "user__email",
        "title",
        "source_app",
    )

    ordering = ("-updated_at",)
    inlines = [VoiceTranscriptChunkInline, VoiceAISuggestionInline]


@admin.register(VoiceTranscriptChunk)
class VoiceTranscriptChunkAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "session",
        "user",
        "speaker",
        "short_text",
        "confidence",
        "created_at",
    )

    list_filter = (
        "speaker",
        "created_at",
    )

    search_fields = (
        "user__email",
        "text",
    )

    ordering = ("-created_at",)

    def short_text(self, obj):
        return obj.text[:100]

    short_text.short_description = "Text"


@admin.register(VoiceAISuggestion)
class VoiceAISuggestionAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "session",
        "user",
        "short_question",
        "is_pinned",
        "is_used",
        "ai_provider",
        "ai_model",
        "created_at",
    )

    list_filter = (
        "is_pinned",
        "is_used",
        "ai_provider",
        "created_at",
    )

    search_fields = (
        "user__email",
        "question_text",
        "suggested_answer",
    )

    ordering = ("-created_at",)

    def short_question(self, obj):
        return obj.question_text[:100]

    short_question.short_description = "Question"