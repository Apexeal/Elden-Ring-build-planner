import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cpu,
  GripHorizontal,
  MessageSquare,
  Minus,
  RotateCcw,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  AmmoItem,
  ArmorItem,
  BossRecord,
  CharacterProfile,
  ErItemLocationsData,
  MaterialRecord,
  QuestlineRecord,
  QuickItem,
  SpellItem,
  TalismanItem,
  WeaponItem,
} from '../types/character';
import {
  ASSISTANT_NAME,
  AssistantDatasets,
  ConversationMemory,
  EMPTY_CONVERSATION_MEMORY,
  GREETING_MESSAGE,
  IDENTITY_MESSAGE,
  buildKnowledgeIndex,
  buildSystemPrompt,
  checkEldenRingRelevance,
  generateInstantAnswer,
  retrieveEldenRingContext,
} from '../utils/assistantEngine';
import {
  ChatTurnMessage,
  DEFAULT_MODEL_ID,
  FAST_MODEL_ID,
  LOCAL_MODEL_OPTIONS,
  LocalWebLlmClient,
  WebGpuSupportInfo,
  checkWebGpuSupport,
  clearAllLocalModelCaches,
  formatWebGpuLoadError,
  getModelOption,
  isModelCached,
  resolveModelId,
} from '../services/webllmClient';

interface EldenRingAssistantProps {
  bosses: BossRecord[];
  materials: MaterialRecord[];
  questlines: QuestlineRecord[];
  weapons: WeaponItem[];
  armor: ArmorItem[];
  talismans: TalismanItem[];
  spells: SpellItem[];
  ammo: AmmoItem[];
  tools: QuickItem[];
  locationsData: ErItemLocationsData | null;
  activeCharacter: CharacterProfile | null;
}

interface StoredMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  mode?: 'instant' | 'ai' | 'refusal';
  createdAt: string;
}

interface WindowGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PersistedAssistantState {
  open: boolean;
  selectedModelId: string;
  geometry: WindowGeometry | null;
  messages: StoredMessage[];
  memory: ConversationMemory;
}

const STORAGE_KEY = 'erg_assistant_state_v1';
const DEFAULT_WIDTH = 408;
const DEFAULT_HEIGHT = 556;
const MIN_WIDTH = 320;
const MIN_HEIGHT = 360;
const MARGIN = 16;
const MAX_STORED_MESSAGES = 40;

const STARTER_PROMPTS = [
  'How do I beat Malenia with my build?',
  "Where is Somberstone Miner's Bell Bearing [1]?",
  "Walk me through Ranni's questline",
  'Review my active build stats and gear',
];

function getDefaultGeometry(): WindowGeometry {
  if (typeof window === 'undefined') {
    return { x: 24, y: 24, width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT };
  }
  const width = Math.min(DEFAULT_WIDTH, Math.max(MIN_WIDTH, window.innerWidth - MARGIN * 2));
  const height = Math.min(Math.max(MIN_HEIGHT, DEFAULT_HEIGHT), Math.max(MIN_HEIGHT, window.innerHeight - MARGIN * 2));
  return {
    x: Math.max(MARGIN, window.innerWidth - width - MARGIN),
    y: Math.max(MARGIN, window.innerHeight - height - MARGIN),
    width,
    height,
  };
}

function clampGeometry(geom: WindowGeometry): WindowGeometry {
  if (typeof window === 'undefined') return geom;
  const maxW = Math.max(MIN_WIDTH, window.innerWidth - MARGIN * 2);
  const maxH = Math.max(MIN_HEIGHT, window.innerHeight - MARGIN * 2);
  const width = Math.min(Math.max(MIN_WIDTH, geom.width), maxW);
  const height = Math.min(Math.max(MIN_HEIGHT, geom.height), maxH);
  const x = Math.min(Math.max(MARGIN, geom.x), Math.max(MARGIN, window.innerWidth - width - MARGIN));
  const y = Math.min(Math.max(MARGIN, geom.y), Math.max(MARGIN, window.innerHeight - height - MARGIN));
  return { x, y, width, height };
}

function loadPersistedState(): PersistedAssistantState {
  const fallback: PersistedAssistantState = {
    open: false,
    selectedModelId: DEFAULT_MODEL_ID,
    geometry: null,
    messages: [],
    memory: EMPTY_CONVERSATION_MEMORY,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedAssistantState>;
    return {
      open: false, // Never pop open automatically on page load.
      selectedModelId:
        typeof parsed.selectedModelId === 'string' &&
        LOCAL_MODEL_OPTIONS.some((m) => m.id === parsed.selectedModelId)
          ? parsed.selectedModelId
          : DEFAULT_MODEL_ID,
      geometry: parsed.geometry ? clampGeometry(parsed.geometry) : null,
      messages: Array.isArray(parsed.messages)
        ? parsed.messages.slice(-MAX_STORED_MESSAGES)
        : [],
      memory: parsed.memory
        ? { ...EMPTY_CONVERSATION_MEMORY, ...parsed.memory }
        : EMPTY_CONVERSATION_MEMORY,
    };
  } catch {
    return fallback;
  }
}

export const EldenRingAssistant: React.FC<EldenRingAssistantProps> = ({
  bosses,
  materials,
  questlines,
  weapons,
  armor,
  talismans,
  spells,
  ammo,
  tools,
  locationsData,
  activeCharacter,
}) => {
  const initial = useMemo(() => loadPersistedState(), []);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState(initial.selectedModelId);
  const [geometry, setGeometry] = useState<WindowGeometry>(
    () => initial.geometry ?? getDefaultGeometry()
  );
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );
  const [messages, setMessages] = useState<StoredMessage[]>(initial.messages);
  const [memory, setMemory] = useState<ConversationMemory>(initial.memory);
  const [input, setInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [webGpu, setWebGpu] = useState<WebGpuSupportInfo | null>(null);
  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [loadProgress, setLoadProgress] = useState<{ progress: number; text: string }>({
    progress: 0,
    text: '',
  });
  const [modelError, setModelError] = useState<string | null>(null);
  const [showModelPanel, setShowModelPanel] = useState(false);
  const [selectedCached, setSelectedCached] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [cacheMessage, setCacheMessage] = useState<string | null>(null);

  const llmRef = useRef<LocalWebLlmClient | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const resizeRef = useRef<{
    startX: number;
    startY: number;
    originW: number;
    originH: number;
  } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const datasets = useMemo<AssistantDatasets>(
    () => ({
      bosses,
      materials,
      questlines,
      weapons,
      armor,
      talismans,
      spells,
      ammo,
      tools,
      locationsData,
    }),
    [bosses, materials, questlines, weapons, armor, talismans, spells, ammo, tools, locationsData]
  );

  // Build entity lexicon lazily only when the user opens Aurell.
  const knowledgeIndex = useMemo(
    () => (isOpen ? buildKnowledgeIndex(datasets, activeCharacter) : undefined),
    [isOpen, datasets, activeCharacter]
  );

  // Persist geometry, model preference, conversation memory, and bounded transcript.
  useEffect(() => {
    try {
      const payload: PersistedAssistantState = {
        open: false,
        selectedModelId,
        geometry,
        messages: messages.slice(-MAX_STORED_MESSAGES),
        memory,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors cleanly.
    }
  }, [selectedModelId, geometry, messages, memory]);

  // Keep viewport resize clamped and detect mobile drawer breakpoint.
  useEffect(() => {
    const onResize = () => {
      setIsMobile(window.innerWidth < 640);
      setGeometry((prev) => clampGeometry(prev));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Detect WebGPU capability and shader-f16 support lazily when opened.
  useEffect(() => {
    if (!isOpen || webGpu !== null) return;
    let active = true;
    checkWebGpuSupport().then((info) => {
      if (!active) return;
      setWebGpu(info);
      if (info.isLowMemory && modelStatus === 'idle' && selectedModelId !== FAST_MODEL_ID) {
        setSelectedModelId(FAST_MODEL_ID);
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen, webGpu, modelStatus, selectedModelId]);

  // Check whether the selected model is already cached only when the model panel is open.
  useEffect(() => {
    if (!showModelPanel || !webGpu?.supported) return;
    let active = true;
    isModelCached(selectedModelId, webGpu.supportsF16).then((cached) => {
      if (active) setSelectedCached(cached);
    });
    return () => {
      active = false;
    };
  }, [showModelPanel, selectedModelId, webGpu]);

  // Clean up WebLLM worker on unmount.
  useEffect(() => {
    return () => {
      void llmRef.current?.dispose();
    };
  }, []);

  // Keep chat scrolled to newest message.
  useEffect(() => {
    if (!isOpen) return;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, isOpen, isGenerating]);

  // Esc closes the floating window.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleLoadModel = async () => {
    if (modelStatus === 'loading') return;
    setModelError(null);
    setCacheMessage(null);
    setModelStatus('loading');
    setLoadProgress({ progress: 0, text: 'Checking WebGPU & worker...' });

    const support = webGpu ?? (await checkWebGpuSupport());
    if (!webGpu) setWebGpu(support);
    if (!support.supported) {
      setModelStatus('error');
      setModelError(support.reason || 'WebGPU is unavailable in this browser.');
      return;
    }

    if (!llmRef.current) {
      llmRef.current = new LocalWebLlmClient();
    }

    try {
      await llmRef.current.load(selectedModelId, support.supportsF16, (info) => {
        setLoadProgress(info);
      });
      setModelStatus('ready');
      setSelectedCached(true);
      setShowModelPanel(false);
    } catch (err) {
      setModelStatus('error');
      setModelError(formatWebGpuLoadError(err));
    }
  };

  const handleUnloadModel = async () => {
    if (isGenerating) handleStop();
    await llmRef.current?.dispose();
    setModelStatus('idle');
    setModelError(null);
    setCacheMessage('Unloaded model from GPU memory.');
  };

  const handleClearModelCache = async () => {
    if (isClearingCache || modelStatus === 'loading') return;
    setIsClearingCache(true);
    setCacheMessage(null);
    setModelError(null);
    try {
      await llmRef.current?.dispose();
      setModelStatus('idle');
      await clearAllLocalModelCaches();
      setSelectedCached(false);
      setCacheMessage('Cleared cached model downloads.');
    } catch {
      setCacheMessage('Could not clear all cached files.');
    } finally {
      setIsClearingCache(false);
    }
  };

  const handleModelChange = (nextId: string) => {
    setSelectedModelId(nextId);
    setCacheMessage(null);
    const resolvedNext = resolveModelId(nextId, webGpu?.supportsF16 ?? true);
    if (modelStatus === 'ready' && !llmRef.current?.isReady(resolvedNext)) {
      setModelStatus('idle');
      setModelError(null);
    }
  };

  const handleStop = () => {
    llmRef.current?.abort();
    setIsGenerating(false);
  };

  const handleClearChat = () => {
    if (isGenerating) handleStop();
    setMessages([]);
    setMemory(EMPTY_CONVERSATION_MEMORY);
  };

  const handleResetPosition = () => {
    setGeometry(getDefaultGeometry());
  };

  const sendQuestion = async (rawText: string) => {
    const query = rawText.trim();
    if (!query || isGenerating) return;

    setInput('');
    const userMsg: StoredMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: query,
      createdAt: new Date().toISOString(),
    };

    const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
    const hasPriorValidTurn = Boolean(
      (lastAssistant && lastAssistant.mode !== 'refusal') || memory.lastTopicLabel
    );

    const decision = checkEldenRingRelevance(
      query,
      datasets,
      activeCharacter,
      hasPriorValidTurn,
      knowledgeIndex
    );

    if (!decision.allowed) {
      const refusalMsg: StoredMessage = {
        id: `a_${Date.now() + 1}`,
        role: 'assistant',
        content: decision.refusal,
        mode: 'refusal',
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg, refusalMsg]);
      return;
    }

    if (decision.reason === 'identity') {
      const idMsg: StoredMessage = {
        id: `a_${Date.now() + 1}`,
        role: 'assistant',
        content: IDENTITY_MESSAGE,
        mode: 'instant',
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg, idMsg]);
      return;
    }

    if (decision.reason === 'greeting') {
      const greetContent = memory.lastTopicLabel
        ? `Hey — I'm ${ASSISTANT_NAME}. We were last talking about ${memory.lastTopicLabel}, or you can ask me anything new about Elden Ring.`
        : GREETING_MESSAGE;
      const greetMsg: StoredMessage = {
        id: `a_${Date.now() + 1}`,
        role: 'assistant',
        content: greetContent,
        mode: 'instant',
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg, greetMsg]);
      return;
    }

    const retrieval = retrieveEldenRingContext(query, datasets, activeCharacter, memory);
    const updatedMemory = retrieval.nextMemory;

    // If local AI model is loaded and matches selected model, stream grounded answer with recent chat history.
    const resolvedSelectedId = resolveModelId(selectedModelId, webGpu?.supportsF16 ?? true);
    if (modelStatus === 'ready' && llmRef.current?.isReady(resolvedSelectedId)) {
      const assistantId = `a_${Date.now() + 1}`;
      const placeholder: StoredMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        sources: retrieval.sources,
        mode: 'ai',
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg, placeholder]);
      setMemory(updatedMemory);
      setIsGenerating(true);

      // Keep 6 recent turns + active ConversationMemory so prompt prefill stays fast on local GPUs.
      const recentHistory: ChatTurnMessage[] = messages
        .filter((m) => m.mode !== 'refusal')
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      const turnMessages: ChatTurnMessage[] = [
        { role: 'system', content: buildSystemPrompt(retrieval.contextText, updatedMemory) },
        ...recentHistory,
        { role: 'user', content: query },
      ];

      try {
        const finalText = await llmRef.current.streamChat(turnMessages, (partial) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: partial } : m))
          );
        });
        if (!finalText) {
          const fallback = generateInstantAnswer(
            query,
            retrieval,
            activeCharacter,
            datasets,
            memory
          );
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: fallback.content, sources: fallback.sources, mode: 'instant' }
                : m
            )
          );
        }
      } catch {
        const fallback = generateInstantAnswer(
          query,
          retrieval,
          activeCharacter,
          datasets,
          memory
        );
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: fallback.content,
                  sources: fallback.sources,
                  mode: 'instant',
                }
              : m
          )
        );
      } finally {
        setIsGenerating(false);
      }
      return;
    }

    // Conversational built-in mode (zero download, remembers conversation context).
    const reply = generateInstantAnswer(query, retrieval, activeCharacter, datasets, memory);
    const instantMsg: StoredMessage = {
      id: `a_${Date.now() + 1}`,
      role: 'assistant',
      content: reply.content,
      sources: reply.sources,
      mode: 'instant',
      createdAt: new Date().toISOString(),
    };
    setMemory(updatedMemory);
    setMessages((prev) => [...prev, userMsg, instantMsg]);
  };

  // Drag handlers (header bar)
  const onHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isMobile) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: geometry.x,
      originY: geometry.y,
    };
  };

  const onHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || isMobile) return;
    const nextX = dragRef.current.originX + (e.clientX - dragRef.current.startX);
    const nextY = dragRef.current.originY + (e.clientY - dragRef.current.startY);
    setGeometry((prev) => clampGeometry({ ...prev, x: nextX, y: nextY }));
  };

  const onHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released.
    }
  };

  // Resize handlers (bottom-right grip on desktop)
  const onResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isMobile) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originW: geometry.width,
      originH: geometry.height,
    };
  };

  const onResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current || isMobile) return;
    const nextW = resizeRef.current.originW + (e.clientX - resizeRef.current.startX);
    const nextH = resizeRef.current.originH + (e.clientY - resizeRef.current.startY);
    setGeometry((prev) => clampGeometry({ ...prev, width: nextW, height: nextH }));
  };

  const onResizePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeRef.current) return;
    resizeRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released.
    }
  };

  const activeModelMeta = getModelOption(selectedModelId);
  const effectiveSizeHint =
    webGpu && !webGpu.supportsF16 ? activeModelMeta.f32SizeHint : activeModelMeta.sizeHint;

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          setGeometry((prev) => clampGeometry(prev));
          window.setTimeout(() => inputRef.current?.focus(), 60);
        }}
        aria-label={`Open ${ASSISTANT_NAME}`}
        title={`Ask ${ASSISTANT_NAME}`}
        className="fixed bottom-4 right-4 z-40 w-12 h-12 bg-[#202326]/95 border border-[#665D4B] hover:border-[#B49A62] text-[#B49A62] hover:text-[#DDD9CC] shadow-lg flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B49A62]"
      >
        <MessageSquare className="w-5 h-5" />
      </button>
    );
  }

  return (
    <section
      role="dialog"
      aria-label={ASSISTANT_NAME}
      style={
        isMobile
          ? undefined
          : {
              transform: `translate3d(${Math.round(geometry.x)}px, ${Math.round(geometry.y)}px, 0)`,
              width: `${Math.round(geometry.width)}px`,
              height: `${Math.round(geometry.height)}px`,
            }
      }
      className={
        isMobile
          ? 'fixed inset-x-2 bottom-2 z-50 h-[76vh] max-h-[600px] bg-[#202326] border border-[#665D4B] shadow-2xl flex flex-col overflow-hidden'
          : 'fixed top-0 left-0 z-50 bg-[#202326] border border-[#665D4B] shadow-2xl flex flex-col overflow-hidden'
      }
    >
      {/* Draggable Header */}
      <div
        onPointerDown={onHeaderPointerDown}
        onPointerMove={onHeaderPointerMove}
        onPointerUp={onHeaderPointerUp}
        onDoubleClick={() => !isMobile && handleResetPosition()}
        className={`px-3.5 py-2.5 border-b border-[#665D4B]/60 bg-[#181b1e] flex items-center justify-between gap-2 select-none ${
          isMobile ? '' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {!isMobile && <GripHorizontal className="w-3.5 h-3.5 text-[#81745A] shrink-0" />}
          <div className="min-w-0">
            <h2 className="font-display text-sm text-[#B49A62] tracking-wide leading-tight truncate">
              {ASSISTANT_NAME}
            </h2>
            <div className="text-[11px] text-[#969A98] truncate">
              {modelStatus === 'ready'
                ? `${activeModelMeta.label} · ${memory.lastTopicLabel ? memory.lastTopicLabel : 'Elden Ring only'}`
                : memory.lastTopicLabel
                  ? `Topic: ${memory.lastTopicLabel} · Built-in`
                  : 'Elden Ring companion · Built-in mode'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowModelPanel((p) => !p)}
            title="AI model settings"
            aria-label="Toggle local AI model settings"
            className={`p-1.5 transition-colors cursor-pointer ${
              showModelPanel || modelStatus === 'ready'
                ? 'text-[#B49A62]'
                : 'text-[#969A98] hover:text-[#DDD9CC]'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
          </button>
          {!isMobile && (
            <button
              type="button"
              onClick={handleResetPosition}
              title="Reset window position"
              aria-label="Reset window position"
              className="p-1.5 text-[#969A98] hover:text-[#DDD9CC] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleClearChat}
            title="Clear chat"
            aria-label="Clear chat"
            className="p-1.5 text-[#969A98] hover:text-[#DDD9CC] transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            title="Minimize"
            aria-label="Minimize assistant"
            className="p-1.5 text-[#969A98] hover:text-[#DDD9CC] transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            title="Close"
            aria-label="Close assistant"
            className="p-1.5 text-[#969A98] hover:text-[#DDD9CC] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Subtle inline prompt to turn on the local WebGPU model when not yet loaded */}
      {modelStatus === 'idle' && !showModelPanel && (
        <div className="px-3.5 py-1.5 border-b border-[#665D4B]/35 bg-[#15171a] flex items-center justify-between gap-2 text-[11px] text-[#969A98]">
          <span className="truncate">Want free-form AI replies in your browser?</span>
          <button
            type="button"
            onClick={() => setShowModelPanel(true)}
            className="text-[#B49A62] hover:text-[#DDD9CC] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Load AI Model
          </button>
        </div>
      )}

      {/* Collapsible Opt-In Local Model Panel */}
      {(showModelPanel || modelStatus === 'loading' || modelStatus === 'error') && (
        <div className="px-3.5 py-2.5 border-b border-[#665D4B]/50 bg-[#141618] space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={selectedModelId}
              onChange={(e) => handleModelChange(e.target.value)}
              disabled={modelStatus === 'loading'}
              aria-label="Choose local AI model"
              className="flex-1 min-w-[160px] px-2 py-1 bg-[#111315] border border-[#665D4B] text-xs text-[#DDD9CC] focus:outline-none focus:border-[#B49A62]"
            >
              {LOCAL_MODEL_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label} ({webGpu && !webGpu.supportsF16 ? opt.f32SizeHint : opt.sizeHint})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleLoadModel}
              disabled={modelStatus === 'loading' || (webGpu !== null && !webGpu.supported)}
              className="px-3 py-1 border border-[#B49A62] bg-[#2a261c] hover:bg-[#342f22] text-[#DDD9CC] text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {modelStatus === 'ready'
                ? 'Model Ready'
                : modelStatus === 'loading'
                  ? 'Loading...'
                  : modelStatus === 'error'
                    ? 'Retry'
                    : selectedCached
                      ? 'Start Cached AI'
                      : 'Load AI Model'}
            </button>
          </div>

          <p className="text-[11px] text-[#969A98] leading-snug">
            {webGpu && !webGpu.supported
              ? webGpu.reason
              : `${activeModelMeta.note} (${effectiveSizeHint}${selectedCached ? ' · cached locally' : ', downloads once'}).`}
          </p>

          {webGpu?.supported && webGpu.note && (
            <p className="text-[11px] text-[#B49A62]/90 leading-snug">{webGpu.note}</p>
          )}

          {modelStatus === 'loading' && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono-num text-[#B49A62]">
                <span className="truncate pr-2">{loadProgress.text}</span>
                <span>{Math.round(loadProgress.progress * 100)}%</span>
              </div>
              <div className="w-full h-1.5 bg-[#34383A] overflow-hidden">
                <div
                  className="h-full bg-[#B49A62] transition-[width] duration-150"
                  style={{ width: `${Math.round(loadProgress.progress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {modelError && (
            <div className="text-[11px] text-[#c47a74] leading-snug">{modelError}</div>
          )}

          {cacheMessage && (
            <div className="text-[11px] text-[#969A98] leading-snug">{cacheMessage}</div>
          )}

          <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
            <span className="text-[#81745A]">Built-in mode needs no WebGPU.</span>
            <div className="flex items-center gap-3 shrink-0">
              {modelStatus === 'ready' && (
                <button
                  type="button"
                  onClick={() => void handleUnloadModel()}
                  className="text-[#969A98] hover:text-[#DDD9CC] cursor-pointer"
                >
                  Unload
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleClearModelCache()}
                disabled={isClearingCache || modelStatus === 'loading'}
                className="text-[#969A98] hover:text-[#B49A62] cursor-pointer disabled:opacity-50"
              >
                {isClearingCache ? 'Clearing...' : 'Clear Cache'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Messages Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 text-sm">
        {messages.length === 0 ? (
          <div className="space-y-3 pt-1">
            <p className="text-[#969A98] text-[13px] leading-relaxed">
              {GREETING_MESSAGE}
            </p>
            <div className="space-y-1.5">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendQuestion(prompt)}
                  className="w-full text-left px-3 py-2 border border-[#665D4B]/50 bg-[#181b1e]/80 hover:border-[#B49A62] text-xs text-[#DDD9CC] hover:text-[#B49A62] transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={
                msg.role === 'user'
                  ? 'ml-8 px-3 py-2 bg-[#34383A]/70 border border-[#665D4B]/60 text-[#DDD9CC] text-[13px] leading-relaxed whitespace-pre-wrap'
                  : `mr-4 px-3 py-2 border text-[13px] leading-relaxed whitespace-pre-wrap ${
                      msg.mode === 'refusal'
                        ? 'bg-[#1a1818] border-[#8c4a45]/70 text-[#c4b4b2]'
                        : 'bg-[#141618] border-[#665D4B]/45 text-[#DDD9CC]'
                    }`
              }
            >
              {msg.role === 'assistant' && msg.mode !== 'refusal' && (
                <div className="text-[10px] font-display tracking-wider uppercase text-[#B49A62]/85 mb-1">
                  {ASSISTANT_NAME}
                </div>
              )}
              <div>{msg.content || (isGenerating ? 'Thinking...' : '')}</div>
              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-2 pt-1.5 border-t border-[#665D4B]/35 text-[11px] text-[#81745A] font-mono-num">
                  {msg.sources.join(' · ')}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Input Row */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="p-2.5 border-t border-[#665D4B]/60 bg-[#181b1e] flex items-end gap-2"
      >
        <textarea
          ref={inputRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void sendQuestion(input);
            }
          }}
          placeholder={`Ask ${ASSISTANT_NAME} about Elden Ring...`}
          aria-label={`Ask ${ASSISTANT_NAME} about Elden Ring`}
          className="flex-1 resize-none max-h-24 px-2.5 py-2 bg-[#111315] border border-[#665D4B] text-[13px] text-[#DDD9CC] placeholder-[#81745A] focus:outline-none focus:border-[#B49A62]"
        />
        {isGenerating ? (
          <button
            type="button"
            onClick={handleStop}
            className="px-3 py-2 border border-[#8c4a45] bg-[#2a1f1f] text-xs text-[#DDD9CC] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Square className="w-3 h-3" />
            Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            className="px-3 py-2 border border-[#B49A62] bg-[#2a261c] hover:bg-[#353024] text-xs text-[#DDD9CC] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Send className="w-3 h-3 text-[#B49A62]" />
            Send
          </button>
        )}
      </form>

      {/* Desktop Bottom-Right Resize Grip */}
      {!isMobile && (
        <div
          onPointerDown={onResizePointerDown}
          onPointerMove={onResizePointerMove}
          onPointerUp={onResizePointerUp}
          aria-hidden="true"
          title="Drag to resize"
          className="w-3.5 h-3.5 absolute bottom-0 right-0 cursor-se-resize"
          style={{
            background:
              'linear-gradient(135deg, transparent 50%, rgba(180, 154, 98, 0.55) 50%)',
          }}
        />
      )}
    </section>
  );
};
