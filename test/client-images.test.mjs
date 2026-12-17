import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');

test('image-only turns keep the native assistant renderer and add no summary footer', () => {
  let module;
  const assistantRenderer = () => {};
  const slots = new Map([['conversation.chat.node', assistantRenderer]]);
  const react = { createElement: (type, props, ...children) => ({ type, props, children }) };
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load: (definition) => { module = definition; } } },
    console,
  });
  module.factory((name) => name === 'react' ? react : {}).apply({
    slots: {
      inject: (_name, register) => register(),
      register: ({ name }, component) => slots.set(name, component),
    },
  });

  assert.equal(slots.get('conversation.chat.node'), assistantRenderer);
  const key = 'assistant:1';
  const node = {
    key,
    kind: 'assistant-step',
    data: {
      step: 1,
      status: 'settled',
      blocks: [
        { kind: 'image', attachment: 'first' },
        { kind: 'image', attachment: 'second' },
        { kind: 'text', text: 'caption' },
      ],
    },
  };
  const snapshot = {
    nodes: new Map([[key, node]]),
    locations: { getTurn: () => [key] },
  };
  const footer = slots.get('conversation.chat.turnTail');
  let view = footer({ turn: { turn: 1 }, useChat: (select) => select(snapshot) });
  while (typeof view?.type === 'function') view = view.type(view.props);
  assert.equal(view, null);
});
