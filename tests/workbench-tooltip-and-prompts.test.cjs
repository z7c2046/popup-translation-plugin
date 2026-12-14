const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('DictionaryCard removes native title tooltip and synonym/antonym sections, and renders etymology', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'translator-workbench/src/components/DictionaryCard.jsx'),
    'utf8'
  );
  assert.doesNotMatch(src, /title="点击查看 AI 解释"/);
  assert.doesNotMatch(src, /dict\.synonyms/);
  assert.doesNotMatch(src, /dict\.antonyms/);
  assert.match(src, /dict\.etymology/);
  assert.match(src, /dict-etymology/);
});

test('App.jsx displays brief Chinese meaning in floating tooltip instead of repeating raw word and auto-migrates legacy prompts', () => {
  const src = fs.readFileSync(
    path.join(ROOT, 'translator-workbench/src/App.jsx'),
    'utf8'
  );
  assert.match(src, /fetchBriefMeaning/);
  assert.match(src, /wordTooltip\.briefMeaning/);
  assert.doesNotMatch(src, /<span className="tooltip-word-label">\{wordTooltip\.word\}<\/span>/);
  assert.match(src, /parsed\.prompts\.en\.includes\('\* \*\*同义词\*\*'\)/);
  assert.match(src, /parsed\.prompts\.ja\.includes\('\*\*同义词：\*\*'\)/);
});

test('briefDict.formatBriefMeaning produces compact POS + Chinese meaning like "n. 发现"', async () => {
  const mod = await import(
    'file://' + path.join(ROOT, 'translator-workbench/src/services/briefDict.js')
  );
  assert.equal(mod.formatBriefMeaning('n. 发现，发觉；被发现的事物'), 'n. 发现');
  assert.equal(mod.formatBriefMeaning('v. 进行；实施；引导；n. 行为'), 'v. 进行');
  assert.equal(mod.formatBriefMeaning('n.发现'), 'n. 发现');
  assert.equal(mod.formatBriefMeaning(''), '');
});

test('dictParser parses Japanese katakana etymology, preserves example reading lines, strips accidental brackets, and ignores synonyms', async () => {
  const mod = await import(
    'file://' + path.join(ROOT, 'translator-workbench/src/services/dictParser.js')
  );

  const jaMd = `### アンケート
**读音**：あんけーと
**词源**：源自法语 enquête
名詞：问卷调查
**例句：**
1. 授業のあとでアンケートに答えました。
   读音：授業 じゅぎょう｜答える こたえる
   下课后我填写了问卷调查。
**同义词：**
調査：ちょうさ｜调查`;

  const parsedJa = mod.tryParseDictionary(jaMd);
  assert.ok(parsedJa);
  assert.equal(parsedJa.word, 'アンケート');
  assert.equal(parsedJa.pronunciation, 'あんけーと');
  assert.equal(parsedJa.etymology, '源自法语 enquête');
  assert.equal(parsedJa.meanings, '名詞：问卷调查');
  assert.equal(parsedJa.examples.length, 1);
  assert.deepEqual(parsedJa.examples[0].lines, [
    '读音：授業 じゅぎょう｜答える こたえる',
    '下课后我填写了问卷调查。'
  ]);
  assert.equal(parsedJa.synonyms, undefined);

  const enBracketMd = `### conducted
**音标**：/kənˈdʌktɪd/
#### 过去分词 [进行的]
* **例句**：
    1. [The experiment was conducted in a controlled environment.]
       [实验在受控环境中进行。]`;

  const parsedEn = mod.tryParseDictionary(enBracketMd);
  assert.ok(parsedEn);
  assert.equal(parsedEn.examples[0].original, 'The experiment was conducted in a controlled environment.');
  assert.equal(parsedEn.examples[0].lines[0], '实验在受控环境中进行。');
});

test('Workbench EN/JA prompts forbid related words and require katakana loanword etymology', async () => {
  const mod = await import(
    'file://' + path.join(ROOT, 'translator-workbench/src/constants/prompts.js')
  );
  assert.match(mod.DEFAULT_PROMPT_EN, /禁止输出同义词、近义词、反义词或相关词汇/);
  assert.doesNotMatch(mod.DEFAULT_PROMPT_EN, /\* \*\*同义词\*\*/);
  assert.doesNotMatch(mod.DEFAULT_PROMPT_EN, /\* \*\*反义词\*\*/);

  assert.match(mod.DEFAULT_PROMPT_JA, /禁止输出同义词、近义词、反义词或相关词汇/);
  assert.doesNotMatch(mod.DEFAULT_PROMPT_JA, /\*\*同义词：\*\*/);
  assert.doesNotMatch(mod.DEFAULT_PROMPT_JA, /\*\*反义词：\*\*/);
  assert.doesNotMatch(mod.DEFAULT_PROMPT_JA, /\*\*相关词汇：\*\*/);
  assert.match(mod.DEFAULT_PROMPT_JA, /片假名外来语/);
  assert.match(mod.DEFAULT_PROMPT_JA, /源自法语 enquête/);
});

test('Extension content.js and built userscript include katakana loanword etymology in ja_word mode', () => {
  for (const rel of ['Popup Translator Extension/content.js', '划词翻译+生词高亮.txt']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(src, /"etymology":\s*"仅当为片假名外来语/, `${rel} should include ja_word etymology schema`);
    assert.match(src, /katakana loanword/, `${rel} should instruct katakana loanword etymology`);
    assert.match(src, /class="imt-etymology"/, `${rel} should render etymology badge in ja_word`);
  }
});
