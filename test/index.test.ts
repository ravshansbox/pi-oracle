import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { initTheme } from '@earendil-works/pi-coding-agent';

const agentDirectory = await mkdtemp(join(tmpdir(), 'pi-oracle-'));
process.env['PI_CODING_AGENT_DIR'] = agentDirectory;
const { default: extension } = await import('../index.ts');
initTheme('dark');

type Registered = { tools: Map<string, any>; commands: Map<string, any>; sent: any[] };

function load(): Registered {
  const registered: Registered = { tools: new Map(), commands: new Map(), sent: [] };
  extension({
    registerTool: (tool: any) => registered.tools.set(tool.name, tool),
    registerCommand: (name: string, command: any) => registered.commands.set(name, command),
    registerMessageRenderer: () => {},
    sendMessage: (message: any) => registered.sent.push(message),
  } as any);
  return registered;
}

function model(provider: string, id: string) {
  return {
    provider,
    id,
    name: id,
    api: 'openai-responses',
    baseUrl: 'https://default.example',
    reasoning: false,
    input: ['text'],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 200_000,
    maxTokens: 32_000,
  };
}

function modelRegistry(models: any[], requests: any[]) {
  return {
    refresh: async () => {},
    getAvailable: () => models,
    getApiKeyAndHeaders: async () => ({
      ok: true,
      apiKey: 'key',
      baseUrl: 'https://enterprise.example',
    }),
    getProvider: () => ({
      streamSimple: (requestModel: any) => {
        requests.push(requestModel);
        return {
          result: async () => ({
            role: 'assistant',
            stopReason: 'stop',
            content: [{ type: 'text', text: 'Looks fine.' }],
            usage: {
              input: 1,
              output: 1,
              cacheRead: 0,
              cacheWrite: 0,
              cost: { total: 0 },
            },
          }),
        };
      },
    }),
  };
}

test('oracle tool asks the user to select a provider pairing rather than reuse a legacy model pairing', async () => {
  const requests: any[] = [];
  await writeFile(
    join(agentDirectory, 'oracle.json'),
    JSON.stringify({ 'legacy-provider/reviewed-model': 'custom-oracle/legacy-model' }),
  );
  const { tools } = load();
  const ctx = {
    model: model('legacy-provider', 'reviewed-model'),
    thinkingLevel: 'off',
    modelRegistry: modelRegistry([model('custom-oracle', 'legacy-model')], requests),
  };

  await assert.rejects(
    tools.get('oracle').execute('call', { prompt: 'Is this right?' }, undefined, undefined, ctx),
    /No Oracle model selected .*\/oracle/,
  );
  assert.deepEqual(requests, []);
});

test('oracle tool reuses the provider pairing after the user switches models and uses the authenticated base URL', async () => {
  const requests: any[] = [];
  const { commands, tools } = load();
  const currentModel = model('custom-primary', 'reviewed-model');
  const oracleModel = model('custom-oracle', 'selected-model');
  const theme = { fg: (_colour: string, text: string) => text, bold: (text: string) => text };
  const ctx = {
    mode: 'tui',
    model: currentModel,
    thinkingLevel: 'off',
    waitForIdle: async () => {},
    sessionManager: {
      buildContextEntries: () => [
        {
          type: 'message',
          message: { role: 'user', content: 'Question?', timestamp: 1 },
        },
        {
          type: 'message',
          message: {
            role: 'assistant',
            provider: currentModel.provider,
            model: currentModel.id,
            stopReason: 'stop',
            content: [{ type: 'text', text: 'Answer.' }],
            timestamp: 2,
          },
        },
      ],
    },
    modelRegistry: modelRegistry([oracleModel], requests),
    ui: {
      notify: () => {},
      custom: async (factory: any) => {
        let result: unknown;
        const component = await factory(
          { requestRender: () => {} },
          theme,
          {},
          (value: unknown) => {
            result = value;
          },
        );
        if (component instanceof Object && 'onAbort' in component) {
          await new Promise((resolve) => setTimeout(resolve, 10));
          component.dispose?.();
          return result;
        }
        return { model: oracleModel, thinkingLevel: 'off' };
      },
    },
  };

  await commands.get('oracle').handler('', ctx);
  await tools.get('oracle').execute('call', { prompt: 'Is this right?' }, undefined, undefined, {
    ...ctx,
    model: model(currentModel.provider, 'another-model'),
  });

  assert.deepEqual(
    requests.map(({ provider, id, baseUrl }) => ({ provider, id, baseUrl })),
    Array.from({ length: 2 }, () => ({
      provider: oracleModel.provider,
      id: oracleModel.id,
      baseUrl: 'https://enterprise.example',
    })),
  );
});

test('oracle tool asks the user to select again when the saved model is unavailable', async () => {
  const requests: any[] = [];
  await writeFile(
    join(agentDirectory, 'oracle.json'),
    JSON.stringify({ 'custom-primary': 'custom-oracle/unavailable-model' }),
  );
  const { tools } = load();
  const ctx = {
    model: model('custom-primary', 'another-model'),
    modelRegistry: modelRegistry([model('custom-oracle', 'available-model')], requests),
  };

  await assert.rejects(
    tools.get('oracle').execute('call', { prompt: 'Is this right?' }, undefined, undefined, ctx),
    /custom-oracle\/unavailable-model is unavailable.*\/oracle/,
  );
  assert.deepEqual(requests, []);
});
