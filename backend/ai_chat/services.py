from django.conf import settings


def _clean_question(text: str) -> str:
    return " ".join((text or "").strip().split())


def _is_greeting(text: str) -> bool:
    return _clean_question(text).lower() in {
        "hi",
        "hii",
        "hello",
        "hey",
        "good morning",
        "good afternoon",
        "good evening",
    }


def build_chat_prompt(question: str, mode: str = "general", history=None) -> list:
    question = _clean_question(question)
    history = history or []

    base_rules = (
        "You are TEZWAVE, a professional AI interview preparation assistant. "
        "Answer the user's exact question. Do not ignore it. "
        "Do not reuse a generic template. "
        "If the user asks a factual, technical, coding, career, or explanation question, answer it directly. "
        "If the user asks for an interview answer, give a polished answer they can say out loud. "
        "If the user only greets you, greet them briefly and ask what they want to practice. "
        "Use clear formatting, but avoid unnecessary long introductions."
    )

    if mode == "interview":
        system_prompt = (
            base_rules
            + " For interview practice, prefer this structure when useful: direct answer, key points, short example, and a confident closing line. "
            "For simple greetings or casual messages, do not create a sample interview answer."
        )
    else:
        system_prompt = (
            base_rules
            + " Keep the response useful, accurate, and concise unless the user asks for detail."
        )

    messages = [{"role": "system", "content": system_prompt}]

    for item in history[-8:]:
        role = item.get("role")
        content = _clean_question(item.get("content", ""))

        if role not in {"user", "assistant"} or not content:
            continue

        messages.append({"role": role, "content": content[:2000]})

    messages.append({"role": "user", "content": question})
    return messages


def generate_mock_answer(question: str, mode: str = "general") -> dict:
    question = _clean_question(question)

    if not question:
        answer = "Please type your question, and I’ll help you with a clear answer."
    elif _is_greeting(question):
        answer = "Hi! Tell me the interview question or topic you want to practice."
    elif mode == "interview":
        answer = (
            f"Here is a focused answer for: {question}\n\n"
            "Start with the direct point, then support it with one practical example from your experience. "
            "If you share the exact role or your project details, I can turn this into a stronger, personalized interview answer."
        )
    else:
        answer = (
            f"{question}\n\n"
            "I can help with this. Please add a little more context if you want a more specific answer."
        )

    prompt_tokens = max(1, len(question.split()))
    completion_tokens = max(1, len(answer.split()))

    return {
        "answer": answer,
        "provider": "mock",
        "model": "mock-chat-answer-v2",
        "prompt_tokens": prompt_tokens,
        "completion_tokens": completion_tokens,
        "total_tokens": prompt_tokens + completion_tokens,
    }


def generate_groq_answer(question: str, mode: str = "general", history=None) -> dict:
    from groq import Groq

    question = _clean_question(question)

    if not question:
        return generate_mock_answer(question, mode)

    api_key = getattr(settings, "GROQ_API_KEY", "")

    if not api_key:
        raise ValueError("GROQ_API_KEY is missing.")

    model = getattr(settings, "AI_MODEL", "llama-3.3-70b-versatile")
    client = Groq(api_key=api_key)

    completion = client.chat.completions.create(
        model=model,
        messages=build_chat_prompt(question, mode, history),
        temperature=0.35,
        max_tokens=700,
    )

    answer = completion.choices[0].message.content.strip()
    usage = getattr(completion, "usage", None)

    prompt_tokens = int(getattr(usage, "prompt_tokens", 0) or 0)
    completion_tokens = int(getattr(usage, "completion_tokens", 0) or 0)
    total_tokens = int(getattr(usage, "total_tokens", 0) or 0)

    if not total_tokens:
        prompt_tokens = max(1, len(question.split()))
        completion_tokens = max(1, len(answer.split()))
        total_tokens = prompt_tokens + completion_tokens

    return {
        "answer": answer,
        "provider": "groq",
        "model": model,
        "prompt_tokens": prompt_tokens,
        "completion_tokens": completion_tokens,
        "total_tokens": total_tokens,
    }


def generate_ai_answer(question: str, mode: str = "general", history=None) -> dict:
    question = _clean_question(question)

    if not question:
        return generate_mock_answer(question=question, mode=mode)

    provider = getattr(settings, "AI_PROVIDER", "mock").lower()

    if provider == "groq":
        return generate_groq_answer(question=question, mode=mode, history=history)

    return generate_mock_answer(question=question, mode=mode)
