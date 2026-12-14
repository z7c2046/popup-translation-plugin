/**
 * 轻量级简明词典查词服务（用于工作台悬浮词卡快速显示词性与核心中文释义）
 * 优先走 Chrome 扩展 background GM_XHR 代理，避免 CORS；独立网页环境回退到 fetch。
 */

const briefCache = new Map();
const inflightRequests = new Map();

function buildCacheKey(word, lang = 'en') {
  return `${lang}:${String(word || '').trim().toLowerCase()}`;
}

/**
 * 将有道 suggest 返回的释义精简为紧凑单行（如 "n. 发现"）
 * 例："n. 发现，发觉；被发现的事物" -> "n. 发现"
 */
export function formatBriefMeaning(rawExplain) {
  const raw = String(rawExplain || '').replace(/\s+/g, ' ').trim();
  if (!raw) return '';

  // 只取第一个词性/义项（按中英文分号切分）
  let firstClause = raw.split(/[;；]/)[0].trim();

  // 如果同一个分号段内夹杂了第二个词性（例如 "v. 进行 n. 行为"），只保留第一个
  firstClause = firstClause.replace(/\s+(?:n|v|vt|vi|adj|adv|prep|conj|pron|int|aux|num|art)\.\s+.*$/i, '').trim();

  // 规范词性缩写后的空格（如 "n.发现" -> "n. 发现"）
  const posMatch = firstClause.match(/^([a-z]{1,5}\.)\s*(.+)$/i);
  if (posMatch) {
    const pos = posMatch[1].toLowerCase();
    let meaning = posMatch[2].trim();
    const parts = meaning.split(/[，,、]/).map(s => s.trim()).filter(Boolean);
    if (parts.length > 0) {
      // 优先展示最核心的 1 个中文释义；若非常短（<= 2字）且第二个也很短，可拼成两个
      meaning = parts[0];
    }
    return `${pos} ${meaning}`;
  }

  // 无英文词性前缀时（如日语或纯中文释义），取前 1-2 个短义项
  const parts = firstClause.split(/[，,、]/).map(s => s.trim()).filter(Boolean);
  return parts[0] || firstClause;
}

export function getCachedBriefMeaning(word, lang = 'en') {
  const key = buildCacheKey(word, lang);
  return briefCache.has(key) ? briefCache.get(key) : undefined;
}

async function requestSuggestJson(url) {
  if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(
          {
            type: 'GM_XHR',
            details: {
              method: 'GET',
              url,
              timeout: 2500
            }
          },
          (res) => {
            if (chrome.runtime.lastError || !res || !res.success) {
              resolve(null);
              return;
            }
            const text = res.response?.responseText;
            if (!text) {
              resolve(null);
              return;
            }
            try {
              resolve(JSON.parse(text));
            } catch {
              resolve(null);
            }
          }
        );
      } catch {
        resolve(null);
      }
    });
  }

  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 2500) : null;
    const resp = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (timer) clearTimeout(timer);
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}

export async function fetchBriefMeaning(word, lang = 'en') {
  const clean = String(word || '').trim();
  if (!clean || clean.length > 48) return '';

  const key = buildCacheKey(clean, lang);
  if (briefCache.has(key)) {
    return briefCache.get(key);
  }
  if (inflightRequests.has(key)) {
    return inflightRequests.get(key);
  }

  const le = lang === 'ja' ? 'jap' : 'en';
  const url = `https://dict.youdao.com/suggest?num=1&ver=3.0&doctype=json&cache=false&le=${le}&q=${encodeURIComponent(clean)}`;

  const promise = requestSuggestJson(url)
    .then((json) => {
      const entry = json?.data?.entries?.[0];
      const formatted = entry?.explain ? formatBriefMeaning(entry.explain) : '';
      briefCache.set(key, formatted);
      return formatted;
    })
    .catch(() => '')
    .finally(() => {
      inflightRequests.delete(key);
    });

  inflightRequests.set(key, promise);
  return promise;
}
