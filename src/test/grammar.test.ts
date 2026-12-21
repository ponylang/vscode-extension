import * as assert from 'assert';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { after, before, describe, it } from 'mocha';
import * as tm from 'vscode-textmate';

describe('Pony syntax highlighting', () => {
  let registry: tm.Registry;
  let grammar: tm.IGrammar;

  before(async () => {
    const onig: tm.IOnigLib & { loadWASM(data: Buffer): Promise<void> } =
      require('vscode-oniguruma');
    const wasm = require.resolve('vscode-oniguruma/release/onig.wasm');
    await onig.loadWASM(readFileSync(wasm));
    const path = resolve(__dirname, '../../../pony.tmLanguage');
    const raw = tm.parseRawGrammar(readFileSync(path, 'utf8'), path);
    registry = new tm.Registry({
      onigLib: Promise.resolve(onig),
      loadGrammar: async scope => scope === raw.scopeName ? raw : null,
    });
    const loaded = await registry.loadGrammar('source.pony');
    assert.ok(loaded);
    grammar = loaded;
  });

  after(() => registry.dispose());

  function check(source: string, expected: Record<string, string>) {
    let stack = tm.INITIAL;
    const tokens = source.split('\n').flatMap(line => {
      const result = grammar.tokenizeLine(line, stack);
      stack = result.ruleStack;
      return result.tokens.map(token => ({
        text: line.slice(token.startIndex, token.endIndex),
        scope: token.scopes.at(-1),
      }));
    });
    for (const [text, scope] of Object.entries(expected)) {
      const matches = tokens.filter(token => token.text === text);
      assert.ok(matches.length, `Missing token ${text} in ${source}`);
      for (const token of matches) {
        assert.strictEqual(token.scope, scope + '.pony', `${text} in ${source}`);
      }
    }
  }

  for (const keyword of ['fun', 'new', 'be']) {
    it(`recognizes an annotated ${keyword} declaration`, () => {
      check(`${keyword} \\noalloc\\ run(x: U32)`, {
        [keyword]: 'keyword.declaration', noalloc: 'entity.name.annotation',
        run: 'entity.name.function',
      });
    });
  }

  for (const keyword of [
    'actor', 'class', 'interface', 'primitive', 'struct', 'trait', 'type',
  ]) {
    it(`recognizes an annotated ${keyword} declaration`, () => {
      check(`${keyword} \\nodoc\\Foo`, {
        [keyword]: 'keyword.declaration', nodoc: 'entity.name.annotation',
        Foo: 'entity.name.type',
      });
    });
  }

  it('distinguishes annotation arguments from calls', () => {
    check('fun \\nodoc, inline(500)\\ ref walk() => step()', {
      nodoc: 'entity.name.annotation', inline: 'entity.name.annotation',
      '500': 'constant.numeric', ref: 'keyword.other.capability',
      walk: 'entity.name.function', step: 'support.function',
    });
    check('class \\mutate_only(aor, ror)\\ val Foo', {
      mutate_only: 'entity.name.annotation', aor: 'variable.parameter',
      ror: 'variable.parameter', val: 'keyword.other.capability',
      Foo: 'entity.name.type',
    });
  });

  it('accepts a character as an integer annotation argument', () => {
    check("fun \\inline('A')\\ ref walk() => None", {
      A: 'constant.character', ref: 'keyword.other.capability',
      walk: 'entity.name.function',
    });
  });

  it('keeps the declaration across comments and line breaks', () => {
    check('class \\nodoc /* docs */\\\n  val Sample', {
      nodoc: 'entity.name.annotation', val: 'keyword.other.capability',
      Sample: 'entity.name.type',
    });
    check('fun // header\n  \\custom,\n  noalloc\\ box read() => 1', {
      custom: 'entity.name.annotation', noalloc: 'entity.name.annotation',
      box: 'keyword.other.capability', read: 'entity.name.function',
    });
  });

  it('recovers when the next declaration starts before the name', () => {
    check('fun \\inline(10)\\\nfun next() => 2', {
      fun: 'keyword.declaration', next: 'entity.name.function',
    });
    check('class \\nodoc\nactor Main', {
      actor: 'keyword.declaration', Main: 'entity.name.type',
    });
  });

  it('handles annotations in expressions and FFI signatures', () => {
    check('match \\exhaustive\\ x', {
      match: 'keyword.control', exhaustive: 'entity.name.annotation',
    });
    check('use @sum[U32](p: Point \\by_value\\)', {
      sum: 'support.function', by_value: 'entity.name.annotation',
    });
  });

  it('recognizes bare declarations', () => {
    check('fun @callback() => None', {
      fun: 'keyword.declaration', '@': 'keyword.operator',
      callback: 'entity.name.function',
    });
    check('actor \\nodoc\\ @Foo', {
      '@': 'keyword.operator', Foo: 'entity.name.type',
    });
  });

  it('highlights iftype in a method guard and an expression', () => {
    check('fun show(): String iftype A <: B =>\n  iftype A <: C then', {
      iftype: 'keyword.control', '<:': 'keyword.operator',
    });
  });

  it('distinguishes current keywords from ordinary names', () => {
    check('addressof buf\n__loc\nlambda\ndelegate', {
      addressof: 'keyword.operator', __loc: 'constant.language',
      lambda: 'source', delegate: 'source',
    });
  });

  it('treats init and final as ordinary method names', () => {
    check('Array[U8].init(0, 1)\nx.final()', {
      init: 'support.function', final: 'support.function',
    });
  });

  it('recognizes generic capabilities', () => {
    for (const cap of ['#read', '#send', '#share', '#alias', '#any']) {
      check(`class Box[A: Any ${cap}]`, { [cap]: 'keyword.other.capability' });
    }
  });

  it('keeps operators distinct from adjacent tokens', () => {
    check('x.field+1', {
      field: 'variable.parameter', '+': 'keyword.operator', '1': 'constant.numeric',
    });
    check('x.>append(y)', {
      '.>': 'keyword.operator', append: 'support.function',
    });
    check('@{() => None }', { '@{': 'keyword.operator' });
    for (const op of ['is', 'isnt', 'and', 'or', 'xor', 'not', '%%', '%%~',
      '+~', '<<~', '!=~', '->', '=>', '.>', '^', '!', '?']) {
      check(`a ${op} b`, { [op]: 'keyword.operator' });
    }
  });

  it('keeps apostrophes in identifiers across lines', () => {
    check("let is': U32 = 5\nmatch x\nend", {
      "is'": 'source', match: 'keyword.control', end: 'keyword.control',
    });
    check("iftype'\nfoo'()\nx.field' + 1", {
      "iftype'": 'source', "foo'": 'support.function',
      "field'": 'variable.parameter', '1': 'constant.numeric',
    });
  });

  it('recognizes uppercase numeric prefixes and escapes', () => {
    check('0XFF 0B101 0xff 0b101 1.25e-3', {
      '0XFF': 'constant.numeric', '0B101': 'constant.numeric',
      '0xff': 'constant.numeric', '0b101': 'constant.numeric',
      '1.25e-3': 'constant.numeric',
    });
    check('"\\e"', { '\\e': 'constant.string.escape' });
    check("'\\e' '\\''", {
      '\\e': 'constant.character.escape', "\\'": 'constant.character.escape',
    });
    check("'\\\"'", { '\\\"': 'invalid.illegal' });
  });

  it('keeps triple-quoted text separate from surrounding code', () => {
    check('"""\niftype \\nodoc\\\n"""\nlet n = 1', {
      'iftype \\nodoc\\': 'string.quoted.triple', let: 'keyword.other.declaration',
    });
  });

  it('leaves annotations in nested comments and keywords in strings alone', () => {
    check('/* outer /* \\nodoc\\ */ tail */ let x = "iftype"', {
      ' \\nodoc\\ ': 'comment.block', ' tail ': 'comment.block',
      let: 'keyword.other.declaration', iftype: 'string.quoted.double',
    });
  });
});
