import { useEffect, useState } from "react";
import { Crown, LockKeyhole, Mic2 } from "lucide-react";

import { getVoiceAccessStatus, sendLiveAnswer } from "../api/voiceApi";

function MiniAssistantPage() {
  const [question, setQuestion] = useState("");
  const [latestQuestion, setLatestQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [sessionId, setSessionId] = useState(null);
  const [mode, setMode] = useState("interview");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [voiceAccess, setVoiceAccess] = useState(null);
  const [accessLoading, setAccessLoading] = useState(true);

  const [privacyModeEnabled, setPrivacyModeEnabled] = useState(false);
  const [miniOpacity, setMiniOpacity] = useState(0.82);

  const isDesktop = Boolean(window.crackDesktop);
  const canUseVoice = Boolean(voiceAccess?.allowed);
  const voiceUsed = Number(voiceAccess?.used_count || 0);
  const voiceLimit = Number(voiceAccess?.trial_limit || 10);
  const voiceUsagePercent = voiceAccess?.has_subscription
    ? 100
    : Math.min(100, Math.round((voiceUsed / voiceLimit) * 100));

  const applySuggestionPayload = (payload) => {
    if (!payload) return;

    setLatestQuestion(payload.question || "");
    setAnswer(payload.answer || "");
    setSessionId(payload.session_id || null);

    if (payload.mode) {
      setMode(payload.mode);
    }
  };

  useEffect(() => {
    async function loadVoiceAccess() {
      try {
        const data = await getVoiceAccessStatus();

        if (data.success) {
          setVoiceAccess(data.data.voice_access);
        }
      } catch (accessError) {
        console.error("Mini voice access load failed:", accessError);
        setError(accessError?.response?.data?.message || "Voice access failed");
      } finally {
        setAccessLoading(false);
      }
    }

    loadVoiceAccess();
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("crack_ai_latest_voice_suggestion");

    if (saved) {
      try {
        applySuggestionPayload(JSON.parse(saved));
      } catch (err) {
        console.error("Mini saved suggestion parse failed:", err);
      }
    }

    const handleStorage = (event) => {
      if (event.key !== "crack_ai_latest_voice_suggestion") return;

      try {
        applySuggestionPayload(JSON.parse(event.newValue));
      } catch (err) {
        console.error("Mini storage suggestion parse failed:", err);
      }
    };

    const handleCustomSuggestion = (event) => {
      applySuggestionPayload(event.detail);
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener("crack-ai-mini-suggestion", handleCustomSuggestion);

    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(
        "crack-ai-mini-suggestion",
        handleCustomSuggestion
      );
    };
  }, []);

  useEffect(() => {
    if (!window.crackDesktop) return;

    async function loadPrivacyStatus() {
      try {
        const result = await window.crackDesktop.getPrivacyStatus();
        setPrivacyModeEnabled(Boolean(result?.enabled));
      } catch (privacyError) {
        console.error("Mini privacy status load failed:", privacyError);
      }
    }

    async function loadMiniOpacity() {
      try {
        const result = await window.crackDesktop.getMiniOpacity();
        setMiniOpacity(Number(result?.opacity || 0.82));
      } catch (opacityError) {
        console.error("Mini opacity load failed:", opacityError);
      }
    }

    const unsubscribePrivacy = window.crackDesktop.onPrivacyStatusChanged?.(
      (payload) => {
        setPrivacyModeEnabled(Boolean(payload?.enabled));
      }
    );

    const unsubscribeOpacity = window.crackDesktop.onMiniOpacityChanged?.(
      (payload) => {
        setMiniOpacity(Number(payload?.opacity || 0.82));
      }
    );

    loadPrivacyStatus();
    loadMiniOpacity();
    window.crackDesktop.bringMiniToFront?.();

    const bringInterval = setInterval(() => {
      window.crackDesktop.bringMiniToFront?.();
    }, 3000);

    return () => {
      clearInterval(bringInterval);

      if (unsubscribePrivacy) unsubscribePrivacy();
      if (unsubscribeOpacity) unsubscribeOpacity();
    };
  }, []);

  const handleAsk = async (event) => {
    event.preventDefault();

    const cleanQuestion = question.trim();

    if (!cleanQuestion) return;
    if (!canUseVoice) {
      setError(
        voiceAccess?.message ||
          "Upgrade to Pro or Premium to continue using Mini."
      );
      return;
    }

    setError("");
    setLoading(true);

    try {
      const data = await sendLiveAnswer({
        session_id: sessionId,
        text: cleanQuestion,
        speaker: "other",
        mode,
        source_app: "mini_window",
        confidence: 1,
        started_at_ms: 0,
        ended_at_ms: 0,
      });

      if (!data.success) {
        setError(data.message || "Answer failed");
        return;
      }

      const nextPayload = {
        question: data.data.suggestion.question_text,
        answer: data.data.suggestion.suggested_answer,
        session_id: data.data.session.id,
        mode,
        source_app: "mini_window",
        created_at: new Date().toISOString(),
      };

      setSessionId(data.data.session.id);
      setLatestQuestion(nextPayload.question);
      setAnswer(nextPayload.answer);
      setQuestion("");
      if (data.data.voice_access) {
        setVoiceAccess(data.data.voice_access);
      }

      localStorage.setItem(
        "crack_ai_latest_voice_suggestion",
        JSON.stringify(nextPayload)
      );

      window.dispatchEvent(
        new CustomEvent("crack-ai-mini-suggestion", {
          detail: nextPayload,
        })
      );
    } catch (err) {
      const nextAccess = err?.response?.data?.data?.voice_access;
      if (nextAccess) setVoiceAccess(nextAccess);
      setError(err?.response?.data?.message || "Answer failed");
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePrivacyMode = async () => {
    if (!window.crackDesktop?.togglePrivacyMode) return;

    try {
      const result = await window.crackDesktop.togglePrivacyMode();
      setPrivacyModeEnabled(Boolean(result?.enabled));
    } catch (privacyError) {
      console.error("Mini privacy toggle failed:", privacyError);
    }
  };

  const handleOpacityChange = async (event) => {
    const value = Number(event.target.value);

    setMiniOpacity(value);

    if (window.crackDesktop?.setMiniOpacity) {
      await window.crackDesktop.setMiniOpacity(value);
    }
  };

  const handleClose = () => {
    if (window.crackDesktop) {
      window.crackDesktop.closeMiniWindow();
    }
  };

  const handleMinimize = () => {
    if (window.crackDesktop) {
      window.crackDesktop.minimizeCurrentWindow();
    }
  };

  const handleOpenMain = () => {
    if (window.crackDesktop) {
      window.crackDesktop.showMainWindow();
    }
  };

  const handleHideAllWindows = () => {
    if (window.crackDesktop?.hideAllWindows) {
      window.crackDesktop.hideAllWindows();
    }
  };

  const handleClear = () => {
    setQuestion("");
    setLatestQuestion("");
    setAnswer("");
    setError("");
    localStorage.removeItem("crack_ai_latest_voice_suggestion");
  };

  return (
    <main className="mini-shell mini-shell-overlay">
      <header className="mini-titlebar">
        <div>
          <strong>TEZWAVE</strong>
          <span>
            Mini {isDesktop && privacyModeEnabled ? "• Privacy On" : ""}
          </span>
        </div>

        {isDesktop && (
          <div className="mini-window-actions">
            <button type="button" onClick={handleHideAllWindows} title="Hide all">
              ⌄
            </button>

            <button
              type="button"
              onClick={handleTogglePrivacyMode}
              title="Toggle privacy mode"
            >
              {privacyModeEnabled ? "🛡" : "○"}
            </button>

            <button type="button" onClick={handleOpenMain} title="Open main app">
              ↗
            </button>

            <button type="button" onClick={handleMinimize} title="Minimize">
              −
            </button>

            <button type="button" onClick={handleClose} title="Close">
              ×
            </button>
          </div>
        )}
      </header>

      <section className="mini-opacity-row">
        <span>Transparent</span>
        <input
          type="range"
          min="0.35"
          max="1"
          step="0.05"
          value={miniOpacity}
          onChange={handleOpacityChange}
        />
        <span>{Math.round(miniOpacity * 100)}%</span>
      </section>

      <section className="mini-mode-row">
        <button
          type="button"
          className={mode === "interview" ? "active" : ""}
          onClick={() => setMode("interview")}
        >
          Interview
        </button>

        <button
          type="button"
          className={mode === "meeting" ? "active" : ""}
          onClick={() => setMode("meeting")}
        >
          Meeting
        </button>
      </section>

      <section className="mini-usage-card">
        <div>
          {voiceAccess?.has_subscription ? <Crown size={15} /> : <Mic2 size={15} />}
          <span>
            {accessLoading
              ? "Checking access..."
              : voiceAccess?.has_subscription
              ? voiceAccess.plan_name
              : `${voiceAccess?.remaining_trial ?? 0}/${voiceLimit} trial left`}
          </span>
        </div>
        <div className="usage-bar">
          <span style={{ width: `${voiceUsagePercent}%` }} />
        </div>
      </section>

      <section className="mini-answer-card">
        {!accessLoading && !canUseVoice && (
          <div className="mini-locked">
            <LockKeyhole size={26} />
            <strong>Mini is locked</strong>
            <span>Upgrade to Pro or Premium to continue.</span>
          </div>
        )}

        {canUseVoice && !answer && !loading && (
          <div className="mini-empty">
            Waiting for live answer.
          </div>
        )}

        {canUseVoice && loading && <div className="mini-empty">Thinking...</div>}

        {canUseVoice && answer && !loading && (
          <div>
            {latestQuestion && (
              <div className="mini-question">{latestQuestion}</div>
            )}

            <div className="mini-answer">{answer}</div>
          </div>
        )}
      </section>

      {error && <div className="mini-error">{error}</div>}

      <form className="mini-input-wrap" onSubmit={handleAsk}>
        <textarea
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Type manually..."
          rows={2}
          disabled={!canUseVoice}
        />

        <button type="submit" disabled={loading || !canUseVoice}>
          {loading ? "..." : "Ask"}
        </button>
      </form>

      <footer className="mini-footer">
        <button type="button" className="mini-clear-btn" onClick={handleClear}>
          Clear
        </button>

        <span>
          <strong>⌘/Ctrl + Shift + M</strong> Mini •{" "}
          <strong>⌘/Ctrl + Shift + O</strong> Opacity
        </span>
      </footer>
    </main>
  );
}

export default MiniAssistantPage;
