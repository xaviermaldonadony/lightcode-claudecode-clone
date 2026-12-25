import { expect, test } from 'bun:test';
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { modeNames, modes } from '../modes';
import { createCodingAgent } from './agent';

test.each(modeNames)('in %s mode the model gets only that mode\'s tools', async (mode) => {
  const model = new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: 'stream-start', warnings: [] },
          {
            type: 'finish',
            finishReason: { unified: 'stop', raw: undefined },
            usage: {
              inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
              outputTokens: { total: 1, text: 1, reasoning: 0 },
            },
          },
        ],
      }),
    }),
  });
  const result = await createCodingAgent(model).stream({
    prompt: 'hi',
    options: { mode, environment: { cwd: '/w', platform: 'darwin' } },
  });
  await result.consumeStream();

  const sent = model.doStreamCalls[0]?.tools?.map(({ name }) => name) ?? [];
  expect(sent.toSorted()).toEqual(modes[mode].tools.toSorted());
});
