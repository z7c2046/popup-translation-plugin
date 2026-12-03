const CACHE_KEY = 'ai_translator_notion_fav_v1';

function isExtensionRuntime() {
  return typeof chrome !== 'undefined' && Boolean(chrome.runtime) && Boolean(chrome.storage?.local);
}

function getLocalCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('[Notion Cache] Read error:', e);
  }
  return { en: {}, ja: {} };
}

function saveLocalCache(cache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch (e) {
    console.warn('[Notion Cache] Save error:', e);
  }
}

async function syncExtensionLocalVocab(word, meaning, lang, isAdding, pageId = null) {
  if (!isExtensionRuntime() || !word) return;
  try {
    const stored = await chrome.storage.local.get({ lexipro_notion_data_v5: '[]' });
    let list = [];
    try {
      list = typeof stored.lexipro_notion_data_v5 === 'string'
        ? JSON.parse(stored.lexipro_notion_data_v5)
        : (Array.isArray(stored.lexipro_notion_data_v5) ? stored.lexipro_notion_data_v5 : []);
    } catch (e) { list = []; }
    if (!Array.isArray(list)) list = [];

    const key = word.trim().toLowerCase();
    if (isAdding) {
      if (!list.some(it => String(it.word || '').toLowerCase() === key)) {
        list.push({
          word: key,
          originalWord: word.trim(),
          exp: (meaning || '').trim() || '已在工作台收藏',
          id: pageId || `local_${Date.now()}`,
          ...(lang === 'ja' ? { lang: 'ja' } : {})
        });
      }
    } else {
      list = list.filter(it => String(it.word || '').toLowerCase() !== key);
    }
    await chrome.storage.local.set({ lexipro_notion_data_v5: JSON.stringify(list) });
  } catch (e) {}
}

function getNotionHeaders(token) {
  return {
    'Authorization': `Bearer ${token}`,
    'Notion-Version': '2022-06-28',
    'Content-Type': 'application/json'
  };
}

/**
 * Check if a word is favorited in the local cache
 */
export function getLocalFavoriteStatus(word, lang = 'en') {
  if (!word) return { isFav: false, pageId: null };
  const cache = getLocalCache();
  const langCache = cache[lang] || {};
  const normalized = word.trim().toLowerCase();
  const pageId = langCache[normalized];
  return {
    isFav: Boolean(pageId),
    pageId: pageId || null
  };
}

/**
 * Update local cache status
 */
export function setLocalFavoriteStatus(word, lang = 'en', pageId = null, isFav = true) {
  if (!word) return;
  const cache = getLocalCache();
  if (!cache[lang]) cache[lang] = {};
  const normalized = word.trim().toLowerCase();
  if (isFav && pageId) {
    cache[lang][normalized] = pageId;
  } else {
    delete cache[lang][normalized];
  }
  saveLocalCache(cache);
}

/**
 * Check if a word exists in Notion database
 */
export async function checkWordInNotion(word, lang = 'en', credentials = {}) {
  if (!word || !word.trim()) {
    return { exists: false, pageId: null };
  }

  const cleanWord = word.trim();
  const local = getLocalFavoriteStatus(cleanWord, lang);

  if (isExtensionRuntime()) {
    const token = credentials?.token;
    const databaseId = credentials?.databaseId;
    if (!token || !databaseId) {
      return { exists: local.isFav, pageId: local.pageId };
    }
    const titleProp = lang === 'ja' ? '名称' : 'Words';
    try {
      const res = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
        method: 'POST',
        headers: getNotionHeaders(token),
        body: JSON.stringify({
          filter: { property: titleProp, title: { equals: cleanWord } },
          page_size: 1
        })
      });
      if (!res.ok) return { exists: local.isFav, pageId: local.pageId };
      const data = await res.json();
      const exists = Boolean(data.results?.length > 0);
      const foundPageId = exists ? data.results[0].id : null;
      setLocalFavoriteStatus(cleanWord, lang, foundPageId, exists);
      return { exists, pageId: foundPageId };
    } catch (e) {
      return { exists: local.isFav, pageId: local.pageId };
    }
  }

  try {
    const res = await fetch('/api/notion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'check',
        word: cleanWord,
        lang,
        token: credentials.token,
        databaseId: credentials.databaseId
      })
    });

    if (!res.ok) {
      return { exists: local.isFav, pageId: local.pageId };
    }

    const data = await res.json();
    setLocalFavoriteStatus(cleanWord, lang, data.pageId, data.exists);
    return {
      exists: Boolean(data.exists),
      pageId: data.pageId || null
    };
  } catch (e) {
    return { exists: local.isFav, pageId: local.pageId };
  }
}

/**
 * Add a word to Notion database (and local extension vocab list)
 */
export async function addWordToNotion(word, meaning = '', lang = 'en', credentials = {}) {
  if (!word || !word.trim()) {
    throw new Error('生词内容不能为空');
  }

  const cleanWord = word.trim();

  if (isExtensionRuntime()) {
    const token = credentials?.token;
    const databaseId = credentials?.databaseId;
    const titleProp = lang === 'ja' ? '名称' : 'Words';
    let pageId = `local_${Date.now()}`;
    let alreadyExisted = false;

    if (token && databaseId) {
      const headers = getNotionHeaders(token);
      const checkRes = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          filter: { property: titleProp, title: { equals: cleanWord } },
          page_size: 1
        })
      });
      if (checkRes.ok) {
        const checkData = await checkRes.json();
        if (checkData.results?.length > 0) {
          pageId = checkData.results[0].id;
          alreadyExisted = true;
        }
      }

      if (!alreadyExisted) {
        const properties = {
          [titleProp]: { title: [{ text: { content: cleanWord } }] }
        };
        if (lang === 'en') {
          if (meaning) {
            properties['Meaning'] = { rich_text: [{ text: { content: meaning.slice(0, 2000) } }] };
          }
          try {
            const sortRes = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
              method: 'POST',
              headers,
              body: JSON.stringify({ sorts: [{ property: 'ID', direction: 'descending' }], page_size: 1 })
            });
            if (sortRes.ok) {
              const sortData = await sortRes.json();
              const maxId = sortData.results?.[0]?.properties?.ID?.number;
              if (typeof maxId === 'number') properties['ID'] = { number: maxId + 1 };
            }
          } catch (e) {}
        }

        const createRes = await fetch('https://api.notion.com/v1/pages', {
          method: 'POST',
          headers,
          body: JSON.stringify({ parent: { database_id: databaseId }, properties })
        });
        if (!createRes.ok) {
          const errData = await createRes.json().catch(() => ({}));
          throw new Error(errData.message || `Notion 同步失败 (${createRes.status})`);
        }
        const createData = await createRes.json();
        pageId = createData.id;
      }
    }

    setLocalFavoriteStatus(cleanWord, lang, pageId, true);
    await syncExtensionLocalVocab(cleanWord, meaning, lang, true, pageId);
    return { success: true, pageId, alreadyExisted };
  }

  const res = await fetch('/api/notion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'add',
      word: cleanWord,
      meaning: meaning.trim(),
      lang,
      token: credentials.token,
      databaseId: credentials.databaseId
    })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error?.message || `Notion 同步失败 (${res.status})`);
  }

  const pageId = data.pageId;
  setLocalFavoriteStatus(cleanWord, lang, pageId, true);

  return {
    success: true,
    pageId,
    alreadyExisted: data.alreadyExisted
  };
}

/**
 * Remove (archive) a word from Notion database (and local extension vocab list)
 */
export async function removeWordFromNotion(pageId, word, lang = 'en', credentials = {}) {
  const cleanWord = word ? word.trim() : '';

  if (isExtensionRuntime()) {
    const token = credentials?.token;
    const databaseId = credentials?.databaseId;
    const titleProp = lang === 'ja' ? '名称' : 'Words';
    if (token && databaseId) {
      let targetPageId = pageId && !String(pageId).startsWith('local_') ? pageId : null;
      const headers = getNotionHeaders(token);
      if (!targetPageId && cleanWord) {
        const searchRes = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            filter: { property: titleProp, title: { equals: cleanWord } },
            page_size: 1
          })
        });
        if (searchRes.ok) {
          const searchData = await searchRes.json();
          if (searchData.results?.length > 0) targetPageId = searchData.results[0].id;
        }
      }
      if (targetPageId) {
        const archiveRes = await fetch(`https://api.notion.com/v1/pages/${targetPageId}`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ archived: true })
        });
        if (!archiveRes.ok) {
          const errData = await archiveRes.json().catch(() => ({}));
          throw new Error(errData.message || `取消收藏失败 (${archiveRes.status})`);
        }
      }
    }
    if (cleanWord) {
      setLocalFavoriteStatus(cleanWord, lang, null, false);
      await syncExtensionLocalVocab(cleanWord, '', lang, false, null);
    }
    return { success: true };
  }

  const res = await fetch('/api/notion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'remove',
      pageId,
      word: cleanWord,
      lang,
      token: credentials.token,
      databaseId: credentials.databaseId
    })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error?.message || `取消收藏失败 (${res.status})`);
  }

  if (cleanWord) {
    setLocalFavoriteStatus(cleanWord, lang, null, false);
  }

  return { success: true };
}

/**
 * Preload recent vocabulary words into local cache for instantaneous lookup
 */
export async function preloadNotionWords(lang = 'en', credentials = {}) {
  if (isExtensionRuntime()) {
    const token = credentials?.token;
    const databaseId = credentials?.databaseId;
    if (!token || !databaseId) return;
    const titleProp = lang === 'ja' ? '名称' : 'Words';
    try {
      const listRes = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
        method: 'POST',
        headers: getNotionHeaders(token),
        body: JSON.stringify({ page_size: 100 })
      });
      if (!listRes.ok) return;
      const listData = await listRes.json();
      const cache = getLocalCache();
      if (!cache[lang]) cache[lang] = {};
      (listData.results || []).forEach(r => {
        const titleArr = r.properties?.[titleProp]?.title || [];
        const wordText = titleArr.map(t => t.plain_text).join('').trim();
        if (wordText && r.id) {
          cache[lang][wordText.toLowerCase()] = r.id;
        }
      });
      saveLocalCache(cache);
    } catch (e) {}
    return;
  }

  try {
    const res = await fetch('/api/notion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'list',
        lang,
        token: credentials.token,
        databaseId: credentials.databaseId
      })
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.words && Array.isArray(data.words)) {
      const cache = getLocalCache();
      if (!cache[lang]) cache[lang] = {};
      data.words.forEach(item => {
        if (item.word && item.id) {
          cache[lang][item.word.trim().toLowerCase()] = item.id;
        }
      });
      saveLocalCache(cache);
    }
  } catch (e) {}
}
