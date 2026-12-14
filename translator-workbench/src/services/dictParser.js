function stripWrappingBrackets(text) {
  const s = String(text || '').trim();
  if (s.length >= 2 && s.startsWith('[') && s.endsWith(']')) {
    return s.slice(1, -1).trim();
  }
  return s;
}

export function tryParseDictionary(md, fallbackWord = '') {
  if (!md) return null;
  if (!md.includes('### ') && !md.includes('#### ')) return null;

  const lines = md.split('\n');
  let word = '';
  let pronunciation = '';
  let pronunciationLabel = '音标';
  let etymology = '';
  let meanings = [];
  let examples = [];
  let isDictionary = false;
  let currentSection = '';
  let exampleIndex = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line === '---') continue;

    const cleanLine = line.replace(/\*\*/g, '').replace(/\*/g, '').trim();

    // Word Title (### Word)
    if (line.startsWith('### ')) {
      word = stripWrappingBrackets(line.substring(4).replace(/`/g, '').trim());
      isDictionary = true;
      currentSection = '';
      continue;
    }

    // Etymology (词源)
    if (currentSection !== 'examples' && /^词源\s*[：:]/.test(cleanLine)) {
      isDictionary = true;
      const valMatch = cleanLine.match(/^词源\s*[：:]\s*(.*)/i);
      if (valMatch && valMatch[1]) {
        etymology = stripWrappingBrackets(valMatch[1].replace(/`/g, '').trim());
      }
      continue;
    }

    // Pronunciation (top-level only; inside examples "读音：..." is an example subline)
    if (currentSection !== 'examples' && /^(?:音标|读音|音標)\s*[：:]/.test(cleanLine)) {
      isDictionary = true;
      const valMatch = cleanLine.match(/^(?:音标|读音|音標)\s*[：:]\s*(.*)/i);
      if (valMatch && valMatch[1]) {
        pronunciation = valMatch[1].replace(/`/g, '').trim();
        const labelMatch = cleanLine.match(/(音标|读音|音標)/);
        if (labelMatch) pronunciationLabel = labelMatch[1];
      }
      continue;
    }

    // Meanings (#### pos meaning or Japanese POS line like 名詞：...)
    if (line.startsWith('#### ')) {
      const m = stripWrappingBrackets(line.substring(5).replace(/\*\*/g, '').replace(/`/g, '').trim());
      if (m) meanings.push(m);
      isDictionary = true;
      currentSection = '';
      continue;
    }

    if (
      currentSection !== 'examples' &&
      /^(?:名詞|動詞|い形容詞|な形容詞|形容詞|副詞|助詞|接続詞|感動詞|助動詞|連体詞)\s*[：:]/.test(cleanLine)
    ) {
      meanings.push(stripWrappingBrackets(cleanLine.replace(/`/g, '').trim()));
      isDictionary = true;
      continue;
    }

    // Examples section
    if (cleanLine.startsWith('例句') || cleanLine.startsWith('例文') || cleanLine.includes('例句：') || cleanLine.includes('例文：')) {
      currentSection = 'examples';
      continue;
    }

    // Ignore synonyms / antonyms / related words sections if a model still outputs them
    if (
      cleanLine.includes('同义词') ||
      cleanLine.includes('近义词') ||
      cleanLine.includes('反义词') ||
      cleanLine.includes('相关词汇')
    ) {
      currentSection = 'ignored';
      continue;
    }

    if (currentSection === 'ignored') {
      continue;
    }

    // Parsing inside examples
    if (currentSection === 'examples') {
      if (line.startsWith('*') || line.startsWith('-')) {
        currentSection = '';
        i--;
        continue;
      }

      const numMatch = cleanLine.match(/^(\d+)\.\s*(.*)/);
      if (numMatch) {
        exampleIndex = examples.length;
        examples.push({
          original: stripWrappingBrackets(numMatch[2].replace(/`/g, '').trim()),
          lines: []
        });
      } else if (exampleIndex >= 0 && examples[exampleIndex]) {
        const val = stripWrappingBrackets(cleanLine.replace(/`/g, '').trim());
        if (val) examples[exampleIndex].lines.push(val);
      }
    }
  }

  if (!isDictionary) return null;

  return {
    word: word || fallbackWord.trim(),
    pronunciation,
    pronunciationLabel,
    etymology,
    meanings: meanings.join(' / '),
    examples: examples.filter(Boolean)
  };
}

export function parseMarkdown(md) {
  if (!md) return '';
  const lines = md.split('\n');
  let html = '';
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    if (!line) {
      html += '<div style="height:8px;"></div>';
      continue;
    }
    if (line === '---') {
      html += '<hr style="border:none; border-top:1px solid var(--divider-color); margin:12px 0;">';
      continue;
    }
    if (line.startsWith('### ')) {
      html += `<h3 style="margin:8px 0; font-size:1.15rem; font-weight:700;">${inlineParse(line.substring(4))}</h3>`;
      continue;
    }
    if (line.startsWith('#### ')) {
      html += `<h4 style="margin:6px 0; font-size:1.05rem; font-weight:600; color:var(--accent-primary);">${inlineParse(line.substring(5))}</h4>`;
      continue;
    }
    html += `<p style="margin:4px 0;">${inlineParse(line)}</p>`;
  }
  return html;
}

function inlineParse(text) {
  let escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  escaped = escaped.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  escaped = escaped.replace(/`([^`]+)`/g, '<code style="background:rgba(0,0,0,0.06); padding:2px 4px; border-radius:4px; font-size:0.9em;">$1</code>');
  return escaped;
}
