from django.conf import settings


def _clean_transcript(text: str) -> str:
    return " ".join((text or "").strip().split())


def _looks_unclear(transcript_text: str) -> bool:
    text = _clean_transcript(transcript_text).lower()

    if not text:
        return True

    unclear_words = {
        "recipeace",
        "stps",
        "quotations",
        "hmm",
        "um",
        "uh",
    }

    # Very tiny single-word inputs are often bad speech recognition output.
    if len(text.split()) <= 1 and len(text) < 8:
        return True

    return text in unclear_words


def build_live_answer_prompt(transcript_text: str, mode: str = "interview") -> list:
    transcript_text = _clean_transcript(transcript_text)

    if mode == "interview":
        system_prompt = (
            "You are TEZWAVE, a real-time mock interview practice assistant. "
            "The user is practicing interview answers. "
            "Given the interviewer's question, generate a short answer the user can say out loud immediately. "
            "Keep it natural, confident, and practical. "
            "Use simple words. "
            "Do not mention that you are an AI. "
            "Do not use markdown headings. "
            "Do not give long explanations. "
            "Answer in 3 to 5 sentences maximum. "
            "For technical questions, use this pattern: direct definition, practical example, confident closing line. "
            "If the transcript looks unclear or incomplete, politely ask to repeat the question in one short sentence."
        )

        user_prompt = (
            "Interviewer's spoken question:\n"
            f"{transcript_text}\n\n"
            "Generate the answer I can say now."
        )

    elif mode == "meeting":
        system_prompt = (
            "You are TEZWAVE, a real-time meeting response assistant. "
            "Suggest a concise professional response the user can say out loud. "
            "Keep it under 4 sentences. "
            "Be calm, clear, and practical. "
            "No markdown headings."
        )

        user_prompt = (
            "Meeting question or discussion:\n"
            f"{transcript_text}\n\n"
            "Suggest a response."
        )

    else:
        system_prompt = (
            "You are TEZWAVE. Give a concise spoken answer. "
            "Keep it short, natural, and useful. "
            "No markdown headings."
        )

        user_prompt = transcript_text

    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]


def generate_mock_suggestion(transcript_text: str, mode: str = "interview") -> dict:
    transcript_text = _clean_transcript(transcript_text)

    if _looks_unclear(transcript_text):
        answer = "I didn’t catch the question clearly. Could you please repeat it once?"
    elif mode == "interview":
        answer = (
            "I would explain it clearly by first defining the concept, then giving a practical example. "
            "For example, I would connect it to a real project or system I have worked on. "
            "That way, the answer stays simple, structured, and easy to understand."
        )
    elif mode == "meeting":
        answer = (
            "That makes sense. I think the best next step is to confirm the priority, assign an owner, "
            "and move forward with a clear action plan."
        )
    else:
        answer = "I would keep the response clear, practical, and focused on the main point."

    return {
        "answer": answer,
        "provider": "mock",
        "model": "mock-live-answer-v2",
    }


def generate_groq_suggestion(transcript_text: str, mode: str = "interview") -> dict:
    from groq import Groq

    transcript_text = _clean_transcript(transcript_text)

    if _looks_unclear(transcript_text):
      return {
          "answer": "I didn’t catch the question clearly. Could you please repeat it once?",
          "provider": "groq",
          "model": getattr(settings, "AI_MODEL", "llama-3.1-8b-instant"),
      }

    api_key = getattr(settings, "GROQ_API_KEY", "")

    if not api_key:
        raise ValueError("GROQ_API_KEY is missing.")

    model = getattr(settings, "AI_MODEL", "llama-3.1-8b-instant")

    client = Groq(api_key=api_key)

    completion = client.chat.completions.create(
        model=model,
        messages=build_live_answer_prompt(transcript_text, mode),
        temperature=0.25,
        max_tokens=120,
    )

    answer = completion.choices[0].message.content.strip()

    return {
        "answer": answer,
        "provider": "groq",
        "model": model,
    }


def generate_live_suggestion(transcript_text: str, mode: str = "interview") -> dict:
    transcript_text = _clean_transcript(transcript_text)

    if not transcript_text:
        return generate_mock_suggestion(transcript_text, mode)

    provider = getattr(settings, "AI_PROVIDER", "mock")

    if provider == "groq":
        return generate_groq_suggestion(transcript_text, mode)

    return generate_mock_suggestion(transcript_text, mode)


import os
import tempfile

from django.conf import settings


def transcribe_audio_with_groq(uploaded_file) -> dict:
    from groq import Groq

    api_key = getattr(settings, "GROQ_API_KEY", "")

    if not api_key:
        raise ValueError("GROQ_API_KEY is missing.")

    model = getattr(settings, "STT_MODEL", "whisper-large-v3-turbo")
    language = getattr(settings, "STT_LANGUAGE", "en")

    original_name = getattr(uploaded_file, "name", "audio.webm")
    _, ext = os.path.splitext(original_name)

    if not ext:
        ext = ".webm"

    temp_path = None

    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as temp_file:
            temp_path = temp_file.name

            for chunk in uploaded_file.chunks():
                temp_file.write(chunk)

        with open(temp_path, "rb") as audio_file:
            transcription = Groq(api_key=api_key).audio.transcriptions.create(
                file=(original_name, audio_file.read()),
                model=model,
                language=language,
                response_format="json",
                temperature=0.0,
                prompt=(
    "This is a mock technical interview or meeting conversation. "
    "Transcribe technical terms clearly and literally. "
    "Important terms include: REST API, APIs, HTTP, HTTPS, JSON, Django, React, "
    "JavaScript, Python, database, PostgreSQL, Redis, AWS, system design, "
    "high level design, low level design, backend, frontend, authentication, "
    "authorization, caching, load balancer, microservices. "
    "If the speaker says 'REST API', transcribe it exactly as REST API, not recipe."
),
            )

        text = getattr(transcription, "text", "") or ""

        return {
            "text": " ".join(text.strip().split()),
            "provider": "groq",
            "model": model,
            "language": language,
        }

    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)


def transcribe_audio_file(uploaded_file) -> dict:
    provider = getattr(settings, "STT_PROVIDER", "groq")

    if provider == "groq":
        return transcribe_audio_with_groq(uploaded_file)

    raise ValueError(f"Unsupported STT_PROVIDER: {provider}")
