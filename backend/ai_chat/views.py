from django.db.models import Count
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from .models import ChatSession, ChatMessage, AIUsageLog
from .serializers import (
    AskAIRequestSerializer,
    ChatSessionSerializer,
    ChatSessionDetailSerializer,
    ChatMessageSerializer,
    MessageFeedbackSerializer,
    ChatSessionRenameSerializer,
    ChatSessionArchiveSerializer,
    AIUsageSummarySerializer,
)
from .services import generate_ai_answer
from .utils import check_ai_usage_limit, get_ai_usage_summary


class AskAIAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = AskAIRequestSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Invalid request data.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = request.user
        question = serializer.validated_data["question"].strip()
        session_id = serializer.validated_data.get("session_id")
        mode = serializer.validated_data.get("mode") or "general"

        usage_status = check_ai_usage_limit(user)

        if not usage_status["allowed"]:
            AIUsageLog.objects.create(
                user=user,
                question=question,
                is_success=False,
                error_message=usage_status["message"],
            )

            return Response(
                {
                    "success": False,
                    "message": usage_status["message"],
                    "data": {
                        "daily_count": usage_status["daily_count"],
                        "monthly_count": usage_status["monthly_count"],
                        "daily_limit": usage_status["daily_limit"],
                        "monthly_limit": usage_status["monthly_limit"],
                    },
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        if session_id:
            session = ChatSession.objects.filter(
                id=session_id,
                user=user,
                is_deleted=False,
            ).first()

            if not session:
                return Response(
                    {
                        "success": False,
                        "message": "Chat session not found.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )
        else:
            title = question[:60]
            session = ChatSession.objects.create(
                user=user,
                title=title,
            )

        recent_history = [
            {
                "role": message.role,
                "content": message.content,
            }
            for message in session.messages.filter(
                role__in=[ChatMessage.ROLE_USER, ChatMessage.ROLE_ASSISTANT]
            ).order_by("-created_at")[:8]
        ]
        recent_history.reverse()

        user_message = ChatMessage.objects.create(
            session=session,
            user=user,
            role=ChatMessage.ROLE_USER,
            content=question,
        )

        try:
            ai_result = generate_ai_answer(
                question=question,
                mode=mode,
                history=recent_history,
            )

            assistant_message = ChatMessage.objects.create(
                session=session,
                user=user,
                role=ChatMessage.ROLE_ASSISTANT,
                content=ai_result["answer"],
                ai_provider=ai_result["provider"],
                ai_model=ai_result["model"],
                prompt_tokens=ai_result["prompt_tokens"],
                completion_tokens=ai_result["completion_tokens"],
                total_tokens=ai_result["total_tokens"],
            )

            AIUsageLog.objects.create(
                user=user,
                session=session,
                message=assistant_message,
                question=question,
                ai_provider=ai_result["provider"],
                ai_model=ai_result["model"],
                prompt_tokens=ai_result["prompt_tokens"],
                completion_tokens=ai_result["completion_tokens"],
                total_tokens=ai_result["total_tokens"],
                is_success=True,
            )

            session.save(update_fields=["updated_at"])

            daily_count_after = usage_status["daily_count"] + 1
            monthly_count_after = usage_status["monthly_count"] + 1

            return Response(
                {
                    "success": True,
                    "message": "AI answer generated successfully.",
                    "data": {
                        "session_id": session.id,
                        "question_message_id": user_message.id,
                        "answer_message_id": assistant_message.id,
                        "answer": assistant_message.content,
                        "ai_provider": assistant_message.ai_provider,
                        "ai_model": assistant_message.ai_model,
                        "usage": {
                            "daily_count": daily_count_after,
                            "monthly_count": monthly_count_after,
                            "daily_limit": usage_status["daily_limit"],
                            "monthly_limit": usage_status["monthly_limit"],
                            "remaining_daily": max(
                                usage_status["daily_limit"] - daily_count_after,
                                0,
                            ),
                            "remaining_monthly": max(
                                usage_status["monthly_limit"] - monthly_count_after,
                                0,
                            ),
                        },
                    },
                },
                status=status.HTTP_200_OK,
            )

        except Exception as exc:
            AIUsageLog.objects.create(
                user=user,
                session=session,
                message=user_message,
                question=question,
                is_success=False,
                error_message=str(exc),
            )

            return Response(
                {
                    "success": False,
                    "message": "AI answer generation failed.",
                    "error": str(exc),
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class ChatSessionListAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        archived = request.query_params.get("archived")

        sessions = ChatSession.objects.filter(
            user=request.user,
            is_deleted=False,
        )

        if archived == "true":
            sessions = sessions.filter(is_archived=True)
        elif archived == "false" or archived is None:
            sessions = sessions.filter(is_archived=False)

        sessions = (
            sessions
            .annotate(messages_count=Count("messages"))
            .order_by("-updated_at", "-created_at")
        )

        return Response(
            {
                "success": True,
                "message": "Chat sessions fetched successfully.",
                "data": {
                    "sessions": ChatSessionSerializer(sessions, many=True).data,
                },
            },
            status=status.HTTP_200_OK,
        )


class ChatSessionDetailAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, session_id):
        session = (
            ChatSession.objects.filter(
                id=session_id,
                user=request.user,
                is_deleted=False,
            )
            .prefetch_related("messages")
            .first()
        )

        if not session:
            return Response(
                {
                    "success": False,
                    "message": "Chat session not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(
            {
                "success": True,
                "message": "Chat session fetched successfully.",
                "data": {
                    "session": ChatSessionDetailSerializer(session).data,
                },
            },
            status=status.HTTP_200_OK,
        )


class ChatSessionDeleteAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, session_id):
        session = ChatSession.objects.filter(
            id=session_id,
            user=request.user,
            is_deleted=False,
        ).first()

        if not session:
            return Response(
                {
                    "success": False,
                    "message": "Chat session not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        session.is_deleted = True
        session.save(update_fields=["is_deleted", "updated_at"])

        return Response(
            {
                "success": True,
                "message": "Chat session deleted successfully.",
            },
            status=status.HTTP_200_OK,
        )
    

class ChatMessageFeedbackAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, message_id):
        serializer = MessageFeedbackSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Invalid feedback data.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        feedback = serializer.validated_data["feedback"]

        message = ChatMessage.objects.filter(
            id=message_id,
            user=request.user,
            session__is_deleted=False,
        ).first()

        if not message:
            return Response(
                {
                    "success": False,
                    "message": "Message not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        if message.role != ChatMessage.ROLE_ASSISTANT:
            return Response(
                {
                    "success": False,
                    "message": "Feedback can be added only to AI assistant messages.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        message.feedback = feedback
        message.save(update_fields=["feedback"])

        return Response(
            {
                "success": True,
                "message": "Feedback updated successfully.",
                "data": {
                    "message": ChatMessageSerializer(message).data,
                },
            },
            status=status.HTTP_200_OK,
        )
    

class ChatSessionRenameAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, session_id):
        serializer = ChatSessionRenameSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Invalid rename data.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        session = ChatSession.objects.filter(
            id=session_id,
            user=request.user,
            is_deleted=False,
        ).first()

        if not session:
            return Response(
                {
                    "success": False,
                    "message": "Chat session not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        session.title = serializer.validated_data["title"]
        session.save(update_fields=["title", "updated_at"])

        return Response(
            {
                "success": True,
                "message": "Chat session renamed successfully.",
                "data": {
                    "session": ChatSessionDetailSerializer(session).data,
                },
            },
            status=status.HTTP_200_OK,
        )


class ChatSessionArchiveAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, session_id):
        serializer = ChatSessionArchiveSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "Invalid archive data.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        session = ChatSession.objects.filter(
            id=session_id,
            user=request.user,
            is_deleted=False,
        ).first()

        if not session:
            return Response(
                {
                    "success": False,
                    "message": "Chat session not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        session.is_archived = serializer.validated_data["is_archived"]
        session.save(update_fields=["is_archived", "updated_at"])

        message = (
            "Chat session archived successfully."
            if session.is_archived
            else "Chat session unarchived successfully."
        )

        return Response(
            {
                "success": True,
                "message": message,
                "data": {
                    "session": ChatSessionDetailSerializer(session).data,
                },
            },
            status=status.HTTP_200_OK,
        )
    


class AIUsageSummaryAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        result = get_ai_usage_summary(request.user)

        if not result["has_subscription"]:
            return Response(
                {
                    "success": False,
                    "message": result["message"],
                    "data": {
                        "usage": None,
                    },
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = AIUsageSummarySerializer(result["summary"])

        return Response(
            {
                "success": True,
                "message": result["message"],
                "data": {
                    "usage": serializer.data,
                },
            },
            status=status.HTTP_200_OK,
        )
