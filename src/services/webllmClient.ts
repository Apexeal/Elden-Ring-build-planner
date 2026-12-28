import type { MLCEngineInterface } from '@mlc-ai/web-llm';

export interface LocalModelOption {
  id: string;
  label: string;
  sizeHint: string;
  note: string;
}

export const LOCAL_MODEL_OPTIONS: LocalModelOption[] = [
  {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    label: 'Qwen 2.5 (1.5B)',
    sizeHint: '~1.0 GB download',
    note: 'Recommended balance of accuracy and speed.',
  },
  {
    id: 'SmolLM2-1.7B-Instruct-q4f16_1-MLC',
    label: 'SmolLM2 (1.7B)',
    sizeHint: '~1.1 GB download',
    note: 'Alternative compact instruction model.',
  },
];

export interface WebGpuSupportInfo {
  supported: boolean;
  reason?: string;
}

export async function checkWebGpuSupport(): Promise<WebGpuSupportInfo> {
  if (typeof navigator === 'undefined') {
    return { supported: false, reason: 'Browser environment unavailable.' };
  }
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
  if (!gpu) {
    return {
      supported: false,
      reason: 'WebGPU is not available in this browser. Instant Guide Mode remains active.',
    };
  }
  try {
    const adapter = await gpu.requestAdapter();
    if (!adapter) {
      return {
        supported: false,
        reason: 'No compatible WebGPU adapter was found on this device.',
      };
    }
    return { supported: true };
  } catch {
    return {
      supported: false,
      reason: 'Unable to access WebGPU on this device.',
    };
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

  isReady(modelId?: string): boolean {
    if (!this.engine) return false;
    return modelId ? this.loadedModelId === modelId : true;
  }

  async load(modelId: string, onProgress: (info: ModelLoadProgress) => void): Promise<void> {
    if (this.engine && this.loadedModelId === modelId) {
      onProgress({ progress: 1, text: 'Model ready' });
      return;
    }

    await this.dispose();

    const worker = new Worker(new URL('../workers/webllm.worker.ts', import.meta.url), {
      type: 'module',
    });
    this.worker = worker;

    try {
      const { CreateWebWorkerMLCEngine } = await import('@mlc-ai/web-llm');
      const engine = await CreateWebWorkerMLCEngine(worker, modelId, {
        initProgressCallback: (report) => {
          onProgress({
            progress: Math.max(0, Math.min(1, report.progress ?? 0)),
            text: report.text || 'Loading model...',
          });
        },
      });
      this.engine = engine;
      this.loadedModelId = modelId;
    } catch (err) {
      await this.dispose();
      throw err;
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
      temperature: 0.35,
      max_tokens: 480,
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
