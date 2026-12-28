import type { AppConfig, MLCEngineInterface } from '@mlc-ai/web-llm';

export interface LocalModelOption {
  id: string;
  f32Id: string;
  label: string;
  sizeHint: string;
  f32SizeHint: string;
  contextWindow: number;
  note: string;
}

export const LOCAL_MODEL_OPTIONS: LocalModelOption[] = [
  {
    id: 'SmolLM2-360M-Instruct-q4f16_1-MLC',
    f32Id: 'SmolLM2-360M-Instruct-q4f32_1-MLC',
    label: 'SmolLM2 (360M) — Fast',
    sizeHint: '~380 MB VRAM',
    f32SizeHint: '~580 MB VRAM',
    contextWindow: 1536,
    note: 'Fastest download and replies. Best for laptops and integrated GPUs.',
  },
  {
    id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',
    f32Id: 'Llama-3.2-1B-Instruct-q4f32_1-MLC',
    label: 'Llama 3.2 (1B) — Balanced',
    sizeHint: '~880 MB VRAM',
    f32SizeHint: '~1.1 GB VRAM',
    contextWindow: 2048,
    note: 'Recommended balance of speed, accuracy, and small memory footprint.',
  },
  {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    f32Id: 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
    label: 'Qwen 2.5 (1.5B) — Quality',
    sizeHint: '~1.6 GB VRAM',
    f32SizeHint: '~1.9 GB VRAM',
    contextWindow: 2048,
    note: 'Best conversational quality, but slower on modest GPUs.',
  },
];

export const FAST_MODEL_ID = LOCAL_MODEL_OPTIONS[0].id;
export const DEFAULT_MODEL_ID = LOCAL_MODEL_OPTIONS[1].id;

export interface WebGpuSupportInfo {
  supported: boolean;
  supportsF16: boolean;
  isLowMemory: boolean;
  reason?: string;
  note?: string;
}

interface AdapterLike {
  features?: { has: (name: string) => boolean };
  limits?: { maxBufferSize?: number; maxStorageBufferBindingSize?: number };
  isFallbackAdapter?: boolean;
}

interface GpuLike {
  requestAdapter: (options?: { powerPreference?: 'high-performance' | 'low-power' }) => Promise<AdapterLike | null>;
}

export async function checkWebGpuSupport(): Promise<WebGpuSupportInfo> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      supportsF16: false,
      isLowMemory: true,
      reason: 'Browser environment unavailable. Built-in mode stays active.',
    };
  }
  if (!window.isSecureContext) {
    return {
      supported: false,
      supportsF16: false,
      isLowMemory: true,
      reason: 'WebGPU requires HTTPS (or localhost). Built-in mode stays active.',
    };
  }
  const gpu = (navigator as Navigator & { gpu?: GpuLike }).gpu;
  if (!gpu) {
    return {
      supported: false,
      supportsF16: false,
      isLowMemory: true,
      reason:
        'WebGPU is not available in this browser (try Chrome or Edge with hardware acceleration enabled). Built-in mode stays active.',
    };
  }
  try {
    // Prefer discrete GPU on dual-GPU laptops for dramatically faster inference.
    const adapter =
      (await gpu.requestAdapter({ powerPreference: 'high-performance' })) ??
      (await gpu.requestAdapter());

    if (!adapter) {
      return {
        supported: false,
        supportsF16: false,
        isLowMemory: true,
        reason:
          'No compatible WebGPU adapter was found. Check that hardware acceleration is turned on in your browser.',
      };
    }

    const supportsF16 = Boolean(adapter.features?.has('shader-f16'));
    const maxBuffer = adapter.limits?.maxBufferSize ?? 0;
    const maxStorage = adapter.limits?.maxStorageBufferBindingSize ?? 0;
    const adapterRecord = adapter as {
      isFallbackAdapter?: boolean;
      info?: { isFallbackAdapter?: boolean };
    };
    const isFallback = Boolean(
      adapterRecord.isFallbackAdapter ?? adapterRecord.info?.isFallbackAdapter
    );
    const isLowMemory =
      isFallback ||
      (maxBuffer > 0 && maxBuffer < 512 * 1024 * 1024) ||
      (maxStorage > 0 && maxStorage < 256 * 1024 * 1024);

    const notes: string[] = [];
    if (!supportsF16) {
      notes.push('This GPU lacks shader-f16, so Aurell automatically uses compatible f32 weights.');
    }
    if (isLowMemory) {
      notes.push('Limited GPU memory detected — SmolLM2 (360M) is recommended for speed.');
    }

    return {
      supported: true,
      supportsF16,
      isLowMemory,
      note: notes.length ? notes.join(' ') : undefined,
    };
  } catch {
    return {
      supported: false,
      supportsF16: false,
      isLowMemory: true,
      reason: 'Unable to access WebGPU on this device. Built-in mode stays active.',
    };
  }
}

export function getModelOption(optionId: string): LocalModelOption {
  return LOCAL_MODEL_OPTIONS.find((m) => m.id === optionId) ?? LOCAL_MODEL_OPTIONS[1];
}

export function resolveModelId(optionId: string, supportsF16: boolean): string {
  const option = getModelOption(optionId);
  return supportsF16 ? option.id : option.f32Id;
}

async function detectPreferredCacheBackend(): Promise<'cache' | 'indexeddb'> {
  if (typeof window === 'undefined') return 'indexeddb';
  try {
    if ('caches' in window && typeof window.caches.open === 'function') {
      const testCache = await window.caches.open('webllm-probe');
      if (testCache) {
        await window.caches.delete('webllm-probe').catch(() => undefined);
        return 'cache';
      }
    }
  } catch {
    // Restricted iframe / private browsing often blocks Cache API.
  }
  return 'indexeddb';
}

export function formatWebGpuLoadError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (/shader-f16|f16/i.test(raw)) {
    return 'Your GPU rejected float16 shaders. Try retrying (Aurell will switch to the compatible f32 build) or use Built-in mode.';
  }
  if (/out of memory|oom|allocation|buffer size|createBuffer/i.test(raw)) {
    return 'Not enough free GPU memory for that model. Switch to SmolLM2 (360M) — Fast and try again.';
  }
  if (/device lost|lost/i.test(raw)) {
    return 'The GPU reset while loading. Close heavy tabs, switch to SmolLM2 (360M) — Fast, and retry.';
  }
  if (/failed to fetch|network|cors|404/i.test(raw)) {
    return 'Could not download the model weights (network blocked or interrupted). Check your connection and retry.';
  }
  if (/cache|quota|storage|indexeddb/i.test(raw)) {
    return 'Browser storage could not cache the model. Click Clear Cache, free some disk space, and retry.';
  }
  if (/worker/i.test(raw)) {
    return 'The background AI worker failed to start in this browser tab. Built-in mode remains ready instantly.';
  }
  return raw || 'Could not start the local WebGPU model. Built-in mode remains ready instantly.';
}

export async function isModelCached(optionId: string, supportsF16: boolean): Promise<boolean> {
  try {
    const resolvedId = resolveModelId(optionId, supportsF16);
    const cacheBackend = await detectPreferredCacheBackend();
    const { hasModelInCache, prebuiltAppConfig } = await import('@mlc-ai/web-llm');
    const appConfig: AppConfig = {
      ...prebuiltAppConfig,
      cacheBackend,
    };
    return await hasModelInCache(resolvedId, appConfig);
  } catch {
    return false;
  }
}

export async function clearAllLocalModelCaches(): Promise<void> {
  const { deleteModelAllInfoInCache, prebuiltAppConfig } = await import('@mlc-ai/web-llm');
  const backends: Array<'cache' | 'indexeddb'> = ['cache', 'indexeddb'];
  for (const cacheBackend of backends) {
    const appConfig: AppConfig = { ...prebuiltAppConfig, cacheBackend };
    for (const opt of LOCAL_MODEL_OPTIONS) {
      await deleteModelAllInfoInCache(opt.id, appConfig).catch(() => undefined);
      await deleteModelAllInfoInCache(opt.f32Id, appConfig).catch(() => undefined);
    }
  }
}

export interface ChatTurnMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ModelLoadProgress {
  progress: number;
  text: string;
}

export class LocalWebLlmClient {
  private engine: MLCEngineInterface | null = null;
  private worker: Worker | null = null;
  private loadedModelId: string | null = null;

  getLoadedModelId(): string | null {
    return this.loadedModelId;
  }

  isReady(resolvedModelId?: string): boolean {
    if (!this.engine) return false;
    return resolvedModelId ? this.loadedModelId === resolvedModelId : true;
  }

  async load(
    optionId: string,
    supportsF16: boolean,
    onProgress: (info: ModelLoadProgress) => void
  ): Promise<string> {
    const option = getModelOption(optionId);
    const resolvedId = supportsF16 ? option.id : option.f32Id;

    if (this.engine && this.loadedModelId === resolvedId) {
      onProgress({ progress: 1, text: 'Model ready' });
      return resolvedId;
    }

    await this.dispose();

    let worker: Worker;
    try {
      worker = new Worker(new URL('../workers/webllm.worker.ts', import.meta.url), {
        type: 'module',
      });
    } catch (err) {
      throw new Error(`Worker initialization failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    this.worker = worker;

    let rejectWorkerError: ((err: Error) => void) | null = null;
    const workerErrorPromise = new Promise<never>((_, reject) => {
      rejectWorkerError = reject;
    });

    worker.onerror = (ev) => {
      const msg = ev.message || 'Background AI worker crashed while starting.';
      rejectWorkerError?.(new Error(`Worker error: ${msg}`));
    };
    worker.onmessageerror = () => {
      rejectWorkerError?.(new Error('Worker message error while loading model.'));
    };

    try {
      const cacheBackend = await detectPreferredCacheBackend();
      const { CreateWebWorkerMLCEngine, prebuiltAppConfig } = await import('@mlc-ai/web-llm');
      const appConfig: AppConfig = {
        ...prebuiltAppConfig,
        cacheBackend,
      };

      const engine = await Promise.race([
        CreateWebWorkerMLCEngine(
          worker,
          resolvedId,
          {
            appConfig,
            initProgressCallback: (report) => {
              onProgress({
                progress: Math.max(0, Math.min(1, report.progress ?? 0)),
                text: report.text || 'Loading model...',
              });
            },
          },
          {
            // Smaller KV cache cuts VRAM usage in half and speeds up prefill on laptops.
            context_window_size: option.contextWindow,
          }
        ),
        workerErrorPromise,
      ]);

      this.engine = engine;
      this.loadedModelId = resolvedId;
      return resolvedId;
    } catch (err) {
      await this.dispose();
      throw err;
    } finally {
      rejectWorkerError = null;
    }
  }

  async streamChat(
    messages: ChatTurnMessage[],
    onToken: (fullText: string) => void
  ): Promise<string> {
    if (!this.engine) {
      throw new Error('Local AI model is not loaded yet.');
    }

    const chunks = await this.engine.chat.completions.create({
      messages,
      stream: true,
      temperature: 0.3,
      max_tokens: 300,
    });

    let full = '';
    for await (const chunk of chunks) {
      const delta = chunk.choices[0]?.delta?.content ?? '';
      if (delta) {
        full += delta;
        onToken(full);
      }
    }
    return full.trim();
  }

  abort(): void {
    if (this.engine) {
      try {
        this.engine.interruptGenerate();
      } catch {
        // Ignore if no generation is currently active.
      }
    }
  }

  async dispose(): Promise<void> {
    if (this.engine) {
      try {
        await this.engine.unload();
      } catch {
        // Ignore unload errors on interrupted initialization.
      }
      this.engine = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.loadedModelId = null;
  }
}
