"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { useCopilotReadable, useCopilotAction } from "@copilotkit/react-core";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  Paperclip,
  ArrowUp,
  Square,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  UploadCloud,
  X,
  Copy,
  Check,
  ThumbsUp,
  ThumbsDown,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Plus,
  Loader2,
  FolderOpen,
  Globe,
  ExternalLink
} from "lucide-react";

import {
  UserSession,
  generateChatId,
  getUserSessionsKey,
  getUserMessagesKey,
  setActiveChatCookie,
  getGuestUser,
  getOrCreateGuestUser,
  clearGuestSession,
} from "@/lib/auth";

import { ChatSidebar, ChatSession } from "@/components/layout/ChatSidebar";
import { ChatHeader } from "@/components/layout/ChatHeader";
import { GeminiEmptyState } from "@/components/chat/GeminiEmptyState";
import { StreamingMessage } from "@/components/chat/StreamingMessage";
import { AgentReasoningStage, AgentStage, SearchSource } from "@/components/chat/AgentReasoningStage";
import { ChatMessagesSkeleton } from "@/components/chat/ChatSessionSkeleton";

// Generative UI Showcase Components
import { WeatherCard } from "@/components/gen-ui/WeatherCard";
import { SalesDashboard } from "@/components/gen-ui/SalesDashboard";
import { PlanningBoard } from "@/components/gen-ui/PlanningBoard";
import { ProductCatalogCard } from "@/components/gen-ui/ProductCatalogCard";
import { RouteDistanceCard } from "@/components/gen-ui/RouteDistanceCard";
import { HITLApprovalCard } from "@/components/gen-ui/HITLApprovalCard";
import { CodeStudioCard } from "@/components/gen-ui/CodeStudioCard";
import { JobBoardCard } from "@/components/gen-ui/JobBoardCard";
import { FlightDetailsCard } from "@/components/gen-ui/FlightDetailsCard";
import { CurrencyConverterCard } from "@/components/gen-ui/CurrencyConverterCard";
import { YouTubeVideoCard } from "@/components/gen-ui/YouTubeVideoCard";
import { WebsiteLinkCard } from "@/components/gen-ui/WebsiteLinkCard";
import { ImageAnalysisCard } from "@/components/gen-ui/ImageAnalysisCard";
import { DocumentAnalysisCard } from "@/components/gen-ui/DocumentAnalysisCard";
import { MeetingTimePicker } from "@/components/gen-ui/MeetingTimePicker";
import { MedicineCard } from "@/components/gen-ui/MedicineCard";
import { DoctorDirectoryCard } from "@/components/gen-ui/DoctorDirectoryCard";
import { AgriProductCard } from "@/components/gen-ui/AgriProductCard";
import { GoogleMapCard } from "@/components/gen-ui/GoogleMapCard";
import { MathSolverCard } from "@/components/gen-ui/MathSolverCard";
import { HotelBookingCard } from "@/components/gen-ui/HotelBookingCard";
import { NewsCard } from "@/components/gen-ui/NewsCard";
import { SiloStorageCard } from "@/components/gen-ui/SiloStorageCard";
import { HrisAttendanceCard } from "@/components/gen-ui/HrisAttendanceCard";
import { InventoryPosCard } from "@/components/gen-ui/InventoryPosCard";
import { ProductivityTelemetryCard } from "@/components/gen-ui/ProductivityTelemetryCard";

// Official Google A2UI v0.9 Surface Renderer (@copilotkit/a2ui-renderer)
import { A2UISurfaceCard } from "@/components/a2ui/A2UISurfaceCard";
import type { A2UISurfacePayload } from "@/lib/a2ui/types";

export interface AttachmentInfo {
  filename: string;
  filePath: string;
  fileType: "image" | "document" | "spreadsheet" | "pdf" | "file";
  fileSize?: number;
  previewUrl?: string;
  minioUrl?: string;
}

export interface MessageItem {
  id: string; // The conversation turn id (e.g. conv_user_..., conv_asst_...)
  sessionId?: string; // The chat session id (e.g. egr67e8vbtyw3e)
  role: "user" | "assistant";
  content: string;
  stage?: AgentStage;
  stageDetail?: string;
  sources?: SearchSource[];
  genui?: {
    tool: string;
    data: any;
  };
  a2ui?: A2UISurfacePayload;
  attachment?: AttachmentInfo;
  timestamp: string;
}

interface ChatContainerProps {
  initialChatId?: string;
}

export function ChatContainer({ initialChatId }: ChatContainerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: authSession, status: authStatus } = useSession();

  const [user, setUser] = useState<UserSession | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(true);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(initialChatId || null);
  const [isLoadingSession, setIsLoadingSession] = useState(!!initialChatId);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [currentAttachment, setCurrentAttachment] = useState<AttachmentInfo | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Drag and Drop & Native File Picker State
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  // CopilotKit Capabilities State
  const [syncStatus, setSyncStatus] = useState<string | null>("Realtime sync connected to Copilot Runtime");
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribingAudio, setIsTranscribingAudio] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const recognitionRef = useRef<any>(null);
  const baseInputRef = useRef<string>("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Real-Time Gemini 3.5 Transcribe Live WebSocket Streaming Refs
  const liveWsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  // Continual Learning & Behavioral Memory Store
  const [learnedMemory, setLearnedMemory] = useState<{
    preferredDepartureCity: string;
    preferredCurrency: string;
    skillsLearned: string[];
    interactionCount: number;
  }>({
    preferredDepartureCity: "Dhaka (DAC)",
    preferredCurrency: "USD",
    skillsLearned: [
      "Generative UI Dynamic Mounting",
      "Human-in-the-Loop Safe Authorization",
      "Multi-turn Session URL Routing",
      "Multimodal File & Image Vision Parsing",
    ],
    interactionCount: 1,
  });

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);

  // 1. Immediate Local Recovery on Mount (Ensures sidebar never shows indefinite skeleton)
  useEffect(() => {
    try {
      const cachedGuest = getGuestUser();
      const effectiveId = cachedGuest?.id || "guest_default";
      if (cachedGuest) {
        setUser(cachedGuest);
      }
      loadUserSessions(effectiveId);
    } catch {
      setIsLoadingSessions(false);
    }
  }, []);

  // 2. Resolve User Identity when Auth status changes
  useEffect(() => {
    if (authStatus === "loading") return;

    if (authStatus === "authenticated" && authSession?.user) {
      const email = authSession.user.email || "user";
      const emailSlug = email.replace(/[^a-zA-Z0-9]/g, "_");
      const userId = (authSession.user as any).id || `usr_google_${emailSlug}_${Date.now()}`;

      const googleUser: UserSession = {
        id: userId,
        name: authSession.user.name || "Google User",
        email: email,
        role: "google",
        avatar: authSession.user.image || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(email)}`,
        createdAt: new Date().toISOString(),
      };
      setUser(googleUser);
      loadUserSessions(googleUser.id);
      loadUserLearnedMemory(googleUser.id);
    } else {
      getOrCreateGuestUser().then((guest) => {
        setUser(guest);
        loadUserSessions(guest.id);
        loadUserLearnedMemory(guest.id);
      });
    }
  }, [authStatus, authSession]);

  // Robust helper to retrieve messages across current user and previous guest sessions
  const getStoredMessages = useCallback((userId: string, sessionId: string): MessageItem[] => {
    if (typeof window === "undefined") return [];
    try {
      // 1. Direct match with current user key
      const directKey = getUserMessagesKey(userId, sessionId);
      const directVal = localStorage.getItem(directKey);
      if (directVal) {
        const parsed = JSON.parse(directVal);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }

      // 2. Fallback: Search all keys in localStorage matching this sessionId
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.endsWith(`_${sessionId}`) || k.includes(`_${sessionId}`))) {
          const val = localStorage.getItem(k);
          if (val) {
            try {
              const parsed = JSON.parse(val);
              if (Array.isArray(parsed) && parsed.length > 0) {
                // Link to current user's session storage
                localStorage.setItem(directKey, val);
                return parsed;
              }
            } catch {}
          }
        }
      }
    } catch {}
    return [];
  }, []);

  const loadUserSessions = async (userId: string) => {
    let localSessions: ChatSession[] = [];
    try {
      const key = getUserSessionsKey(userId);
      const stored = localStorage.getItem(key);
      if (stored) {
        localSessions = JSON.parse(stored);
      }

      // Also gather any sessions from other keys in localStorage
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("genui_sessions_") && k !== key) {
          const val = localStorage.getItem(k);
          if (val) {
            try {
              const otherSessions = JSON.parse(val);
              if (Array.isArray(otherSessions)) {
                otherSessions.forEach((os: ChatSession) => {
                  if (!localSessions.some((s) => s.id === os.id)) {
                    localSessions.push(os);
                  }
                });
              }
            } catch {}
          }
        }

        // Deep search: recover any sessions from conversation message storage keys
        if (k && (k.includes("genui_msgs_") || k.includes("genui_msgs_v3_"))) {
          const parts = k.split("_");
          const sId = parts[parts.length - 1];
          if (sId && sId.length >= 8 && !localSessions.some((s) => s.id === sId)) {
            const raw = localStorage.getItem(k);
            if (raw) {
              try {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  const firstUserMsg = parsed.find((m: any) => m.role === "user");
                  const title = firstUserMsg?.content
                    ? (firstUserMsg.content.length > 32 ? `${firstUserMsg.content.slice(0, 30)}...` : firstUserMsg.content)
                    : `Chat ${sId.slice(0, 8)}`;
                  localSessions.push({
                    id: sId,
                    title: title,
                    createdAt: Date.now(),
                    updatedAt: Date.now(),
                    turnsCount: parsed.length,
                    userId: userId,
                    userType: "guest",
                  });
                }
              } catch {}
            }
          }
        }
      }

      // If initialChatId exists but not in localSessions, recover it
      if (initialChatId && !localSessions.some((s) => s.id === initialChatId)) {
        const foundMsgs = getStoredMessages(userId, initialChatId);
        const titleCandidate =
          foundMsgs.length > 0 && foundMsgs[0].content
            ? (foundMsgs[0].content.length > 32
                ? `${foundMsgs[0].content.slice(0, 30)}...`
                : foundMsgs[0].content)
            : `Chat ${initialChatId.slice(0, 8)}`;
        localSessions.unshift({
          id: initialChatId,
          title: titleCandidate,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          turnsCount: foundMsgs.length || 1,
          userId: userId,
          userType: "guest",
        });
      }

      if (localSessions.length > 0) {
        setSessions(localSessions);
        saveSessionsList(userId, localSessions);
        setIsLoadingSessions(false); // Stop skeleton immediately once local items are found
      }
    } catch {
      setIsLoadingSessions(false);
    }

    try {
      // Background remote fetch with 2.5s strict timeout
      const res = await fetch(`/api/chat/sessions?user_id=${encodeURIComponent(userId)}`, {
        signal: AbortSignal.timeout(2500),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.sessions)) {
          const apiSessions: ChatSession[] = data.sessions.map((s: any) => ({
            id: s.id,
            title: s.title || "Conversation",
            createdAt: s.created_at ? new Date(s.created_at).getTime() : Date.now(),
            updatedAt: s.updated_at ? new Date(s.updated_at).getTime() : Date.now(),
            turnsCount: Array.isArray(s.turns) ? s.turns.length : 1,
            userId: s.user_id || userId,
            userType: s.user_type || "guest",
          }));

          const sessionMap = new Map<string, ChatSession>();
          localSessions.forEach((s) => sessionMap.set(s.id, s));
          apiSessions.forEach((s) => {
            const existing = sessionMap.get(s.id);
            if (!existing || s.updatedAt >= existing.updatedAt) {
              sessionMap.set(s.id, s);
            }
          });

          const mergedSessions = Array.from(sessionMap.values()).sort(
            (a, b) => b.updatedAt - a.updatedAt
          );
          setSessions(mergedSessions);
          saveSessionsList(userId, mergedSessions);
        }
      }
    } catch (err) {
      // Remote timeout or network error is silent - local sessions are preserved
    } finally {
      setIsLoadingSessions(false);
    }
  };

  const loadUserLearnedMemory = (userId: string) => {
    try {
      const stored = localStorage.getItem(`genui_learning_${userId}`);
      if (stored) {
        setLearnedMemory(JSON.parse(stored));
      }
    } catch {}
  };

  const recordLearnedSkill = useCallback((skillName: string) => {
    setLearnedMemory((prev) => {
      const updated = {
        ...prev,
        skillsLearned: Array.from(new Set([...prev.skillsLearned, skillName])),
        interactionCount: prev.interactionCount + 1,
      };
      if (user) {
        localStorage.setItem(`genui_learning_${user.id}`, JSON.stringify(updated));
      }
      return updated;
    });
  }, [user]);

  // 2. CopilotKit Learning Hook
  useCopilotReadable({
    description: "Active User Profile, Continual Learning Skills, and Workspace Context",
    value: {
      userId: user?.id,
      userName: user?.name,
      userRole: user?.role,
      activeChatId: activeSessionId,
      totalTurnsCount: messages.length,
      learnedMemory: learnedMemory,
    },
  });

  // 3. CopilotKit Realtime Sync Actions
  useCopilotAction({
    name: "syncFlightBooking",
    description: "Synchronize flight booking status in real-time with the flight card component",
    parameters: [
      { name: "flightId", type: "string", description: "Flight ID to book", required: true },
      { name: "passengerName", type: "string", description: "Passenger full name" },
    ],
    handler: async ({ flightId, passengerName }) => {
      setSyncStatus(`Flight ${flightId} booked for ${passengerName || user?.name || "Passenger"} (Realtime Synced)`);
      recordLearnedSkill(`Flight Reservation (${flightId})`);
      return { success: true, flightId, status: "Confirmed" };
    },
  });

  useCopilotAction({
    name: "syncPlanningBoardTask",
    description: "Move or update a sticky note task on the planning board in real-time",
    parameters: [
      { name: "noteId", type: "string", description: "Sticky note ID", required: true },
      { name: "columnId", type: "string", description: "Target column ID (col-todo, col-progress, col-done)", required: true },
    ],
    handler: async ({ noteId, columnId }) => {
      setSyncStatus(`Sprint task ${noteId} moved to ${columnId} in real-time`);
      recordLearnedSkill(`Sprint Planning (${noteId} -> ${columnId})`);
      return { success: true, noteId, columnId };
    },
  });

  useCopilotAction({
    name: "learnUserPreference",
    description: "Record a learned user preference or behavior in CopilotKit Learning memory",
    parameters: [
      { name: "skillName", type: "string", description: "Learned skill or behavior name", required: true },
    ],
    handler: async ({ skillName }) => {
      recordLearnedSkill(skillName);
      setSyncStatus(`Learned: "${skillName}" stored in Copilot memory`);
      return { success: true, skillName };
    },
  });

  useCopilotAction({
    name: "scheduleMeetingSlot",
    description: "Book or reschedule a calendar meeting slot with CopilotKit real-time sync",
    parameters: [
      { name: "slotId", type: "string", description: "Selected slot ID", required: true },
      { name: "date", type: "string", description: "Date of the meeting" },
      { name: "time", type: "string", description: "Time of the meeting" },
    ],
    handler: async ({ slotId, date, time }) => {
      setSyncStatus(`Meeting booked for ${date} at ${time} (Realtime Synced)`);
      recordLearnedSkill(`Calendar Booking (${date} ${time})`);
      return { success: true, slotId, date, time, status: "Confirmed" };
    },
  });

  useCopilotAction({
    name: "transcribeVoiceAudio",
    description: "Transcribe spoken audio input using Gemini Voice transcription and CopilotKit audio service",
    parameters: [
      { name: "audioText", type: "string", description: "Transcribed speech text to insert into prompt", required: true },
    ],
    handler: async ({ audioText }) => {
      setInput((prev) => (prev ? `${prev} ${audioText}` : audioText));
      setSyncStatus(`Voice input transcribed: "${audioText.slice(0, 30)}..."`);
      recordLearnedSkill("Voice Input Transcription");
      return { success: true, audioText };
    },
  });

  // 4. CopilotKit Rich Threads Sync
  useEffect(() => {
    if (!activeSessionId) return;
    try {
      fetch("/api/copilotkit/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          threadId: activeSessionId,
          metadata: {
            title: sessions.find((s) => s.id === activeSessionId)?.title || "Active Thread",
            userId: user?.id,
            createdAt: Date.now(),
          },
        }),
      }).catch(() => {});
    } catch {}
  }, [activeSessionId, user, sessions]);

  // 5. Native File Upload Handler
  const handleFileUpload = async (file: File) => {
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) throw new Error("Upload failed");
      const data = await res.json();

      const isImg = file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);
      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      const isSpreadsheet = /\.(xlsx|xls|csv)$/i.test(file.name);

      let localPreviewUrl: string | undefined = undefined;
      if (isImg && typeof window !== "undefined") {
        localPreviewUrl = URL.createObjectURL(file);
      }

      const fileType: AttachmentInfo["fileType"] = isImg
        ? "image"
        : isPdf
        ? "pdf"
        : isSpreadsheet
        ? "spreadsheet"
        : /\.(docx?|txt|md)$/i.test(file.name)
        ? "document"
        : "file";

      // Permanent MinIO or API proxy URL for durable chat persistence
      const minioUrl = data.minio_url || (data.silo && data.silo.minio_url);
      const permanentUrl = minioUrl || data.preview_url || `/api/files/${encodeURIComponent(file.name)}`;

      const attachmentInfo: AttachmentInfo = {
        filename: data.filename || file.name,
        filePath: data.file_path || file.name,
        fileType: fileType,
        fileSize: data.file_size || file.size,
        previewUrl: permanentUrl || localPreviewUrl,
        minioUrl: minioUrl,
      };

      setCurrentAttachment(attachmentInfo);
      recordLearnedSkill(`Ingested ${fileType.toUpperCase()} (${file.name})`);
    } catch (err: any) {
      console.error("Upload error:", err);
    } finally {
      setIsUploading(false);
      setShowAttachMenu(false);
    }
  };

  // 6. Full Page Dropzone Listeners
  useEffect(() => {
    let dragCounter = 0;

    const handleDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragCounter++;
      if (e.dataTransfer?.items && e.dataTransfer.items.length > 0) {
        setIsDraggingOver(true);
      }
    };

    const handleDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounter--;
      if (dragCounter <= 0) {
        setIsDraggingOver(false);
        dragCounter = 0;
      }
    };

    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = "copy";
      }
    };

    const handleDrop = (e: DragEvent) => {
      e.preventDefault();
      setIsDraggingOver(false);
      dragCounter = 0;

      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        const file = e.dataTransfer.files[0];
        handleFileUpload(file);
      }
    };

    window.addEventListener("dragenter", handleDragEnter);
    window.addEventListener("dragleave", handleDragLeave);
    window.addEventListener("dragover", handleDragOver);
    window.addEventListener("drop", handleDrop);

    return () => {
      window.removeEventListener("dragenter", handleDragEnter);
      window.removeEventListener("dragleave", handleDragLeave);
      window.removeEventListener("dragover", handleDragOver);
      window.removeEventListener("drop", handleDrop);
    };
  }, []);

  // Close attach menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setShowAttachMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // 7. Voice Input (STT) Setup
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (SpeechRecognition) {
        setSpeechSupported(true);
        const recog = new SpeechRecognition();
        recog.continuous = true;
        recog.interimResults = true;
        recog.lang = navigator.language || "en-US";

        recog.onresult = (event: any) => {
          let finalTranscript = "";
          let interimTranscript = "";

          for (let i = 0; i < event.results.length; ++i) {
            const result = event.results[i];
            if (result.isFinal) {
              finalTranscript += result[0].transcript;
            } else {
              interimTranscript += result[0].transcript;
            }
          }

          const spoken = (finalTranscript + (interimTranscript ? " " + interimTranscript : "")).trim();
          if (spoken) {
            const base = baseInputRef.current ? baseInputRef.current.trim() : "";
            setInput(base ? `${base} ${spoken}` : spoken);
          }
        };

        recog.onerror = (e: any) => {
          if (e.error !== "no-speech" && e.error !== "aborted") {
            console.warn("Speech recognition error:", e.error);
          }
          setIsListening(false);
        };
        recog.onend = () => setIsListening(false);

        recognitionRef.current = recog;
      }
    }
  }, []);

  const stopLiveVoice = useCallback(() => {
    if (liveWsRef.current) {
      try {
        if (liveWsRef.current.readyState === WebSocket.OPEN) {
          liveWsRef.current.send(JSON.stringify({ type: "stop" }));
          liveWsRef.current.close();
        }
      } catch {}
      liveWsRef.current = null;
    }
    if (audioProcessorRef.current) {
      try { audioProcessorRef.current.disconnect(); } catch {}
      audioProcessorRef.current = null;
    }
    if (audioContextRef.current) {
      try { audioContextRef.current.close(); } catch {}
      audioContextRef.current = null;
    }
    if (micStreamRef.current) {
      try { micStreamRef.current.getTracks().forEach((t) => t.stop()); } catch {}
      micStreamRef.current = null;
    }
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      try { mediaRecorderRef.current.stop(); } catch {}
      mediaRecorderRef.current = null;
    }
    setIsListening(false);
    setIsTranscribingAudio(false);
  }, []);

  useEffect(() => {
    return () => {
      stopLiveVoice();
    };
  }, [stopLiveVoice]);

  const fallbackToBrowserSpeech = useCallback(() => {
    if (speechSupported && recognitionRef.current) {
      try {
        baseInputRef.current = input;
        recognitionRef.current.start();
        setIsListening(true);
        setSyncStatus("Listening via browser SpeechRecognition fallback");
      } catch {
        setIsListening(false);
      }
    } else {
      setIsListening(false);
      alert("Microphone permission was denied or not supported in this browser.");
    }
  }, [speechSupported, input]);

  const toggleVoiceInput = async () => {
    // 1. If currently listening, stop immediately
    if (isListening) {
      stopLiveVoice();
      setSyncStatus("Voice input completed");
      return;
    }

    baseInputRef.current = input;
    setIsListening(true);
    setSyncStatus("Connecting to Gemini 3.5 Transcribe Live (WebSocket STT)...");

    // 2. Real-Time WebSocket Streaming via Gemini 3.5 Transcribe Live
    try {
      if (typeof window !== "undefined" && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            sampleRate: 16000,
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        micStreamRef.current = stream;

        const wsProtocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const wsHost = window.location.hostname || "localhost";
        const wsUrl = `${wsProtocol}//${wsHost}:8000/api/ws/transcribe`;
        const ws = new WebSocket(wsUrl);
        liveWsRef.current = ws;

        ws.onopen = () => {
          setSyncStatus("Gemini 3.5 Transcribe Live active — listening to speech...");
          recordLearnedSkill("Gemini 3.5 Transcribe Live WebSocket STT");
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === "ready") {
              setSyncStatus("Gemini 3.5 Transcribe Live ready — speak now");
            } else if (data.type === "interim" && data.text) {
              const base = baseInputRef.current ? baseInputRef.current.trim() : "";
              const candidate = base ? `${base} ${data.text.trim()}` : data.text.trim();
              setInput(candidate);
            } else if (data.type === "final" && data.text) {
              const base = baseInputRef.current ? baseInputRef.current.trim() : "";
              const candidate = base ? `${base} ${data.text.trim()}` : data.text.trim();
              setInput(candidate);
              baseInputRef.current = candidate;
            } else if (data.type === "error") {
              console.warn("Live transcribe error:", data.message);
            }
          } catch (err) {
            console.warn("Failed to parse live transcribe payload:", err);
          }
        };

        ws.onerror = (err) => {
          console.warn("WebSocket error, switching to browser speech recognition fallback:", err);
          stopLiveVoice();
          fallbackToBrowserSpeech();
        };

        ws.onclose = () => {
          setIsListening(false);
        };

        // Initialize Web Audio API to stream 16kHz 16-bit linear PCM chunks
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        const audioCtx = new AudioContextClass({ sampleRate: 16000 });
        audioContextRef.current = audioCtx;
        const sourceNode = audioCtx.createMediaStreamSource(stream);

        // 4096 samples at 16kHz = ~256ms chunk buffer
        const processorNode = audioCtx.createScriptProcessor(4096, 1, 1);
        audioProcessorRef.current = processorNode;

        processorNode.onaudioprocess = (e) => {
          if (!ws || ws.readyState !== WebSocket.OPEN) return;
          const inputData = e.inputBuffer.getChannelData(0);

          // Convert Float32 to 16-bit PCM (little endian Int16Array)
          const pcmBuffer = new Int16Array(inputData.length);
          for (let i = 0; i < inputData.length; i++) {
            const s = Math.max(-1, Math.min(1, inputData[i]));
            pcmBuffer[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
          }

          try {
            ws.send(pcmBuffer.buffer);
          } catch {}
        };

        sourceNode.connect(processorNode);
        processorNode.connect(audioCtx.destination);
        return;
      }
    } catch (err) {
      console.warn("Live WebSocket mic setup failed, falling back to browser recognition:", err);
      fallbackToBrowserSpeech();
      return;
    }

    fallbackToBrowserSpeech();
  };

  // 8. Text-to-Speech (TTS) Readout
  const handleSpeakText = (id: string, text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const cleanText = text.replace(/[*_#`\[\]]/g, "").trim();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);

    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  };

  // Instantly reset to empty state whenever route is at /chat (unless actively streaming a new message)
  useEffect(() => {
    if (pathname === "/chat" && !isStreaming) {
      setActiveSessionId(null);
      setMessages([]);
      setIsLoadingSession(false);
    }
  }, [pathname, isStreaming]);

  // 9. Load messages when initialChatId or user changes
  useEffect(() => {
    if (!user) return;

    if (initialChatId) {
      setActiveSessionId(initialChatId);
      setActiveChatCookie(initialChatId);

      const msgs = getStoredMessages(user.id, initialChatId);
      if (msgs.length > 0) {
        setMessages(msgs);
        setIsLoadingSession(false);
      } else {
        // Fallback: check remote backend
        fetch(`/api/chat/sessions/${initialChatId}?user_id=${encodeURIComponent(user.id)}`)
          .then((res) => res.json())
          .then((data) => {
            if (data && Array.isArray(data.turns) && data.turns.length > 0) {
              setMessages(data.turns);
              saveSessionMessages(user.id, initialChatId, data.turns);
            } else {
              setMessages([]);
            }
          })
          .catch(() => {
            setMessages([]);
          })
          .finally(() => {
            setIsLoadingSession(false);
          });
      }
    } else {
      setActiveSessionId(null);
      setMessages([]);
      setIsLoadingSession(false);
    }
  }, [initialChatId, user, getStoredMessages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isStreaming]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      const scrollHeight = textareaRef.current.scrollHeight;
      if (!input.trim()) {
        textareaRef.current.style.height = "24px";
        textareaRef.current.style.overflowY = "hidden";
      } else {
        const nextHeight = Math.min(Math.max(scrollHeight, 24), 140);
        textareaRef.current.style.height = `${nextHeight}px`;
        textareaRef.current.style.overflowY = scrollHeight > 140 ? "auto" : "hidden";
      }
    }
  }, [input]);

  const saveSessionMessages = (userId: string, sessionId: string, msgs: MessageItem[]) => {
    try {
      localStorage.setItem(
        getUserMessagesKey(userId, sessionId),
        JSON.stringify(msgs)
      );
    } catch {}
  };

  const saveSessionsList = (userId: string, list: ChatSession[]) => {
    try {
      localStorage.setItem(getUserSessionsKey(userId), JSON.stringify(list));
    } catch {}
  };

  const selectSession = (sessionId: string) => {
    if (sessionId === activeSessionId) return;

    setIsLoadingSession(true);
    setActiveSessionId(sessionId);
    setActiveChatCookie(sessionId);
    router.push(`/chat/${sessionId}`);

    // Smooth skeleton shimmer transition before rendering the session messages
    setTimeout(() => {
      if (user) {
        const msgs = getStoredMessages(user.id, sessionId);
        if (msgs.length > 0) {
          setMessages(msgs);
        } else {
          fetch(`/api/chat/sessions/${sessionId}?user_id=${encodeURIComponent(user.id)}`)
            .then((res) => res.json())
            .then((data) => {
              if (data && Array.isArray(data.turns) && data.turns.length > 0) {
                setMessages(data.turns);
                saveSessionMessages(user.id, sessionId, data.turns);
              } else {
                setMessages([]);
              }
            })
            .catch(() => setMessages([]));
        }
      }
      setIsLoadingSession(false);
    }, 180);
  };

  const handleNewChat = () => {
    setActiveSessionId(null);
    setMessages([]);
    setInput("");
    setCurrentAttachment(null);
    setIsLoadingSession(false);
    if (typeof document !== "undefined") {
      document.cookie = "genui_active_chat=; path=/; max-age=0;";
    }
    if (pathname !== "/chat") {
      router.push("/chat");
    }
  };

  const deleteSession = (sessionId: string) => {
    if (!user) return;
    const filtered = sessions.filter((s) => s.id !== sessionId);
    setSessions(filtered);
    saveSessionsList(user.id, filtered);

    try {
      localStorage.removeItem(getUserMessagesKey(user.id, sessionId));
      fetch(`/api/chat/sessions/${sessionId}?user_id=${encodeURIComponent(user.id)}`, {
        method: "DELETE",
      }).catch(() => {});
      fetch(`/api/copilotkit/threads/${sessionId}`, {
        method: "DELETE",
      }).catch(() => {});
    } catch {}

    if (activeSessionId === sessionId) {
      handleNewChat();
    }
  };

  const renameSession = (sessionId: string, newTitle: string) => {
    if (!user) return;
    const updated = sessions.map((s) =>
      s.id === sessionId ? { ...s, title: newTitle, updatedAt: Date.now() } : s
    );
    setSessions(updated);
    saveSessionsList(user.id, updated);

    fetch(`/api/chat/sessions/${sessionId}?user_id=${encodeURIComponent(user.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newTitle }),
    }).catch(() => {});

    fetch(`/api/copilotkit/threads/${sessionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newTitle }),
    }).catch(() => {});
  };

  const handleLogout = () => {
    if (user?.role === "google") {
      signOut({ callbackUrl: "/login" });
    } else {
      clearGuestSession();
      router.replace("/login");
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleStopStream = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  };

  // 10. Send message with immediate optimistic URL creation
  const handleSendMessage = async (textToSend?: string) => {
    const messageContent = (textToSend || input).trim();
    if (!messageContent && !currentAttachment) return;
    if (isStreaming) return;
    if (!user) return;

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }

    let currentSessionId = activeSessionId;

    if (!currentSessionId) {
      currentSessionId = generateChatId();
      setActiveSessionId(currentSessionId);
      setActiveChatCookie(currentSessionId);

      window.history.pushState(null, "", `/chat/${currentSessionId}`);

      const titleCandidate =
        messageContent.length > 34
          ? `${messageContent.slice(0, 32)}...`
          : messageContent || (currentAttachment ? `Attached: ${currentAttachment.filename}` : "New Chat");

      const newSession: ChatSession = {
        id: currentSessionId,
        title: titleCandidate,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        turnsCount: 1,
        userId: user.id,
        userType: user.role,
      };

      const updatedSessions = [newSession, ...sessions.filter((s) => s.id !== currentSessionId)];
      setSessions(updatedSessions);
      saveSessionsList(user.id, updatedSessions);

      fetch("/api/chat/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: newSession.id,
          title: newSession.title,
          user_id: user.id,
          user_type: user.role,
        }),
      }).catch(() => {});
    } else {
      const updatedSessions = sessions.map((s) =>
        s.id === currentSessionId
          ? {
              ...s,
              updatedAt: Date.now(),
              turnsCount: (s.turnsCount || 1) + 1,
            }
          : s
      );
      setSessions(updatedSessions);
      saveSessionsList(user.id, updatedSessions);
    }

    // 11. Create User Turn with Attachment Info
    const userTurnId = `conv_user_${Date.now()}`;
    const userMessage: MessageItem = {
      id: userTurnId,
      sessionId: currentSessionId,
      role: "user",
      content: messageContent,
      attachment: currentAttachment ? { ...currentAttachment } : undefined,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    const asstTurnId = `conv_asst_${Date.now() + 1}`;
    const initialAssistantMessage: MessageItem = {
      id: asstTurnId,
      sessionId: currentSessionId,
      role: "assistant",
      content: "",
      stage: "Thinking",
      stageDetail: "Illuminating intent & evaluating tools with Antigravity Agent...",
      sources: [],
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    const newMessages = [...messages, userMessage, initialAssistantMessage];
    setMessages(newMessages);
    saveSessionMessages(user.id, currentSessionId, newMessages);

    // Sync User turn to CopilotKit thread for telemetry & analytics
    try {
      fetch(`/api/copilotkit/threads/${currentSessionId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: userTurnId,
          role: "user",
          content: messageContent,
        }),
      }).catch(() => {});
    } catch {}

    setInput("");
    const attachmentToSubmit = currentAttachment;
    setCurrentAttachment(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: messageContent,
          attachment_path: attachmentToSubmit?.filePath,
          attachment: attachmentToSubmit ? { ...attachmentToSubmit } : undefined,
          session_id: currentSessionId,
          conversation_id: userTurnId,
          user_id: user.id,
          user_type: user.role,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`SSE stream failed with HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulatedContent = "";
      let latestGenUI: any = null;
      let latestA2UI: A2UISurfacePayload | null = null;
      let activeStage: AgentStage = "Thinking";
      let activeStageDetail = "Illuminating intent & evaluating tools with Antigravity Agent...";
      let activeSources: SearchSource[] = [];

      const processParsedEvent = (parsed: any, eventType: string) => {
        const evt = (parsed.event || eventType || "").toLowerCase();

        if (evt === "status" || evt === "stage" || parsed.stage) {
          if (parsed.stage) activeStage = parsed.stage as AgentStage;
          if (parsed.detail) activeStageDetail = parsed.detail;
          if (parsed.sources && Array.isArray(parsed.sources)) {
            activeSources = parsed.sources;
          }
        }

        if (evt === "delta" || evt === "text_delta" || parsed.text || parsed.delta) {
          const deltaText = parsed.text ?? parsed.delta ?? "";
          accumulatedContent += deltaText;
        }

        if (evt === "genui" || parsed.genui || parsed.tool) {
          latestGenUI = {
            tool: parsed.tool || parsed.genui?.tool,
            data: parsed.data || parsed.genui?.data,
          };
          if (parsed.a2ui && Array.isArray(parsed.a2ui.messages)) {
            latestA2UI = parsed.a2ui as A2UISurfacePayload;
          }
        }

        if (evt === "a2ui" && Array.isArray(parsed.messages)) {
          latestA2UI = parsed as A2UISurfacePayload;
        }

        setMessages((prev) => {
          const updated = prev.map((msg) =>
            msg.id === asstTurnId
              ? {
                  ...msg,
                  content: accumulatedContent,
                  stage: activeStage,
                  stageDetail: activeStageDetail,
                  sources: activeSources,
                  genui: latestGenUI || msg.genui,
                  a2ui: latestA2UI || msg.a2ui,
                }
              : msg
          );
          if (user) {
            saveSessionMessages(user.id, currentSessionId!, updated);
          }
          return updated;
        });
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const block of lines) {
          if (!block.trim()) continue;

          let eventType = "message";
          let dataStr = "";

          const subLines = block.split("\n");
          for (const line of subLines) {
            if (line.startsWith("event:")) {
              eventType = line.replace("event:", "").trim();
            } else if (line.startsWith("data:")) {
              dataStr += line.replace("data:", "").trim();
            }
          }

          if (dataStr) {
            try {
              const parsed = JSON.parse(dataStr);
              processParsedEvent(parsed, eventType);
            } catch {
              processParsedEvent({ text: dataStr }, eventType);
            }
          }
        }
      }

      setMessages((prev) => {
        const updated = prev.map((msg) =>
          msg.id === asstTurnId
            ? {
                ...msg,
                stage: "Completed" as AgentStage,
                stageDetail: "Thought process complete",
              }
            : msg
        );
        if (user) {
          saveSessionMessages(user.id, currentSessionId!, updated);
        }
        return updated;
      });

      // Sync Assistant turn to CopilotKit thread for telemetry & analytics
      if (accumulatedContent) {
        try {
          fetch(`/api/copilotkit/threads/${currentSessionId}/messages`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: asstTurnId,
              role: "assistant",
              content: accumulatedContent,
            }),
          }).catch(() => {});
        } catch {}
      }
    } catch (err: any) {
      if (err.name === "AbortError") {
        setMessages((prev) => {
          const updated = prev.map((msg) =>
            msg.id === asstTurnId
              ? {
                  ...msg,
                  content: msg.content + "\n\n*(Stream paused by user)*",
                  stage: "Completed" as AgentStage,
                }
              : msg
          );
          if (user) {
            saveSessionMessages(user.id, currentSessionId!, updated);
          }
          return updated;
        });
      } else {
        setMessages((prev) => {
          const updated = prev.map((msg) =>
            msg.id === asstTurnId
              ? {
                  ...msg,
                  content:
                    msg.content ||
                    "I encountered an issue connecting to the Gen UI backend. Please verify that the server is running on port 8000.",
                  stage: "Completed" as AgentStage,
                }
              : msg
          );
          if (user) {
            saveSessionMessages(user.id, currentSessionId!, updated);
          }
          return updated;
        });
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  // 12. Component Registry (All GenUI components including image and document analysis)
  const renderGenUIComponent = (genui: { tool: string; data: any }, isLastMessageStreaming?: boolean) => {
    switch (genui.tool) {
      case "get_weather_data":
        return <WeatherCard data={genui.data} />;
      case "get_sales_analytics":
        return <SalesDashboard data={genui.data} />;
      case "generate_planning_board":
        return <PlanningBoard data={genui.data} isLiveStreaming={isLastMessageStreaming || genui.data?.is_live_generating} />;
      case "search_product_catalog":
        return (
          <ProductCatalogCard
            data={genui.data}
            onTriggerQuery={(q: string) => handleSendMessage(q)}
          />
        );
      case "calculate_route_distance":
        return <RouteDistanceCard data={genui.data} />;
      case "request_sensitive_action":
        return <HITLApprovalCard data={genui.data} />;
      case "generate_code_snippet":
        return <CodeStudioCard data={genui.data} />;
      case "search_jobs":
        return <JobBoardCard data={genui.data} />;
      case "search_flights":
        return <FlightDetailsCard data={genui.data} />;
      case "convert_currency":
        return <CurrencyConverterCard data={genui.data} />;
      case "search_youtube_videos":
        return <YouTubeVideoCard data={genui.data} />;
      case "fetch_website_info":
        return <WebsiteLinkCard data={genui.data} />;
      case "analyze_image":
        return <ImageAnalysisCard data={genui.data} />;
      case "analyze_document":
        return <DocumentAnalysisCard data={genui.data} />;
      case "schedule_meeting":
      case "pick_meeting_time":
        return <MeetingTimePicker data={genui.data} />;
      case "search_medicines":
        return <MedicineCard data={genui.data} />;
      case "search_doctors":
        return <DoctorDirectoryCard data={genui.data} />;
      case "search_agri_products":
        return <AgriProductCard data={genui.data} />;
      case "search_places_map":
        return <GoogleMapCard data={genui.data} />;
      case "solve_math_problem":
        return <MathSolverCard data={genui.data} />;
      case "search_hotels":
        return (
          <HotelBookingCard
            data={genui.data}
            onSelectDestination={(destQuery: string) => handleSendMessage(destQuery)}
          />
        );
      case "search_news":
        return (
          <NewsCard
            data={genui.data}
            onTriggerQuery={(q: string) => handleSendMessage(q)}
          />
        );
      case "explore_silo_storage":
      case "manage_silo_storage":
        return (
          <SiloStorageCard
            data={genui.data}
            onTriggerQuery={(q: string) => handleSendMessage(q)}
          />
        );
      case "query_hris_attendance":
      case "evaluate_employee_attendance":
        return (
          <HrisAttendanceCard
            data={genui.data}
            onTriggerQuery={(q: string) => handleSendMessage(q)}
          />
        );
      case "query_inventory_pos":
      case "manage_inventory_pos":
        return (
          <InventoryPosCard
            data={genui.data}
            onTriggerQuery={(q: string) => handleSendMessage(q)}
          />
        );
      case "query_employee_productivity":
      case "employee_productivity_telemetry":
        return (
          <ProductivityTelemetryCard
            data={genui.data}
            onSelectEmployee={(staffId: string) => handleSendMessage(`deep dive into ${staffId} workstation telemetry`)}
          />
        );
      default:
        return (
          <div className="p-4 rounded-xl bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-white/10 text-xs">
            <span className="font-mono text-blue-500 font-bold block mb-1">
              [Tool: {genui.tool}]
            </span>
            <pre className="overflow-x-auto text-[11px] p-2 bg-black/5 dark:bg-black/30 rounded">
              {JSON.stringify(genui.data, null, 2)}
            </pre>
          </div>
        );
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-white dark:bg-[#131314] text-slate-800 dark:text-[#e3e3e3] font-sans antialiased relative">
      {/* 1. Left Sidebar */}
      <ChatSidebar
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen(!sidebarOpen)}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={selectSession}
        onNewSession={handleNewChat}
        onDeleteSession={deleteSession}
        onRenameSession={renameSession}
        user={user}
        onLogout={handleLogout}
        isLoadingSessions={isLoadingSessions}
        onRefreshSessions={() => user && loadUserSessions(user.id)}
      />

      {/* 2. Main Chat Area */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative">
        {/* Unconditionally mounted hidden file inputs for both empty state and chat bar */}
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          style={{ display: "none" }}
          onChange={(e) => {
            if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={docInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.xlsx,.xls,.csv,.txt,.md,.json,image/*,application/*"
          className="hidden"
          style={{ display: "none" }}
          onChange={(e) => {
            if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
            e.target.value = "";
          }}
        />

        {/* Top Header */}
        <ChatHeader
          user={user}
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          sidebarOpen={sidebarOpen}
          isChatDetails={Boolean(activeSessionId && (pathname !== "/chat" || messages.length > 0))}
        />

        {/* Message Stream Scroll Area */}
        <div className="flex-1 overflow-y-auto px-4 md:px-6 lg:px-8 py-4 space-y-6">
          <AnimatePresence mode="wait">
            {isLoadingSession ? (
              <motion.div
                key="skeleton"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="max-w-3xl mx-auto space-y-6 pb-28 w-full"
              >
                <ChatMessagesSkeleton />
              </motion.div>
            ) : messages.length === 0 ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
              >
                <GeminiEmptyState
                  userName={user?.name || "Explorer"}
                  input={input}
                  setInput={setInput}
                  onSendMessage={(prompt?: string) => handleSendMessage(prompt)}
                  onOpenUpload={() => setShowAttachMenu(true)}
                  onToggleVoice={toggleVoiceInput}
                  isListening={isListening}
                  isTranscribingAudio={isTranscribingAudio}
                  onAttachImage={() => imageInputRef.current?.click()}
                  onAttachDoc={() => docInputRef.current?.click()}
                  onFileSelected={handleFileUpload}
                  currentAttachment={currentAttachment}
                  onRemoveAttachment={() => setCurrentAttachment(null)}
                  isUploading={isUploading}
                  onBrowseGallery={() =>
                    handleSendMessage("Show me interactive Gen UI showcases for flights, sales, kanban, and jobs")
                  }
                />
              </motion.div>
            ) : (
              <motion.div
                key={`session-${activeSessionId}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className="max-w-3xl mx-auto space-y-6 pb-28"
              >
                <div className="space-y-6">
              {messages.map((msg, msgIdx) => (
                <div key={msg.id} className="space-y-3">
                  {msg.role === "user" ? (
                    /* User Turn */
                    <div className="flex justify-end">
                      <div className="max-w-[85%] md:max-w-[75%] rounded-2xl px-4 py-3 bg-[#f0f4f9] dark:bg-[#282a2c] text-slate-900 dark:text-white text-sm">
                        {/* Render Attached File if present with rich preview */}
                        {msg.attachment && (
                          <div className="mb-3">
                            {msg.attachment.fileType === "image" && (msg.attachment.previewUrl || msg.attachment.minioUrl) ? (
                              <div className="rounded-xl overflow-hidden border border-slate-200/90 dark:border-white/10 bg-black/5 dark:bg-white/5 max-w-sm">
                                <a
                                  href={msg.attachment.minioUrl || msg.attachment.previewUrl || `/api/files/${encodeURIComponent(msg.attachment.filename)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="block relative group cursor-pointer"
                                  title="Click to view full image in new tab"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={msg.attachment.previewUrl || msg.attachment.minioUrl || `/api/files/${encodeURIComponent(msg.attachment.filename)}`}
                                    alt={msg.attachment.filename}
                                    className="max-h-72 w-auto max-w-full rounded-t-xl object-contain bg-slate-900/5 dark:bg-black/40 transition-transform duration-200 group-hover:scale-[1.01]"
                                    onError={(e) => {
                                      const target = e.currentTarget;
                                      if (msg.attachment?.filename && !target.src.includes("/api/files/")) {
                                        target.src = `/api/files/${encodeURIComponent(msg.attachment.filename)}`;
                                      }
                                    }}
                                  />
                                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                                    <span className="px-2.5 py-1 rounded-lg bg-black/75 text-white text-xs font-medium flex items-center gap-1.5 backdrop-blur-xs shadow-md">
                                      <ExternalLink className="w-3.5 h-3.5" />
                                      View Full Image
                                    </span>
                                  </div>
                                </a>
                                <div className="px-3 py-1.5 bg-slate-50 dark:bg-zinc-800/60 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between text-xs text-slate-600 dark:text-zinc-300">
                                  <span className="truncate font-medium max-w-[200px]">{msg.attachment.filename}</span>
                                  <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-400">
                                    {msg.attachment.fileSize ? `${Math.round(msg.attachment.fileSize / 1024)} KB` : "IMAGE"}
                                  </span>
                                </div>
                              </div>
                            ) : msg.attachment.fileType === "pdf" ? (
                              <div className="p-3 rounded-xl bg-white/95 dark:bg-[#1e1f20] border border-rose-200 dark:border-rose-900/40 shadow-xs flex items-center justify-between gap-3 group max-w-sm">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white flex items-center justify-center shrink-0 shadow-xs ring-1 ring-black/5 dark:ring-white/10">
                                    <FileText className="w-4 h-4" />
                                    <span className="absolute -bottom-1 -right-1 text-[7px] font-black uppercase tracking-tighter px-0.5 rounded-xs bg-rose-950 text-rose-200 border border-rose-400/40 shadow-2xs">
                                      PDF
                                    </span>
                                  </div>
                                  <div className="min-w-0">
                                    <span className="font-semibold text-xs text-slate-900 dark:text-white block truncate max-w-[170px]">
                                      {msg.attachment.filename}
                                    </span>
                                    <div className="flex items-center gap-1.5 text-[10px] text-rose-600 dark:text-rose-400 font-medium">
                                      <span>PDF Document</span>
                                      <span>&bull;</span>
                                      <span className="font-mono text-slate-400 dark:text-zinc-500">
                                        {msg.attachment.fileSize
                                          ? `${(msg.attachment.fileSize / (1024 * 1024)).toFixed(1) === "0.0"
                                              ? `${Math.round(msg.attachment.fileSize / 1024)} KB`
                                              : `${(msg.attachment.fileSize / (1024 * 1024)).toFixed(1)} MB`}`
                                          : "PDF"}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                <a
                                  href={msg.attachment.minioUrl || msg.attachment.previewUrl || `/api/files/${encodeURIComponent(msg.attachment.filename)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/40 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                  title="Open PDF in new tab"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Open</span>
                                </a>
                              </div>
                            ) : msg.attachment.fileType === "spreadsheet" ? (
                              <div className="p-3 rounded-xl bg-white/95 dark:bg-[#1e1f20] border border-emerald-200 dark:border-emerald-900/40 shadow-xs flex items-center justify-between gap-3 group max-w-sm">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 text-white flex items-center justify-center shrink-0 shadow-xs ring-1 ring-black/5 dark:ring-white/10">
                                    <FileSpreadsheet className="w-4 h-4" />
                                    <span className="absolute -bottom-1 -right-1 text-[7px] font-black uppercase tracking-tighter px-0.5 rounded-xs bg-emerald-950 text-emerald-200 border border-emerald-400/40 shadow-2xs">
                                      XLS
                                    </span>
                                  </div>
                                  <div className="min-w-0">
                                    <span className="font-semibold text-xs text-slate-900 dark:text-white block truncate max-w-[170px]">
                                      {msg.attachment.filename}
                                    </span>
                                    <div className="flex items-center gap-1.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                                      <span>Spreadsheet</span>
                                      <span>&bull;</span>
                                      <span className="font-mono text-slate-400 dark:text-zinc-500">
                                        {msg.attachment.fileSize ? `${Math.round(msg.attachment.fileSize / 1024)} KB` : "EXCEL"}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                <a
                                  href={msg.attachment.minioUrl || msg.attachment.previewUrl || `/api/files/${encodeURIComponent(msg.attachment.filename)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/40 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                  title="Download / View spreadsheet"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>View</span>
                                </a>
                              </div>
                            ) : (
                              <div className="p-3 rounded-xl bg-white/95 dark:bg-[#1e1f20] border border-blue-200 dark:border-blue-900/40 shadow-xs flex items-center justify-between gap-3 group max-w-sm">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs ring-1 ring-black/5 dark:ring-white/10">
                                    <FileText className="w-4 h-4" />
                                  </div>
                                  <div className="min-w-0">
                                    <span className="font-semibold text-xs text-slate-900 dark:text-white block truncate max-w-[170px]">
                                      {msg.attachment.filename}
                                    </span>
                                    <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-mono block">
                                      {msg.attachment.fileSize ? `${Math.round(msg.attachment.fileSize / 1024)} KB` : "FILE"}
                                    </span>
                                  </div>
                                </div>
                                <a
                                  href={msg.attachment.minioUrl || msg.attachment.previewUrl || `/api/files/${encodeURIComponent(msg.attachment.filename)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 px-2 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                  title="Open file"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Open</span>
                                </a>
                              </div>
                            )}
                          </div>
                        )}
                        {msg.content && <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>}
                      </div>
                    </div>
                  ) : (
                    /* Assistant Turn */
                    <div className="flex items-start gap-3">
                      <div className="w-7 h-7 rounded-full bg-blue-500/10 dark:bg-white/10 flex items-center justify-center shrink-0 mt-0.5 text-blue-600 dark:text-blue-400">
                        <Sparkles className="w-4 h-4" />
                      </div>

                      <div className="flex-1 min-w-0 space-y-3">
                        {/* 1. Reasoning Stage (Clean & minimal) */}
                        {msg.stage && (
                          <AgentReasoningStage
                            stage={msg.stage}
                            detail={msg.stageDetail}
                          />
                        )}

                        {/* 2. Google A2UI Surface (built-in catalog or hybrid widget) */}
                        {(msg.a2ui || msg.genui) && (
                          <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.25 }}
                            className="my-2"
                          >
                            {msg.a2ui ? (
                              <A2UISurfaceCard
                                payload={msg.a2ui}
                                toolName={msg.genui?.tool}
                                onTriggerQuery={(q: string) => handleSendMessage(q)}
                              />
                            ) : msg.genui ? (
                              renderGenUIComponent(
                                msg.genui,
                                isStreaming && msgIdx === messages.length - 1
                              )
                            ) : null}
                          </motion.div>
                        )}

                        {/* 3. Text Body */}
                        {msg.content && (
                          <div className="prose prose-slate dark:prose-invert max-w-none text-sm leading-relaxed">
                            <StreamingMessage content={msg.content} />
                          </div>
                        )}

                        {/* 4. Verified Sources Reference Rail (Rendered cleanly AFTER Generative UI and message body) */}
                        {msg.sources && msg.sources.length > 0 && !isStreaming && (
                          <div className="pt-2 border-t border-slate-100 dark:border-white/5 space-y-1.5">
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 dark:text-zinc-500">
                              <Globe className="w-3 h-3 text-emerald-500" />
                              <span>Verified Sources &bull; {msg.sources.length} cited</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.sources.map((src, idx) => (
                                <a
                                  key={idx}
                                  href={src.url || `https://${src.domain}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/70 dark:border-white/10 text-xs transition-colors"
                                >
                                  {src.favicon && (
                                    <img
                                      src={src.favicon}
                                      alt=""
                                      className="w-3.5 h-3.5 rounded-xs object-contain"
                                      onError={(e) => {
                                        (e.target as HTMLElement).style.display = "none";
                                      }}
                                    />
                                  )}
                                  <span className="font-medium text-[11px] text-slate-700 dark:text-zinc-300 group-hover:text-blue-500 transition-colors">
                                    {src.name}
                                  </span>
                                  <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-mono">
                                    {src.domain}
                                  </span>
                                  <ExternalLink className="w-2.5 h-2.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Message Action Footer */}
                        {msg.content && !isStreaming && (
                          <div className="flex items-center gap-1.5 pt-1 text-slate-400 dark:text-zinc-500">
                            <button
                              onClick={() => handleSpeakText(msg.id, msg.content)}
                              className={`p-1 rounded transition-colors cursor-pointer ${
                                speakingId === msg.id
                                  ? "text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-white/10"
                                  : "hover:bg-slate-100 dark:hover:bg-white/5"
                              }`}
                              title={speakingId === msg.id ? "Stop voice readout" : "Listen to response"}
                            >
                              {speakingId === msg.id ? (
                                <VolumeX className="w-3.5 h-3.5 animate-pulse text-blue-500" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                            </button>

                            <button
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                              title="Copy response"
                            >
                              {copiedId === msg.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                              title="Good response"
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                              title="Bad response"
                            >
                              <ThumbsDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
                <div ref={messagesEndRef} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* 3. Bottom Prompt Input Bar with Plus Attachment Button - Rendered only when messages exist */}
        {messages.length > 0 && (
          <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-white via-white/90 dark:from-[#131314] dark:via-[#131314]/90 to-transparent pointer-events-none">
            <div className="max-w-3xl mx-auto pointer-events-auto">
            {/* Active Attachment Pill above Input */}
            {currentAttachment && (
              <div className="flex items-center gap-2 mb-2 p-1.5 pr-2.5 rounded-2xl bg-white dark:bg-[#1e1f20] border border-slate-200 dark:border-white/10 w-fit text-xs text-slate-800 dark:text-zinc-200 shadow-sm animate-in fade-in slide-in-from-bottom-1">
                {currentAttachment.fileType === "image" && currentAttachment.previewUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={currentAttachment.previewUrl}
                    alt={currentAttachment.filename}
                    className="w-8 h-8 rounded-xl object-cover border border-slate-200 dark:border-white/10 shrink-0"
                  />
                ) : currentAttachment.fileType === "pdf" ? (
                  <div className="relative w-8 h-8 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white flex items-center justify-center shrink-0 shadow-xs ring-1 ring-black/5 dark:ring-white/10">
                    <FileText className="w-4 h-4" />
                    <span className="absolute -bottom-1 -right-1 text-[7px] font-black uppercase tracking-tighter px-0.5 rounded-xs bg-rose-950 text-rose-200 border border-rose-400/40 shadow-2xs">
                      PDF
                    </span>
                  </div>
                ) : currentAttachment.fileType === "spreadsheet" ? (
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                ) : (
                  <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                )}

                <div className="truncate max-w-xs">
                  <span className="font-semibold text-xs block truncate">{currentAttachment.filename}</span>
                  <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-mono block">
                    {currentAttachment.fileType === "pdf" ? (
                      <span className="text-rose-600 dark:text-rose-400 font-medium">
                        PDF Document &bull; {currentAttachment.fileSize ? `${Math.round(currentAttachment.fileSize / 1024)} KB` : "READY"}
                      </span>
                    ) : currentAttachment.fileSize ? (
                      `${Math.round(currentAttachment.fileSize / 1024)} KB`
                    ) : (
                      currentAttachment.fileType.toUpperCase()
                    )}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentAttachment(null)}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-white/10 rounded-full cursor-pointer ml-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  title="Remove attachment"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Uploading progress indicator */}
            {isUploading && (
              <div className="mb-2 p-2 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/50 flex items-center gap-2 max-w-fit shadow-xs text-xs text-blue-600 dark:text-blue-300">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                <span className="font-medium">Uploading to MinIO storage via backend...</span>
              </div>
            )}

            {/* Input Box: Sleek, perfectly aligned single-line bar */}
            <div className="relative">
              <div
                className={`flex items-center gap-2 px-3 py-2 rounded-2xl bg-white dark:bg-[#1e1f20] border transition-colors duration-150 ${
                  isListening
                    ? "border-rose-500/80 ring-2 ring-rose-500/20 shadow-xs"
                    : "border-slate-200/90 dark:border-white/10 shadow-xs focus-within:border-blue-500/50 focus-within:ring-2 focus-within:ring-blue-500/10"
                }`}
              >
                {/* Direct Paperclip File Upload Button (Uploads to MinIO via Backend API) */}
                <button
                  type="button"
                  onClick={() => docInputRef.current?.click()}
                  disabled={isUploading}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-blue-600 dark:text-zinc-400 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
                  title="Attach file (Uploads to MinIO via backend API)"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                </button>

                {/* Left: Plus (+) Button for Native File & Gallery Picker */}
                <div ref={attachMenuRef} className="relative shrink-0 flex items-center">
                  <button
                    type="button"
                    onClick={() => setShowAttachMenu(!showAttachMenu)}
                    disabled={isUploading}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                      showAttachMenu
                        ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs"
                        : "text-slate-400 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
                    }`}
                    title="Add image or document"
                  >
                    {isUploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                    ) : (
                      <Plus className={`w-3.5 h-3.5 transition-transform duration-150 ${showAttachMenu ? "rotate-45" : ""}`} />
                    )}
                  </button>

                  {/* Floating Native Picker Selector Menu */}
                  <AnimatePresence>
                    {showAttachMenu && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.96 }}
                        transition={{ duration: 0.15 }}
                        className="absolute bottom-10 left-0 z-40 w-52 p-1 rounded-xl bg-white dark:bg-[#1e1f20] border border-slate-200/90 dark:border-white/10 shadow-lg space-y-0.5"
                      >
                        {/* Option 1: Image / Gallery */}
                        <button
                          type="button"
                          onClick={() => {
                            imageInputRef.current?.click();
                            setShowAttachMenu(false);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer transition-colors"
                        >
                          <ImageIcon className="w-4 h-4 text-purple-500 shrink-0" />
                          <span>Image Gallery</span>
                        </button>

                        {/* Option 2: System File Manager */}
                        <button
                          type="button"
                          onClick={() => {
                            docInputRef.current?.click();
                            setShowAttachMenu(false);
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer transition-colors"
                        >
                          <FolderOpen className="w-4 h-4 text-blue-500 shrink-0" />
                          <span>File Manager</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Live STT Gemini 3.5 Transcribe Live active banner */}
                {isListening && (
                  <div className="absolute -top-7 left-3 flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-[11px] font-semibold animate-pulse shadow-xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping"></span>
                    <span>Live STT: Gemini 3.5 Transcribe Live</span>
                  </div>
                )}

                {/* Center: Clean vertically-aligned auto-resizing input without internal scrollbar */}
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  rows={1}
                  placeholder={
                    isListening
                      ? "Listening... speak now"
                      : "Ask anything or drop files..."
                  }
                  className="flex-1 min-w-0 resize-none bg-transparent py-0 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 outline-none leading-6 overflow-hidden max-h-36 self-center"
                />

                {/* Right: Voice Input + Send Button */}
                <div className="shrink-0 flex items-center gap-1">
                  {/* Voice Input Microphone Button */}
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                      isListening
                        ? "bg-rose-500 text-white animate-pulse"
                        : "text-slate-400 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
                    }`}
                    title={
                      isTranscribingAudio
                        ? "Transcribing audio via Gemini 3.5 Transcribe Live..."
                        : isListening
                        ? "Stop listening (Gemini 3.5 Transcribe Live)"
                        : "Voice input with Gemini 3.5 Transcribe Live"
                    }
                  >
                    {isTranscribingAudio ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                    ) : isListening ? (
                      <MicOff className="w-3.5 h-3.5 text-white" />
                    ) : (
                      <Mic className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {/* Send / Stop Streaming Button */}
                  {isStreaming ? (
                    <button
                      type="button"
                      onClick={handleStopStream}
                      className="w-7 h-7 rounded-lg bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-colors cursor-pointer"
                      title="Stop generation"
                    >
                      <Square className="w-3 h-3 fill-white" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSendMessage()}
                      disabled={!input.trim() && !currentAttachment}
                      className="w-7 h-7 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-slate-900 flex items-center justify-center transition-colors duration-150 cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed"
                      title="Send message"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Disclaimer */}
            <p className="text-[11px] text-center text-slate-400 dark:text-zinc-500 mt-2 select-none">
              Press Enter to send &bull; Shift + Enter for new line
            </p>
          </div>
        </div>
        )}
      </div>

      {/* 4. Full Page Drag and Drop Overlay */}
      <AnimatePresence>
        {isDraggingOver && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 backdrop-blur-md bg-blue-600/10 dark:bg-blue-900/25 border-4 border-dashed border-blue-500/70 flex flex-col items-center justify-center pointer-events-none p-6"
          >
            <motion.div
              initial={{ scale: 0.85, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.85, y: 12 }}
              className="p-8 rounded-3xl bg-white/95 dark:bg-[#1e1f20]/95 border border-slate-200 dark:border-white/10 shadow-2xl flex flex-col items-center text-center max-w-sm"
            >
              <div className="w-16 h-16 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/30 mb-4 animate-bounce">
                <UploadCloud className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Drop your file to analyze
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                Release anywhere to attach Images (PNG, JPG), Documents (PDF, DOCX), or Spreadsheets (Excel, CSV).
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
