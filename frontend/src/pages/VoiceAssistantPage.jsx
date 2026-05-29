import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Crown, LockKeyhole, Mic2, Sparkles, Zap } from "lucide-react";

import {
  getVoiceAccessStatus,
  startVoiceSession,
  sendLiveAnswer,
  transcribeAudio,
  getVoiceSessions,
  getVoiceSessionDetail,
  endVoiceSession,
  deleteVoiceSession,
} from "../api/voiceApi";
import { useAuth } from "../context/AuthContext";

function normalizeText(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}
function normalizeTechnicalTranscript(text) {
  let cleanText = normalizeText(text);

  if (!cleanText) return "";

  cleanText = cleanText
    .replace(/\brest\s+a\s*p\s*i\b/gi, "REST API")
    .replace(/\brest\s+api'?s?\b/gi, "REST API")
    .replace(/\brestapi\b/gi, "REST API")
    .replace(/\brest\s+epi\b/gi, "REST API")
    .replace(/\brust\s+api\b/gi, "REST API")
    .replace(/\bapi'?s\b/gi, "APIs")
    .replace(/\ba\s*p\s*i\b/gi, "API");

  const lowerText = cleanText.toLowerCase();

  const looksLikeTech =
    lowerText.startsWith("what is") ||
    lowerText.startsWith("what are") ||
    lowerText.startsWith("explain") ||
    lowerText.startsWith("tell me") ||
    lowerText.startsWith("define") ||
    lowerText.includes("api") ||
    lowerText.includes("system design") ||
    lowerText.includes("backend") ||
    lowerText.includes("frontend") ||
    lowerText.includes("database") ||
    lowerText.includes("django") ||
    lowerText.includes("react");

  if (looksLikeTech) {
    cleanText = cleanText
      .replace(/\brecipeace\b/gi, "REST API")
      .replace(/\brecipes\b/gi, "REST API")
      .replace(/\brecipe\b/gi, "REST API")
      .replace(/\bresipi\b/gi, "REST API")
      .replace(/\bres api\b/gi, "REST API")
      .replace(/\bres t api\b/gi, "REST API");
  }

  return normalizeText(cleanText);
}

function hasQuestionIntent(text) {
  const cleanText = normalizeTechnicalTranscript(text).toLowerCase();

  return (
    cleanText.includes("?") ||
    cleanText.startsWith("what") ||
    cleanText.startsWith("why") ||
    cleanText.startsWith("how") ||
    cleanText.startsWith("when") ||
    cleanText.startsWith("where") ||
    cleanText.startsWith("who") ||
    cleanText.startsWith("can you") ||
    cleanText.startsWith("could you") ||
    cleanText.startsWith("explain") ||
    cleanText.startsWith("tell me") ||
    cleanText.startsWith("define") ||
    cleanText.includes("difference between") ||
    cleanText.includes("describe") ||
    cleanText.includes("walk me through") ||
    cleanText.includes("rest api") ||
    cleanText.includes("system design") ||
    cleanText.includes("api")
  );
}

function isTranscriptReadyForAnswer(text) {
  const cleanText = normalizeTechnicalTranscript(text).toLowerCase();

  if (!cleanText) return false;

  const words = cleanText.split(" ").filter(Boolean);

  if (words.length < 3) return false;

  const incompleteStarts = [
    "what is",
    "what are",
    "explain",
    "tell me",
    "can you",
    "could you",
    "how to",
    "why",
    "difference between",
  ];

  if (words.length <= 4) {
    const startsLikeQuestion = incompleteStarts.some((phrase) =>
      cleanText.startsWith(phrase)
    );

    if (startsLikeQuestion && !cleanText.includes("rest api")) {
      return false;
    }
  }

  return hasQuestionIntent(cleanText);
}

function isLikelyHallucinatedTranscript(text) {
  const cleanText = normalizeText(text).toLowerCase();

  if (!cleanText) return true;

  const words = cleanText.split(" ").filter(Boolean);

  const junkExact = new Set([
    "thanks",
    "thank you",
    "thank you.",
    "okay",
    "ok",
    "bye",
    "goodbye",
    "hello",
    "hmm",
    "um",
    "uh",
    "bwb",
    "essentially",
    ".",
  ]);

  if (junkExact.has(cleanText)) return true;

  const junkWords = [
    "autism",
    "manifesting",
    "manifizing",
    "bwb",
    "subtitle",
    "subtitles",
    "caption",
    "captions",
    "thanks",
    "thank",
  ];

  const junkCount = junkWords.reduce((count, word) => {
    return cleanText.includes(word) ? count + 1 : count;
  }, 0);

  if (junkCount >= 2 && !hasQuestionIntent(cleanText)) return true;
  if (words.length <= 2 && !hasQuestionIntent(cleanText)) return true;
  if (words.length <= 6 && !hasQuestionIntent(cleanText)) return true;

  return false;
}

function VoiceAssistantPage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const sessionIdRef = useRef(null);
  const modeRef = useRef("interview");
  const sourceAppRef = useRef("manual_test");
  const loadingRef = useRef(false);
  const autoAnswerEnabledRef = useRef(true);
  const smoothListeningRef = useRef(false);

  const mediaStreamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioContextRef = useRef(null);
  const vadIntervalRef = useRef(null);
  const recorderMimeTypeRef = useRef("");

  const segmentChunksRef = useRef([]);
  const segmentActiveRef = useRef(false);
  const segmentStartedAtRef = useRef(null);
  const lastVoiceAtRef = useRef(null);
  const speechMsRef = useRef(0);
  const maxRmsRef = useRef(0);
  const finalizingRef = useRef(false);

  const lastSubmittedQuestionRef = useRef("");
  const autoSubmitTimerRef = useRef(null);

  const [sessionId, setSessionId] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [mode, setMode] = useState("interview");
  const [sourceApp, setSourceApp] = useState("manual_test");

  const [transcriptText, setTranscriptText] = useState("");
  const [transcriptChunks, setTranscriptChunks] = useState([]);
  const [suggestions, setSuggestions] = useState([]);

  const [loading, setLoading] = useState(false);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [voiceAccess, setVoiceAccess] = useState(null);
  const [accessLoading, setAccessLoading] = useState(true);

  const [autoAnswerEnabled, setAutoAnswerEnabled] = useState(true);
  const [privacyModeEnabled, setPrivacyModeEnabled] = useState(false);
  const [smoothListening, setSmoothListening] = useState(false);
  const [listeningStatus, setListeningStatus] = useState("Idle");

  const [audioCaptureMode, setAudioCaptureMode] = useState("mic");
  const [desktopSources, setDesktopSources] = useState([]);
  const [selectedDesktopSourceId, setSelectedDesktopSourceId] = useState("");
  const [captureSupport, setCaptureSupport] = useState(null);

  const isDesktopApp = Boolean(window.crackDesktop);
  const latestSuggestion = suggestions[0];
  const canUseVoice = Boolean(voiceAccess?.allowed);
  const voiceUsed = Number(voiceAccess?.used_count || 0);
  const voiceLimit = Number(voiceAccess?.trial_limit || 10);
  const voiceUsagePercent = voiceAccess?.has_subscription
    ? 100
    : Math.min(100, Math.round((voiceUsed / voiceLimit) * 100));

  const VAD_RMS_THRESHOLD = 0.025;
  const MIN_SPEECH_MS = 650;
  const SILENCE_TO_FINALIZE_MS = 1300;
  const MAX_SEGMENT_MS = 15000;

  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    sourceAppRef.current = sourceApp;
  }, [sourceApp]);

  useEffect(() => {
    loadingRef.current = loading;
  }, [loading]);

  useEffect(() => {
    autoAnswerEnabledRef.current = autoAnswerEnabled;
  }, [autoAnswerEnabled]);

  useEffect(() => {
    smoothListeningRef.current = smoothListening;
  }, [smoothListening]);

  useEffect(() => {
    if (!window.crackDesktop) return;

    async function loadPrivacyStatus() {
      try {
        const result = await window.crackDesktop.getPrivacyStatus();
        setPrivacyModeEnabled(Boolean(result?.enabled));
      } catch (privacyError) {
        console.error("Privacy status load failed:", privacyError);
      }
    }

    const unsubscribe = window.crackDesktop.onPrivacyStatusChanged?.(
      (payload) => {
        setPrivacyModeEnabled(Boolean(payload?.enabled));
      }
    );

    loadPrivacyStatus();

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  async function loadVoiceAccess() {
    setAccessLoading(true);

    try {
      const data = await getVoiceAccessStatus();

      if (data.success) {
        setVoiceAccess(data.data.voice_access);
      }
    } catch (accessError) {
      console.error("Voice access load failed:", accessError);
      setError(
        accessError?.response?.data?.message ||
          "Could not verify voice access. Please try again."
      );
    } finally {
      setAccessLoading(false);
    }
  }

  const requireVoiceAccess = () => {
    if (canUseVoice) return true;

    setError(
      voiceAccess?.message ||
        "Upgrade to Pro or Premium to continue using voice assistant."
    );
    return false;
  };

  useEffect(() => {
    if (!window.crackDesktop?.onToggleSmoothListening) return;

    const unsubscribe = window.crackDesktop.onToggleSmoothListening(async () => {
      if (smoothListeningRef.current) {
        await stopSmoothListening();
      } else {
        await startSmoothListening();
      }
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  useEffect(() => {
    return () => {
      stopSmoothListening();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadSessions() {
    setSessionsLoading(true);

    try {
      const data = await getVoiceSessions();

      if (data.success) {
        setSessions(data.data.sessions || []);
      }
    } catch (loadError) {
      console.error("Voice sessions load failed:", loadError);
    } finally {
      setSessionsLoading(false);
    }
  }

  useEffect(() => {
    loadSessions();
    loadVoiceAccess();
  }, []);

  const resetSegmentState = () => {
    segmentChunksRef.current = [];
    segmentActiveRef.current = false;
    segmentStartedAtRef.current = null;
    lastVoiceAtRef.current = null;
    speechMsRef.current = 0;
    maxRmsRef.current = 0;
    finalizingRef.current = false;
  };

  const stopAudioGraph = async () => {
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }

    if (audioContextRef.current) {
      try {
        await audioContextRef.current.close();
      } catch (audioError) {
        console.error("AudioContext close failed:", audioError);
      }

      audioContextRef.current = null;
    }
  };

  const stopMediaStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  const handleTogglePrivacyMode = async () => {
    if (!window.crackDesktop?.togglePrivacyMode) return;

    try {
      const result = await window.crackDesktop.togglePrivacyMode();
      setPrivacyModeEnabled(Boolean(result?.enabled));
    } catch (privacyError) {
      console.error("Privacy toggle failed:", privacyError);
    }
  };

  const handleHideAllWindows = () => {
    if (window.crackDesktop?.hideAllWindows) {
      window.crackDesktop.hideAllWindows();
    }
  };

  const publishSuggestionToMini = ({
    question,
    answer,
    sessionId: activeSessionId,
  }) => {
    const payload = {
      question,
      answer,
      session_id: activeSessionId,
      mode: modeRef.current,
      source_app: sourceAppRef.current,
      created_at: new Date().toISOString(),
    };

    localStorage.setItem(
      "crack_ai_latest_voice_suggestion",
      JSON.stringify(payload)
    );

    window.dispatchEvent(
      new CustomEvent("crack-ai-mini-suggestion", {
        detail: payload,
      })
    );
  };

  const submitTranscriptForAnswer = async (textToSubmit) => {
    if (!requireVoiceAccess()) return;

    const cleanText = normalizeTechnicalTranscript(textToSubmit);

    if (!cleanText) return;
    if (loadingRef.current) return;
    if (lastSubmittedQuestionRef.current === cleanText) return;

    lastSubmittedQuestionRef.current = cleanText;

    setError("");
    setMessage("");
    setLoading(true);
    loadingRef.current = true;

    try {
      const data = await sendLiveAnswer({
        session_id: sessionIdRef.current,
        text: cleanText,
        speaker: "other",
        mode: modeRef.current,
        source_app: sourceAppRef.current,
        confidence: 1,
        started_at_ms: 0,
        ended_at_ms: 0,
      });

      if (!data.success) {
        setError(data.message || "Live answer failed");
        return;
      }

      setSessionId(data.data.session.id);
      sessionIdRef.current = data.data.session.id;

      setTranscriptChunks((prev) => [...prev, data.data.transcript_chunk]);
      setSuggestions((prev) => [data.data.suggestion, ...prev]);
      if (data.data.voice_access) {
        setVoiceAccess(data.data.voice_access);
      } else {
        await loadVoiceAccess();
      }

      publishSuggestionToMini({
        question: data.data.suggestion.question_text,
        answer: data.data.suggestion.suggested_answer,
        sessionId: data.data.session.id,
      });

      setTranscriptText("");
      setListeningStatus(smoothListeningRef.current ? "Listening..." : "Idle");
    } catch (answerError) {
      const nextAccess = answerError?.response?.data?.data?.voice_access;
      if (nextAccess) setVoiceAccess(nextAccess);
      setError(answerError?.response?.data?.message || "Live answer failed");
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  };

  const transcribeSegmentBlob = async (blob) => {
    if (!requireVoiceAccess()) return;

    if (!blob || blob.size <= 0) return;

    setListeningStatus("Transcribing question...");
    setError("");

    try {
      const data = await transcribeAudio({
        audioBlob: blob,
        filename: `tezwave-interview-question-${Date.now()}.webm`,
        sourceApp:
          audioCaptureMode === "meet_audio"
            ? "desktop_meet_audio"
            : isDesktopApp
            ? "electron_smooth_mic"
            : "browser_smooth_mic",
      });

      if (!data.success) {
        setError(data.message || "Audio transcription failed");
        setListeningStatus(smoothListeningRef.current ? "Listening..." : "Idle");
        return;
      }

      const text = normalizeTechnicalTranscript(data.data.text);

      if (!text || isLikelyHallucinatedTranscript(text)) {
        setListeningStatus(smoothListeningRef.current ? "Listening..." : "Idle");
        return;
      }

      setTranscriptText(text);

      if (!isTranscriptReadyForAnswer(text)) {
        setListeningStatus("Heard speech, waiting for clearer question...");
        return;
      }

      setListeningStatus(`Question detected: ${text}`);

      if (autoAnswerEnabledRef.current) {
        await submitTranscriptForAnswer(text);
      }
    } catch (transcribeError) {
      setError(
        transcribeError?.response?.data?.error ||
          transcribeError?.response?.data?.message ||
          transcribeError?.message ||
          "Audio transcription failed."
      );
      setListeningStatus(smoothListeningRef.current ? "Listening..." : "Idle");
    }
  };

  const finalizeCurrentSegment = async () => {
    if (finalizingRef.current) return;

    finalizingRef.current = true;

    if (mediaRecorderRef.current?.state === "recording") {
      try {
        mediaRecorderRef.current.stop();
      } catch (stopError) {
        console.error("MediaRecorder stop failed:", stopError);
        finalizingRef.current = false;
      }
    } else {
      resetSegmentState();
    }
  };

  const startNewSegment = () => {
    if (!mediaStreamRef.current) return;

    if (mediaRecorderRef.current?.state === "recording") {
      return;
    }

    segmentChunksRef.current = [];
    segmentActiveRef.current = true;
    segmentStartedAtRef.current = Date.now();
    lastVoiceAtRef.current = Date.now();
    speechMsRef.current = 0;
    maxRmsRef.current = 0;
    finalizingRef.current = false;

    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : MediaRecorder.isTypeSupported("audio/webm")
      ? "audio/webm"
      : "";

    recorderMimeTypeRef.current = mimeType;

    const recorder = mimeType
      ? new MediaRecorder(mediaStreamRef.current, { mimeType })
      : new MediaRecorder(mediaStreamRef.current);

    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        segmentChunksRef.current.push(event.data);
      }
    };

    recorder.onerror = (event) => {
      console.error("MediaRecorder error:", event);
      setError("Microphone recorder error.");
    };

    recorder.onstop = async () => {
      const chunks = [...segmentChunksRef.current];
      const speechMs = speechMsRef.current;
      const maxRms = maxRmsRef.current;
      const blobType = recorderMimeTypeRef.current || "audio/webm";

      resetSegmentState();

      if (speechMs < MIN_SPEECH_MS || maxRms < VAD_RMS_THRESHOLD * 1.15) {
        setListeningStatus(smoothListeningRef.current ? "Listening..." : "Idle");
        return;
      }

      const blob = new Blob(chunks, { type: blobType });
      await transcribeSegmentBlob(blob);
    };

    recorder.start();

    setListeningStatus("Listening to question...");
  };

  const startVadMonitor = (stream) => {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) {
      setError("Audio monitoring is not supported in this environment.");
      return;
    }

    const audioContext = new AudioContextClass();
    const source = audioContext.createMediaStreamSource(stream);
    const analyser = audioContext.createAnalyser();

    analyser.fftSize = 2048;
    source.connect(analyser);

    const dataArray = new Uint8Array(analyser.fftSize);

    audioContextRef.current = audioContext;

    vadIntervalRef.current = setInterval(() => {
      analyser.getByteTimeDomainData(dataArray);

      let sumSquares = 0;

      for (let i = 0; i < dataArray.length; i += 1) {
        const normalized = (dataArray[i] - 128) / 128;
        sumSquares += normalized * normalized;
      }

      const rms = Math.sqrt(sumSquares / dataArray.length);
      const now = Date.now();
      const isSpeaking = rms > VAD_RMS_THRESHOLD;

      if (isSpeaking) {
        if (!segmentActiveRef.current) {
          startNewSegment();
        }

        lastVoiceAtRef.current = now;
        speechMsRef.current += 80;
        maxRmsRef.current = Math.max(maxRmsRef.current, rms);
        return;
      }

      if (!segmentActiveRef.current) {
        setListeningStatus("Listening...");
        return;
      }

      const silenceMs = now - (lastVoiceAtRef.current || now);
      const segmentMs = now - (segmentStartedAtRef.current || now);

      if (silenceMs >= SILENCE_TO_FINALIZE_MS || segmentMs >= MAX_SEGMENT_MS) {
        finalizeCurrentSegment();
      }
    }, 80);
  };

  const loadDesktopSources = async () => {
    if (!window.crackDesktop?.getDesktopSources) {
      setError(
        navigator.mediaDevices?.getDisplayMedia
          ? ""
          : "Meet/System Audio mode is available only inside the desktop app."
      );
      return [];
    }

    try {
      const result = await window.crackDesktop.getDesktopSources();
      const nextSources = Array.isArray(result)
        ? result
        : result?.sources || [];

      setDesktopSources(nextSources);
      setCaptureSupport({
        platform: result?.platform || window.crackDesktop?.platform || "browser",
        supportsLoopbackAudio: Boolean(result?.supports_loopback_audio),
        permission: result?.permission || "unknown",
      });

      if (!Array.isArray(result) && !result?.success) {
        const permissionHint =
          result?.permission === "denied" || result?.permission === "restricted"
            ? " Screen Recording permission is blocked for TEZWAVE."
            : "";

        setError(
          `${result?.message || "Could not load Meet/System Audio sources."}${permissionHint}`
        );
      }

      const preferredSource =
        nextSources.find((source) =>
          String(source.name || "").toLowerCase().includes("screen")
        ) ||
        nextSources.find((source) =>
          String(source.id || "").startsWith("screen:")
        ) ||
        nextSources[0];

      if (preferredSource && !selectedDesktopSourceId) {
        setSelectedDesktopSourceId(preferredSource.id);
      }

      return nextSources;
    } catch (sourceError) {
      console.error("Desktop source load failed:", sourceError);
      setError(
        "Could not load Meet/System Audio sources. Please allow Screen Recording permission and restart the desktop app."
      );
      return [];
    }
  };

  const getDisplayAudioStream = async (sourceId) => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error("Screen audio capture is not supported in this environment.");
    }

    if (window.crackDesktop?.setSelectedDesktopSource && sourceId) {
      await window.crackDesktop.setSelectedDesktopSource(sourceId);
    }

    const displayStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: true,
    });

    const audioTracks = displayStream.getAudioTracks();
    const videoTracks = displayStream.getVideoTracks();

    videoTracks.forEach((track) => track.stop());

    if (audioTracks.length === 0) {
      displayStream.getTracks().forEach((track) => track.stop());

      if (window.crackDesktop?.platform === "darwin") {
        throw new Error(
          "Screen audio was not provided by macOS. Use Microphone mode, or route Meet audio through a virtual audio device."
        );
      }

      throw new Error(
        "No system audio track was captured. When the screen picker opens, choose a screen/window and enable audio sharing."
      );
    }

    return new MediaStream(audioTracks);
  };

  const getLegacyDesktopAudioStream = async (sourceId) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        mandatory: {
          chromeMediaSource: "desktop",
          chromeMediaSourceId: sourceId,
        },
      },
      video: {
        mandatory: {
          chromeMediaSource: "desktop",
          chromeMediaSourceId: sourceId,
          maxWidth: 1,
          maxHeight: 1,
          maxFrameRate: 1,
        },
      },
    });

    const audioTracks = stream.getAudioTracks();
    const videoTracks = stream.getVideoTracks();

    videoTracks.forEach((track) => track.stop());

    if (audioTracks.length === 0) {
      stream.getTracks().forEach((track) => track.stop());
      throw new Error("The selected source did not provide an audio track.");
    }

    return new MediaStream(audioTracks);
  };

  const getAudioCaptureStream = async () => {
    if (audioCaptureMode === "mic") {
      return navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    }

    let sourceId = selectedDesktopSourceId;

    if (!sourceId) {
      const sources = await loadDesktopSources();
      const preferredSource =
        sources.find((source) =>
          String(source.id || "").startsWith("screen:")
        ) || sources[0];

      sourceId = preferredSource?.id || "";
      setSelectedDesktopSourceId(sourceId);
    }

    if (sourceId) {
      try {
        return await getDisplayAudioStream(sourceId);
      } catch (displayError) {
        console.warn("Display media audio capture failed:", displayError);

        if (window.crackDesktop?.getDesktopSources) {
          try {
            return await getLegacyDesktopAudioStream(sourceId);
          } catch (legacyError) {
            console.warn("Legacy desktop audio capture failed:", legacyError);
          }
        }

        throw displayError;
      }
    }

    return getDisplayAudioStream("");
  };

  async function startSmoothListening() {
    if (!requireVoiceAccess()) return;

    setError("");
    setMessage("");
    setTranscriptText("");
    setListeningStatus(
      audioCaptureMode === "meet_audio"
        ? "Starting Meet/System Audio..."
        : "Starting microphone..."
    );

    const mediaDevices = navigator.mediaDevices;

    if (audioCaptureMode === "mic" && !mediaDevices?.getUserMedia) {
      setError("Microphone recording is not supported on this device/browser.");
      return;
    }

    if (
      audioCaptureMode === "meet_audio" &&
      !mediaDevices?.getDisplayMedia &&
      !mediaDevices?.getUserMedia
    ) {
      setError("Meet/System Audio capture is not supported on this device/browser.");
      return;
    }

    try {
      const stream = await getAudioCaptureStream();

      mediaStreamRef.current = stream;

      await stopAudioGraph();
      resetSegmentState();
      startVadMonitor(stream);

      setSmoothListening(true);
      smoothListeningRef.current = true;
      setListeningStatus("Listening...");
    } catch (recorderError) {
      console.error("Smooth listening start failed:", recorderError);
      setError(
        recorderError?.message ||
          (audioCaptureMode === "meet_audio"
            ? "Could not capture Meet/System Audio. Please select a valid screen source."
            : "Could not access microphone. Please allow microphone permission.")
      );

      setSmoothListening(false);
      smoothListeningRef.current = false;
      setListeningStatus("Idle");
      await stopAudioGraph();
      stopMediaStream();
      resetSegmentState();
    }
  }

  async function stopSmoothListening() {
    setSmoothListening(false);
    smoothListeningRef.current = false;
    setListeningStatus("Stopping...");

    if (autoSubmitTimerRef.current) {
      clearTimeout(autoSubmitTimerRef.current);
      autoSubmitTimerRef.current = null;
    }

    if (mediaRecorderRef.current?.state === "recording") {
      try {
        mediaRecorderRef.current.stop();
      } catch (stopError) {
        console.error("MediaRecorder stop failed:", stopError);
      }
    }

    mediaRecorderRef.current = null;

    await stopAudioGraph();
    stopMediaStream();

    resetSegmentState();
    setListeningStatus("Idle");
  }

  const handleTypedSubmit = async (event) => {
    event.preventDefault();

    if (autoSubmitTimerRef.current) {
      clearTimeout(autoSubmitTimerRef.current);
    }

    await submitTranscriptForAnswer(transcriptText);
  };

  const handleClearTranscriptInput = () => {
    setTranscriptText("");
    resetSegmentState();
    setListeningStatus(smoothListeningRef.current ? "Listening..." : "Idle");

    if (autoSubmitTimerRef.current) {
      clearTimeout(autoSubmitTimerRef.current);
    }
  };

  const handleStartSession = async () => {
    if (!requireVoiceAccess()) return;

    setError("");
    setMessage("");
    setLoading(true);
    loadingRef.current = true;

    try {
      const data = await startVoiceSession({
        title: "Live Assistant Session",
        mode,
        source_app: sourceApp,
      });

      if (!data.success) {
        setError(data.message || "Session start failed");
        return;
      }

      const session = data.data.session;

      setSessionId(session.id);
      sessionIdRef.current = session.id;

      setTranscriptChunks([]);
      setSuggestions([]);
      handleClearTranscriptInput();
      setMessage("Voice assistant session started.");

      await loadSessions();
    } catch (sessionError) {
      const nextAccess = sessionError?.response?.data?.data?.voice_access;
      if (nextAccess) setVoiceAccess(nextAccess);
      setError(sessionError?.response?.data?.message || "Session start failed");
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  };

  const handleLoadSession = async (id) => {
    setError("");
    setMessage("");
    setLoading(true);
    loadingRef.current = true;

    try {
      const data = await getVoiceSessionDetail(id);

      if (!data.success) {
        setError(data.message || "Session load failed");
        return;
      }

      const session = data.data.session;

      setSessionId(session.id);
      sessionIdRef.current = session.id;

      setMode(session.mode || "interview");
      modeRef.current = session.mode || "interview";

      setSourceApp(session.source_app || "manual_test");
      sourceAppRef.current = session.source_app || "manual_test";

      setTranscriptChunks(session.transcript_chunks || []);
      setSuggestions(session.ai_suggestions || []);
      handleClearTranscriptInput();
    } catch (sessionError) {
      setError(sessionError?.response?.data?.message || "Session load failed");
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  };

  const handleNewSession = () => {
    setSessionId(null);
    sessionIdRef.current = null;

    setTranscriptChunks([]);
    setSuggestions([]);
    setError("");
    setMessage("");
    handleClearTranscriptInput();
  };

  const handleEndSession = async () => {
    if (!sessionId) return;

    setError("");
    setMessage("");
    setLoading(true);
    loadingRef.current = true;

    try {
      const data = await endVoiceSession(sessionId);

      if (!data.success) {
        setError(data.message || "End session failed");
        return;
      }

      setMessage("Voice session ended.");
      await loadSessions();
    } catch (sessionError) {
      setError(sessionError?.response?.data?.message || "End session failed");
    } finally {
      setLoading(false);
      loadingRef.current = false;
    }
  };

  const handleDeleteSession = async (event, id) => {
    event.stopPropagation();

    const yes = window.confirm("Delete this voice session?");
    if (!yes) return;

    try {
      const data = await deleteVoiceSession(id);

      if (!data.success) {
        alert(data.message || "Delete failed");
        return;
      }

      if (sessionId === id) {
        handleNewSession();
      }

      await loadSessions();
    } catch (sessionError) {
      alert(sessionError?.response?.data?.message || "Delete failed");
    }
  };

  const toggleAutoAnswer = () => {
    setAutoAnswerEnabled((prev) => !prev);
  };

  const handleOpenMini = () => {
    if (!requireVoiceAccess()) return;

    if (window.crackDesktop?.openMiniWindow) {
      window.crackDesktop.openMiniWindow();
      return;
    }

    navigate("/mini");
  };

  const handleOpenScreenPermissions = async () => {
    if (window.crackDesktop?.openScreenPermissions) {
      await window.crackDesktop.openScreenPermissions();
      setMessage("After changing Screen Recording permission, restart TEZWAVE.");
    }
  };

  if (!accessLoading && !canUseVoice) {
    return (
      <main className="voice-lock-page">
        <nav className="nav">
          <Link to="/" className="brand">
            TEZWAVE
          </Link>

          <div className="nav-actions">
            <Link to="/app">Interview Coach</Link>
            <Link to="/pricing" className="btn btn-primary">
              Upgrade
            </Link>
          </div>
        </nav>

        <section className="voice-lock-hero">
          <div className="lock-visual">
            <LockKeyhole size={34} />
          </div>
          <span className="voice-eyebrow">Voice assistant locked</span>
          <h1>Upgrade to keep using live voice coaching.</h1>
          <p>
            Your 10-question voice trial is complete. Pro and Premium unlock the
            voice page, mini assistant, live transcripts, meeting capture, and
            faster answer coaching.
          </p>

          <div className="usage-meter-card">
            <div>
              <strong>Trial utilization</strong>
              <span>
                {voiceUsed}/{voiceLimit} voice questions used
              </span>
            </div>
            <div className="usage-bar">
              <span style={{ width: `${voiceUsagePercent}%` }} />
            </div>
          </div>

          <div className="lock-benefits">
            <span>
              <Mic2 size={18} /> Live voice answers
            </span>
            <span>
              <Zap size={18} /> Floating mini assistant
            </span>
            <span>
              <Sparkles size={18} /> Pro usage limits
            </span>
          </div>

          <div className="hero-actions">
            <Link to="/pricing" className="btn btn-primary">
              View Pro Plans
            </Link>
            <Link to="/app" className="btn btn-secondary">
              Back to Chat
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="voice-shell voice-shell-polished">
      <aside className="voice-sidebar">
        <div className="sidebar-top">
          <Link to="/" className="brand sidebar-brand">
            TEZWAVE
          </Link>

          <Link to="/app" className="btn btn-secondary full">
            Interview Coach
          </Link>

          <button className="btn btn-secondary full" onClick={handleNewSession}>
            + New Voice Practice
          </button>

          <button
            className="btn btn-primary full"
            onClick={handleStartSession}
            disabled={loading}
          >
            {loading ? "Starting..." : "Start Session"}
          </button>
        </div>

        <div className="chat-history">
          <div className="chat-history-head">
            <span>Voice Sessions</span>
            {sessionsLoading && <small>Loading...</small>}
          </div>

          {sessions.length === 0 && (
            <div className="chat-history-empty">No voice sessions yet</div>
          )}

          {sessions.map((session) => (
            <button
              key={session.id}
              className={`chat-history-item ${
                sessionId === session.id ? "active" : ""
              }`}
              onClick={() => handleLoadSession(session.id)}
            >
              <span className="chat-history-title">
                {session.title || `Voice Session #${session.id}`}
              </span>

              <span className="chat-history-actions">
                <span>{session.status === "active" ? "●" : "○"}</span>

                <span
                  role="button"
                  tabIndex={0}
                  title="Delete"
                  onClick={(event) => handleDeleteSession(event, session.id)}
                >
                  ×
                </span>
              </span>
            </button>
          ))}
        </div>

        <div className="sidebar-user">
          <strong>{user?.full_name || user?.email}</strong>
          <span>{user?.email}</span>
        </div>

        <button className="btn btn-danger full" onClick={logout}>
          Logout
        </button>
      </aside>

      <section className="voice-main">
        <header className="voice-header voice-header-polished">
          <div>
            <span className="voice-eyebrow">Voice assistant</span>
            <h1>Live Voice Coach</h1>
            <p>
              Start a session, choose your input, and let TEZWAVE capture
              questions while you focus on speaking clearly.
            </p>
          </div>

          <div className="voice-status">
            <span className={sessionId ? "status-dot active" : "status-dot"} />
            {sessionId ? `Session #${sessionId}` : "No active session"}
          </div>
        </header>

        <section className="voice-access-strip">
          <div>
            {voiceAccess?.has_subscription ? <Crown size={18} /> : <Mic2 size={18} />}
            <span>
              {voiceAccess?.has_subscription
                ? `${voiceAccess.plan_name} active`
                : `${voiceAccess?.remaining_trial ?? 10} free voice questions left`}
            </span>
          </div>

          <div className="usage-bar voice-usage-bar">
            <span style={{ width: `${voiceUsagePercent}%` }} />
          </div>

          <Link to="/pricing">
            {voiceAccess?.has_subscription ? "Manage plan" : "Upgrade for unlimited practice"}
          </Link>
        </section>

        <section className="voice-quick-start">
          <article className="voice-primary-card">
            <span className="voice-card-kicker">Step 1</span>
            <h2>Start listening</h2>
            <p>
              Use your microphone for practice. In the desktop app, you can also
              capture meeting audio with permission.
            </p>

            <div className={`voice-big-status ${smoothListening ? "active" : ""}`}>
              <span />
              <strong>{smoothListening ? "Listening now" : "Ready when you are"}</strong>
              <small>{listeningStatus}</small>
            </div>

            {!smoothListening ? (
              <button
                className="btn btn-primary listen-btn"
                onClick={startSmoothListening}
                type="button"
              >
                Start Listening
              </button>
            ) : (
              <button
                className="btn btn-danger listen-btn"
                onClick={stopSmoothListening}
                type="button"
              >
                Stop Listening
              </button>
            )}
          </article>

          <article className="voice-setup-card">
            <div className="voice-panel-title">
              <span>Step 2</span>
              <h2>Choose setup</h2>
            </div>

            <div className="voice-settings-grid">
              <div className="voice-control-field">
                <label>Practice mode</label>
                <select value={mode} onChange={(e) => setMode(e.target.value)}>
                  <option value="interview">Interview</option>
                  <option value="meeting">Meeting</option>
                  <option value="general">General</option>
                </select>
              </div>

              <div className="voice-control-field">
                <label>Context</label>
                <select
                  value={sourceApp}
                  onChange={(e) => setSourceApp(e.target.value)}
                >
                  <option value="manual_test">Manual Test</option>
                  <option value="google_meet">Google Meet</option>
                  <option value="teams">Microsoft Teams</option>
                  <option value="zoom">Zoom</option>
                </select>
              </div>

              <div className="voice-control-field">
                <label>Audio input</label>
                <select
                  value={audioCaptureMode}
                  onChange={async (event) => {
                    const value = event.target.value;
                    setAudioCaptureMode(value);
                    setError("");

                    if (value === "meet_audio") {
                      await loadDesktopSources();
                    }
                  }}
                  disabled={smoothListening}
                >
                  <option value="mic">Microphone</option>
                  <option value="meet_audio">Meet/System Audio</option>
                </select>
              </div>

              {audioCaptureMode === "meet_audio" && (
                <div className="voice-control-field">
                  <label>Screen source</label>
                  <select
                    value={selectedDesktopSourceId}
                    onChange={(event) =>
                      setSelectedDesktopSourceId(event.target.value)
                    }
                    disabled={smoothListening}
                  >
                    <option value="">Select source</option>
                    {desktopSources.map((source) => (
                      <option key={source.id} value={source.id}>
                        {source.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {audioCaptureMode === "meet_audio" && (
              <div className="capture-support-note">
                {captureSupport?.supportsLoopbackAudio ? (
                  <span>
                    System audio capture is supported on Windows. Choose the
                    Meet tab/window or screen when prompted.
                  </span>
                ) : (
                  <span>
                    Direct Meet/system audio capture is limited on macOS. Use
                    Microphone mode or route Meet audio through a virtual audio
                    device.
                  </span>
                )}
              </div>
            )}
          </article>

          <article className="voice-tools-card">
            <div className="voice-panel-title">
              <span>Step 3</span>
              <h2>Session tools</h2>
            </div>

            <div className="voice-tool-buttons">
              <button
                className="btn btn-primary"
                onClick={handleStartSession}
                disabled={loading}
                type="button"
              >
                {loading ? "Starting..." : sessionId ? "Restart Session" : "Start Session"}
              </button>

              <button
                className="btn btn-secondary"
                onClick={handleEndSession}
                disabled={!sessionId || loading}
                type="button"
              >
                End Session
              </button>

              <button
                className={`btn ${
                  autoAnswerEnabled ? "btn-primary" : "btn-secondary"
                }`}
                onClick={toggleAutoAnswer}
                type="button"
              >
                Auto Answer {autoAnswerEnabled ? "On" : "Off"}
              </button>

              <button
                className="btn btn-secondary"
                onClick={handleOpenMini}
                type="button"
              >
                Open Mini
              </button>

              {window.crackDesktop && (
                <button
                  className={`btn ${
                    privacyModeEnabled ? "btn-primary" : "btn-secondary"
                  }`}
                  onClick={handleTogglePrivacyMode}
                  type="button"
                >
                  Privacy {privacyModeEnabled ? "On" : "Off"}
                </button>
              )}

              {window.crackDesktop && (
                <button
                  className="btn btn-danger"
                  onClick={handleHideAllWindows}
                  type="button"
                >
                  Hide Windows
                </button>
              )}

              {window.crackDesktop?.openScreenPermissions && (
                <button
                  className="btn btn-secondary"
                  onClick={handleOpenScreenPermissions}
                  type="button"
                >
                  Screen Permission
                </button>
              )}
            </div>
          </article>
        </section>

        <section className="voice-live-status voice-live-status-simple">
          <div className={`live-pill ${smoothListening ? "active" : ""}`}>
            <span />
            {listeningStatus}
          </div>

          <small>
            {smoothListening
              ? audioCaptureMode === "meet_audio"
                ? "Meet/System Audio is active. TEZWAVE waits for a pause before coaching. Shortcut: Ctrl/⌘ + Shift + L"
                : "Mic stays on. TEZWAVE waits for a pause before coaching. Shortcut: Ctrl/⌘ + Shift + L"
              : "Choose Microphone or Meet/System Audio, then start smooth listening. Shortcut: Ctrl/⌘ + Shift + L"}
          </small>
        </section>

        {message && <div className="voice-alert success">{message}</div>}
        {error && <div className="voice-alert error">{error}</div>}

        <section className="voice-grid">
          <div className="voice-card transcript-card">
            <div className="voice-card-head">
              <h2>Heard Transcript</h2>
              <span>{transcriptChunks.length} chunks</span>
            </div>

            <div className="transcript-list">
              {transcriptText && (
                <div className="transcript-item live-draft">
                  <div className="transcript-speaker">Listening draft</div>
                  <div>{transcriptText}</div>
                </div>
              )}

              {transcriptChunks.length === 0 && !transcriptText && (
                <div className="voice-empty">No transcript yet.</div>
              )}

              {transcriptChunks.map((chunk) => (
                <div className="transcript-item" key={chunk.id}>
                  <div className="transcript-speaker">
                    {chunk.speaker === "other" ? "Other person" : chunk.speaker}
                  </div>
                  <div>{chunk.text}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="voice-card answer-card">
            <div className="voice-card-head">
              <h2>Suggested Answer</h2>
              <span>{suggestions.length} suggestions</span>
            </div>

            {!latestSuggestion && (
              <div className="voice-empty">
                Suggested answer will appear here.
              </div>
            )}

            {latestSuggestion && (
              <div className="live-suggestion">
                <div className="suggestion-question">
                  {latestSuggestion.question_text}
                </div>

                <div className="suggestion-answer">
                  {latestSuggestion.suggested_answer}
                </div>
              </div>
            )}
          </div>
        </section>

        <form className="voice-input-wrap" onSubmit={handleTypedSubmit}>
          <textarea
            value={transcriptText}
            onChange={(e) => {
              const value = normalizeTechnicalTranscript(e.target.value);
              setTranscriptText(value);
            }}
            placeholder='Type a question manually... Example: "What is REST API?"'
            rows={3}
          />

          <div className="voice-input-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleClearTranscriptInput}
              disabled={!transcriptText}
            >
              Clear
            </button>

            <button className="btn btn-primary" disabled={loading}>
              {loading ? "Generating..." : "Get Answer"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}

export default VoiceAssistantPage;
