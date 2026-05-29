import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, Crown, MessageSquareText } from "lucide-react";

import {
  askAi,
  getChatSessions,
  getChatSessionDetail,
  deleteChatSession,
  renameChatSession,
  archiveChatSession,
  updateMessageFeedback,
  getAiUsageSummary,
} from "../api/chatApi";
import { useAuth } from "../context/AuthContext";

function ChatPage() {
  const { user, logout } = useAuth();

  const [sessionId, setSessionId] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [usage, setUsage] = useState(null);

  const [loading, setLoading] = useState(false);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [error, setError] = useState("");

  const loadSessions = async () => {
    setSessionsLoading(true);

    try {
      const data = await getChatSessions(false);

      if (data.success) {
        setSessions(data.data.sessions || []);
      }
    } catch (err) {
      console.error("Chat sessions load failed:", err);
    } finally {
      setSessionsLoading(false);
    }
  };

  async function loadUsageSummary() {
    try {
      const data = await getAiUsageSummary();

      if (data.success && data.data?.usage) {
        setUsage(data.data.usage);
      }
    } catch (err) {
      console.error("Usage summary load failed:", err);
    }
  }

  useEffect(() => {
    loadSessions();
    loadUsageSummary();
  }, []);
   

  const handleNewChat = async () => {
  setSessionId(null);
  setMessages([]);
  setQuestion("");
  setError("");

  await loadSessions();
};
  

  const handleLoadSession = async (id) => {
    setError("");
    setSessionId(id);

    try {
      const data = await getChatSessionDetail(id);

      if (!data.success) {
        setError(data.message || "Chat load failed");
        return;
      }

      setMessages(data.data.session.messages || []);
    } catch (err) {
      setError(err?.response?.data?.message || "Chat load failed");
    }
  };

  const handleAsk = async (event) => {
    event.preventDefault();

    const cleanQuestion = question.trim();
    if (!cleanQuestion) return;

    setError("");
    setLoading(true);

    const tempUserMessage = {
      id: `temp-user-${Date.now()}`,
      role: "user",
      content: cleanQuestion,
    };

    setMessages((prev) => [...prev, tempUserMessage]);
    setQuestion("");

    try {
      const data = await askAi({
        session_id: sessionId,
        question: cleanQuestion,
        mode: "general",
      });

      if (!data.success) {
        setError(data.message || "Interview coaching failed");
        return;
      }

      setSessionId(data.data.session_id);
      setUsage(data.data.usage);

      setMessages((prev) => [
        ...prev.filter((msg) => msg.id !== tempUserMessage.id),
        {
          id: data.data.question_message_id,
          role: "user",
          content: cleanQuestion,
        },
        {
          id: data.data.answer_message_id,
          role: "assistant",
          content: data.data.answer,
          feedback: "none",
        },
      ]);

      await loadSessions();
    } catch (err) {
      setError(err?.response?.data?.message || "Interview coaching failed");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSession = async (event, id) => {
    event.stopPropagation();

    const yes = window.confirm("Delete this chat?");
    if (!yes) return;

    try {
      const data = await deleteChatSession(id);

      if (!data.success) {
        alert(data.message || "Delete failed");
        return;
      }

      if (sessionId === id) {
       await handleNewChat();
      }

      await loadSessions();
    } catch (err) {
      alert(err?.response?.data?.message || "Delete failed");
    }
  };

  const handleRenameSession = async (event, chat) => {
    event.stopPropagation();

    const title = window.prompt("Enter new chat title", chat.title || "");

    if (!title || !title.trim()) return;

    try {
      const data = await renameChatSession(chat.id, title.trim());

      if (!data.success) {
        alert(data.message || "Rename failed");
        return;
      }

      await loadSessions();
    } catch (err) {
      alert(err?.response?.data?.message || "Rename failed");
    }
  };

  const handleArchiveSession = async (event, id) => {
    event.stopPropagation();

    try {
      const data = await archiveChatSession(id, true);

      if (!data.success) {
        alert(data.message || "Archive failed");
        return;
      }

      if (sessionId === id) {
        await handleNewChat();
      }

      await loadSessions();
    } catch (err) {
      alert(err?.response?.data?.message || "Archive failed");
    }
  };

  const handleFeedback = async (messageId, feedback) => {
  try {
    const data = await updateMessageFeedback(messageId, feedback);

    if (!data.success) {
      alert(data.message || "Feedback update failed");
      return;
    }

    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === messageId
          ? {
              ...msg,
              feedback: data.data.message.feedback,
            }
          : msg
      )
    );
  } catch (err) {
    alert(err?.response?.data?.message || "Feedback update failed");
  }
};

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-top">
          <Link to="/" className="brand sidebar-brand">
            TEZWAVE
          </Link>

          <button className="btn btn-secondary full" onClick={handleNewChat}>
            + New Practice
          </button>

          <Link to="/pricing" className="btn btn-secondary full">
            Upgrade Plan
          </Link>
        </div>

        <Link to="/voice" className="btn btn-primary full">
          Voice Practice
        </Link>

        <div className="chat-history">
          <div className="chat-history-head">
            <span>Chats</span>
            {sessionsLoading && <small>Loading...</small>}
          </div>

          {sessions.length === 0 && (
            <div className="chat-history-empty">No chats yet</div>
          )}

          {sessions.map((chat) => (
            <button
              key={chat.id}
              className={`chat-history-item ${
                sessionId === chat.id ? "active" : ""
              }`}
              onClick={() => handleLoadSession(chat.id)}
            >
              <span className="chat-history-title">
                {chat.title || `Chat #${chat.id}`}
              </span>

              <span className="chat-history-actions">
                <span
                  role="button"
                  tabIndex={0}
                  title="Rename"
                  onClick={(event) => handleRenameSession(event, chat)}
                >
                  ✎
                </span>

                <span
                  role="button"
                  tabIndex={0}
                  title="Archive"
                  onClick={(event) => handleArchiveSession(event, chat.id)}
                >
                  ⧉
                </span>

                <span
                  role="button"
                  tabIndex={0}
                  title="Delete"
                  onClick={(event) => handleDeleteSession(event, chat.id)}
                >
                  ×
                </span>
              </span>
            </button>
          ))}
        </div>

        <div className="sidebar-user">
          {usage && (
            <div className="sidebar-usage">
              <div>
                <BarChart3 size={16} />
                <span>{usage.plan_name}</span>
              </div>
              <strong>
                {usage.daily_count}/{usage.daily_limit} today
              </strong>
              <div className="usage-bar">
                <span
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((usage.daily_count / usage.daily_limit) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          <strong>{user?.full_name || user?.email}</strong>
          <span>{user?.email}</span>
        </div>

        <button className="btn btn-danger full" onClick={logout}>
          Logout
        </button>
      </aside>

      <section className="chat-main">
        <header className="chat-header">
          <div>
            <h1>Mock Interview Coach</h1>
            <p>Ask interview questions and improve your answers.</p>
          </div>

          <div className="usage-pill usage-pill-rich">
            {usage ? (
              <>
                <MessageSquareText size={18} />
                <span>
                  Today <strong>{usage.daily_count}</strong>/{usage.daily_limit}
                </span>
                <span>
                  Month <strong>{usage.monthly_count}</strong>/
                  {usage.monthly_limit}
                </span>
              </>
            ) : (
              <>
                <Crown size={18} />
                <Link to="/pricing">Upgrade required</Link>
              </>
            )}
          </div>
        </header>

        <div className="chat-messages">
          {messages.length === 0 && (
            <div className="empty-state">
              <h2>Start a practice question</h2>
              <p>Example: Tell me a good answer for “Why should we hire you?”</p>
            </div>
          )}

         {messages.map((message) => (
  <div
    key={message.id}
    className={`message ${
      message.role === "user" ? "user" : "assistant"
    }`}
  >
    <div className="message-role">
      {message.role === "user" ? "You" : "TEZWAVE"}
    </div>

    <div className="message-content">{message.content}</div>

    {message.role === "assistant" && Number.isInteger(message.id) && (
      <div className="message-feedback">
        <button
          type="button"
          className={message.feedback === "like" ? "active" : ""}
          onClick={() =>
            handleFeedback(
              message.id,
              message.feedback === "like" ? "none" : "like"
            )
          }
        >
          👍 Like
        </button>

        <button
          type="button"
          className={message.feedback === "dislike" ? "active" : ""}
          onClick={() =>
            handleFeedback(
              message.id,
              message.feedback === "dislike" ? "none" : "dislike"
            )
          }
        >
          👎 Dislike
        </button>
      </div>
    )}
  </div>
))}

          {loading && (
            <div className="message assistant">
              <div className="message-role">TEZWAVE</div>
              <div className="message-content">Thinking...</div>
            </div>
          )}
        </div>

        {error && <div className="chat-error">{error}</div>}

        <form className="chat-input-wrap" onSubmit={handleAsk}>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask an interview question..."
          />
          <button className="btn btn-primary" disabled={loading}>
            Send
          </button>
        </form>
      </section>
    </main>
  );
}

export default ChatPage;
