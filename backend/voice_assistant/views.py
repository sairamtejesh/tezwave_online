import time
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from .models import VoiceSession, VoiceTranscriptChunk, VoiceAISuggestion
from .serializers import (
    VoiceSessionCreateSerializer,
    VoiceSessionSerializer,
    LiveTranscriptSerializer,
    VoiceSessionDetailSerializer,
    VoiceAISuggestionSerializer,
    AudioTranscriptionSerializer,
)

from .services import generate_live_suggestion, transcribe_audio_file
from ai_chat.utils import get_user_active_subscription

FREE_VOICE_TRIAL_LIMIT = 10


def get_voice_access_summary(user):
    subscription = get_user_active_subscription(user)
    used_count = VoiceAISuggestion.objects.filter(user=user).count()
    remaining_trial = max(FREE_VOICE_TRIAL_LIMIT - used_count, 0)
    has_subscription = bool(subscription)

    return {
        "allowed": has_subscription or used_count < FREE_VOICE_TRIAL_LIMIT,
        "has_subscription": has_subscription,
        "plan_name": subscription.plan.name if subscription else "Voice Trial",
        "plan_type": subscription.plan.plan_type if subscription else "trial",
        "used_count": used_count,
        "trial_limit": FREE_VOICE_TRIAL_LIMIT,
        "remaining_trial": remaining_trial,
        "is_trial": not has_subscription,
        "message": (
            "Voice access available."
            if has_subscription or used_count < FREE_VOICE_TRIAL_LIMIT
            else "Your 10 free voice questions are finished. Upgrade to Pro or Premium to continue."
        ),
    }


def deny_voice_access_response(access):
    return Response(
        {
            "success": False,
            "message": access["message"],
            "data": {
                "voice_access": access,
            },
        },
        status=status.HTTP_402_PAYMENT_REQUIRED,
    )


class VoiceAccessStatusAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        access = get_voice_access_summary(request.user)

        return Response(
            {
                "success": True,
                "message": "Voice access status fetched successfully.",
                "data": {
                    "voice_access": access,
                },
            },
            status=status.HTTP_200_OK,
        )

class VoiceSessionStartAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        access = get_voice_access_summary(request.user)

        if not access["allowed"]:
            return deny_voice_access_response(access)

        serializer = VoiceSessionCreateSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Voice session start failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        title = serializer.validated_data.get("title")
        mode = serializer.validated_data.get("mode") or VoiceSession.MODE_INTERVIEW
        source_app = serializer.validated_data.get("source_app")

        session = VoiceSession.objects.create(
            user=request.user,
            title=title or "Live Voice Session",
            mode=mode,
            source_app=source_app or "manual_test",
            status=VoiceSession.STATUS_ACTIVE,
        )

        return Response(
            {
                "success": True,
                "message": "Voice session started successfully.",
                "data": {
                    "session": VoiceSessionSerializer(session).data,
                },
            },
            status=status.HTTP_201_CREATED,
        )

class VoiceLiveAnswerAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        access = get_voice_access_summary(request.user)

        if not access["allowed"]:
            return deny_voice_access_response(access)

        serializer = LiveTranscriptSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Live answer failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = request.user
        session_id = serializer.validated_data.get("session_id")
        text = serializer.validated_data["text"].strip()
        speaker = serializer.validated_data.get("speaker") or VoiceTranscriptChunk.SPEAKER_OTHER
        mode = serializer.validated_data.get("mode") or VoiceSession.MODE_INTERVIEW
        source_app = serializer.validated_data.get("source_app") or "manual_test"
        confidence = serializer.validated_data.get("confidence", 0.0)
        started_at_ms = serializer.validated_data.get("started_at_ms", 0)
        ended_at_ms = serializer.validated_data.get("ended_at_ms", 0)

        if not text:
            return Response(
                {
                    "success": False,
                    "message": "Transcript text cannot be empty.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if session_id:
            session = VoiceSession.objects.filter(
                id=session_id,
                user=user,
                status=VoiceSession.STATUS_ACTIVE,
                is_deleted=False,
            ).first()

            if not session:
                return Response(
                    {
                        "success": False,
                        "message": "Active voice session not found.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )
        else:
            session = VoiceSession.objects.create(
                user=user,
                title=text[:80],
                mode=mode,
                source_app=source_app,
                status=VoiceSession.STATUS_ACTIVE,
            )

        transcript_chunk = VoiceTranscriptChunk.objects.create(
            session=session,
            user=user,
            speaker=speaker,
            text=text,
            confidence=confidence,
            started_at_ms=started_at_ms,
            ended_at_ms=ended_at_ms,
        )

        try:
            started_time = time.time()

            print("VOICE_AI_DEBUG: ------------------------------")
            print("VOICE_AI_DEBUG: user_id =", user.id)
            print("VOICE_AI_DEBUG: user_email =", user.email)
            print("VOICE_AI_DEBUG: session_id =", session.id)
            print("VOICE_AI_DEBUG: transcript =", text)
            print("VOICE_AI_DEBUG: mode =", session.mode or mode)
            print("VOICE_AI_DEBUG: source_app =", source_app)

            ai_result = generate_live_suggestion(
                transcript_text=text,
                mode=session.mode or mode,
            )

            elapsed_ms = round((time.time() - started_time) * 1000, 2)

            print("VOICE_AI_DEBUG: provider =", ai_result.get("provider"))
            print("VOICE_AI_DEBUG: model =", ai_result.get("model"))
            print("VOICE_AI_DEBUG: elapsed_ms =", elapsed_ms)
            print("VOICE_AI_DEBUG: answer_preview =", ai_result.get("answer", "")[:180])
            print("VOICE_AI_DEBUG: ------------------------------")

            suggestion = VoiceAISuggestion.objects.create(
                session=session,
                user=user,
                transcript_chunk=transcript_chunk,
                question_text=text,
                suggested_answer=ai_result["answer"],
                ai_provider=ai_result["provider"],
                ai_model=ai_result["model"],
            )

            session.updated_at = timezone.now()
            session.save(update_fields=["updated_at"])
            next_access = get_voice_access_summary(user)

            return Response(
                {
                    "success": True,
                    "message": "Live answer generated successfully.",
                    "data": {
                        "session": VoiceSessionSerializer(session).data,
                        "transcript_chunk": {
                            "id": transcript_chunk.id,
                            "speaker": transcript_chunk.speaker,
                            "text": transcript_chunk.text,
                            "confidence": transcript_chunk.confidence,
                            "started_at_ms": transcript_chunk.started_at_ms,
                            "ended_at_ms": transcript_chunk.ended_at_ms,
                            "created_at": transcript_chunk.created_at,
                        },
                        "suggestion": VoiceAISuggestionSerializer(suggestion).data,
                        "debug": {
                            "provider": ai_result.get("provider"),
                            "model": ai_result.get("model"),
                            "elapsed_ms": elapsed_ms,
                        },
                        "voice_access": next_access,
                    },
                },
                status=status.HTTP_200_OK,
            )

        except Exception as exc:
            elapsed_ms = round((time.time() - started_time) * 1000, 2) if "started_time" in locals() else 0

            print("VOICE_AI_ERROR: ------------------------------")
            print("VOICE_AI_ERROR: user_id =", user.id)
            print("VOICE_AI_ERROR: session_id =", session.id)
            print("VOICE_AI_ERROR: transcript =", text)
            print("VOICE_AI_ERROR: elapsed_ms =", elapsed_ms)
            print("VOICE_AI_ERROR: error =", str(exc))
            print("VOICE_AI_ERROR: ------------------------------")

            return Response(
                {
                    "success": False,
                    "message": "Live answer generation failed.",
                    "error": str(exc),
                    "debug": {
                        "elapsed_ms": elapsed_ms,
                    },
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

class VoiceSessionListAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        sessions = VoiceSession.objects.filter(
            user=request.user,
            is_deleted=False,
        ).order_by("-updated_at", "-started_at")

        return Response(
            {
                "success": True,
                "message": "Voice sessions fetched successfully.",
                "data": {
                    "sessions": VoiceSessionSerializer(sessions, many=True).data,
                },
            },
            status=status.HTTP_200_OK,
        )


class VoiceSessionDetailAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, session_id):
        session = (
            VoiceSession.objects.filter(
                id=session_id,
                user=request.user,
                is_deleted=False,
            )
            .prefetch_related("transcript_chunks", "ai_suggestions")
            .first()
        )

        if not session:
            return Response(
                {
                    "success": False,
                    "message": "Voice session not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(
            {
                "success": True,
                "message": "Voice session fetched successfully.",
                "data": {
                    "session": VoiceSessionDetailSerializer(session).data,
                },
            },
            status=status.HTTP_200_OK,
        )


class VoiceSessionEndAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, session_id):
        session = VoiceSession.objects.filter(
            id=session_id,
            user=request.user,
            is_deleted=False,
        ).first()

        if not session:
            return Response(
                {
                    "success": False,
                    "message": "Voice session not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        session.status = VoiceSession.STATUS_ENDED
        session.ended_at = timezone.now()
        session.save(update_fields=["status", "ended_at", "updated_at"])

        return Response(
            {
                "success": True,
                "message": "Voice session ended successfully.",
                "data": {
                    "session": VoiceSessionSerializer(session).data,
                },
            },
            status=status.HTTP_200_OK,
        )


class VoiceSessionDeleteAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, session_id):
        session = VoiceSession.objects.filter(
            id=session_id,
            user=request.user,
            is_deleted=False,
        ).first()

        if not session:
            return Response(
                {
                    "success": False,
                    "message": "Voice session not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        session.is_deleted = True
        session.save(update_fields=["is_deleted", "updated_at"])

        return Response(
            {
                "success": True,
                "message": "Voice session deleted successfully.",
            },
            status=status.HTTP_200_OK,
        )
    
class VoiceAudioTranscriptionAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        access = get_voice_access_summary(request.user)

        if not access["allowed"]:
            return deny_voice_access_response(access)

        serializer = AudioTranscriptionSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Audio transcription failed.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        audio_file = serializer.validated_data["audio"]
        source_app = serializer.validated_data.get("source_app") or "desktop_audio"

        try:
            started_time = time.time()

            print("VOICE_STT_DEBUG: ------------------------------")
            print("VOICE_STT_DEBUG: user_id =", request.user.id)
            print("VOICE_STT_DEBUG: user_email =", request.user.email)
            print("VOICE_STT_DEBUG: filename =", audio_file.name)
            print("VOICE_STT_DEBUG: size =", audio_file.size)
            print("VOICE_STT_DEBUG: source_app =", source_app)

            result = transcribe_audio_file(audio_file)

            elapsed_ms = round((time.time() - started_time) * 1000, 2)

            print("VOICE_STT_DEBUG: provider =", result.get("provider"))
            print("VOICE_STT_DEBUG: model =", result.get("model"))
            print("VOICE_STT_DEBUG: language =", result.get("language"))
            print("VOICE_STT_DEBUG: transcript =", result.get("text"))
            print("VOICE_STT_DEBUG: elapsed_ms =", elapsed_ms)
            print("VOICE_STT_DEBUG: ------------------------------")

            return Response(
                {
                    "success": True,
                    "message": "Audio transcribed successfully.",
                    "data": {
                        "text": result.get("text", ""),
                        "provider": result.get("provider"),
                        "model": result.get("model"),
                        "language": result.get("language"),
                        "source_app": source_app,
                        "elapsed_ms": elapsed_ms,
                    },
                },
                status=status.HTTP_200_OK,
            )

        except Exception as exc:
            elapsed_ms = round((time.time() - started_time) * 1000, 2) if "started_time" in locals() else 0

            print("VOICE_STT_ERROR: ------------------------------")
            print("VOICE_STT_ERROR: user_id =", request.user.id)
            print("VOICE_STT_ERROR: filename =", getattr(audio_file, "name", None))
            print("VOICE_STT_ERROR: elapsed_ms =", elapsed_ms)
            print("VOICE_STT_ERROR: error =", str(exc))
            print("VOICE_STT_ERROR: ------------------------------")

            return Response(
                {
                    "success": False,
                    "message": "Audio transcription failed.",
                    "error": str(exc),
                    "debug": {
                        "elapsed_ms": elapsed_ms,
                    },
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
