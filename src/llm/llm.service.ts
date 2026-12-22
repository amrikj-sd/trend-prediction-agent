import { Injectable, Logger, BadGatewayException, HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';

export interface ToolDef {
  name: string;
  description: string;
  input_schema: { type: 'object'; properties: Record<string, any>; required?: string[] };
}

/** Thin provider switch: Gemini, Claude, or none (mock). Forces one tool call and returns its arguments. */
@Injectable()
export class LlmService {
  private readonly log = new Logger(LlmService.name);
  private client?: Anthropic;
  private readonly claudeModel: string;
  private readonly geminiKey?: string;
  private readonly geminiModel: string;
  readonly mode: 'gemini' | 'claude' | 'mock';

  constructor(config: ConfigService) {
    const anthropicKey = config.get<string>('ANTHROPIC_API_KEY');
    this.geminiKey = config.get<string>('GEMINI_API_KEY') || undefined;
    this.geminiModel = config.get<string>('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite';
    this.claudeModel = config.get<string>('ANTHROPIC_MODEL') ?? 'claude-sonnet-5-5';
    const forceMock = ['true', '1'].includes(String(config.get('MOCK_MODE')).toLowerCase());
    const want = (config.get<string>('LLM_PROVIDER') ?? '').toLowerCase();
    if (forceMock) this.mode = 'mock';
    else if (want === 'gemini') this.mode = this.geminiKey ? 'gemini' : 'mock';
    else if (want === 'claude' || want === 'anthropic') this.mode = anthropicKey ? 'claude' : 'mock';
    else this.mode = this.geminiKey ? 'gemini' : anthropicKey ? 'claude' : 'mock';
    if (this.mode === 'mock') this.log.warn('MOCK MODE: an extractive stub replaces the model (set GEMINI_API_KEY or ANTHROPIC_API_KEY)');
    else this.log.log(`Using ${this.mode === 'gemini' ? `Gemini (${this.geminiModel})` : `Claude (${this.claudeModel})`}`);
    if (this.mode === 'claude') this.client = new Anthropic({ apiKey: anthropicKey });
  }

  get engine() {
    return this.mode === 'gemini' ? `gemini:${this.geminiModel}` : this.mode === 'claude' ? `claude:${this.claudeModel}` : 'mock';
  }

  async callTool(system: string, prompt: string, tool: ToolDef): Promise<any> {
    return this.mode === 'gemini' ? this.gemini(system, prompt, tool) : this.claude(system, prompt, tool);
  }

  private async claude(system: string, prompt: string, tool: ToolDef) {
    let res: Anthropic.Message;
    try {
      res = await this.client!.messages.create({
        model: this.claudeModel,
        max_tokens: 2048,
        system,
        tools: [tool as Anthropic.Tool],
        tool_choice: { type: 'tool', name: tool.name },
        messages: [{ role: 'user', content: prompt }],
      });
    } catch (e) {
      this.log.error((e as Error).message);
      throw new BadGatewayException('The language model call failed');
    }
    const tu = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
    if (!tu) throw new BadGatewayException('Model returned no structured output');
    return tu.input;
  }

  private async gemini(system: string, prompt: string, tool: ToolDef) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:generateContent`;
    let res!: Response;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': this.geminiKey! },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            tools: [{ functionDeclarations: [{ name: tool.name, description: tool.description, parameters: tool.input_schema }] }],
            toolConfig: { functionCallingConfig: { mode: 'ANY' } },
            generationConfig: { temperature: 0, maxOutputTokens: 4096 },
          }),
        });
      } catch (e) {
        this.log.error((e as Error).message);
        throw new BadGatewayException('Could not reach the Gemini API');
      }
      if (res.status !== 503 || attempt === 2) break;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      this.log.error(`Gemini ${res.status}: ${body?.error?.message ?? 'unknown error'}`);
      if (res.status === 429) throw new HttpException('Gemini rate limit reached. Wait a minute and try again.', 429);
      throw new BadGatewayException(`Gemini call failed (${res.status}): ${body?.error?.message ?? 'unknown error'}`);
    }
    const fc = body?.candidates?.[0]?.content?.parts?.find((p: any) => p.functionCall)?.functionCall;
    if (!fc) throw new BadGatewayException('Gemini returned no structured output');
    return fc.args ?? {};
  }
}
