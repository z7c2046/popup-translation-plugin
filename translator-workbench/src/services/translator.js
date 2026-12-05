function isExtensionRuntime() {
  return typeof chrome !== 'undefined' && Boolean(chrome.runtime) && typeof chrome.runtime.sendMessage === 'function';
}

function extGmXhr({ url, method = 'GET', headers = {}, data = null, timeout = 30000 }) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({
      type: 'GM_XHR',
      details: { url, method, headers, data, timeout }
    }, (res) => {
      const err = chrome.runtime?.lastError;
      if (err) {
        reject(new Error(err.message));
        return;
      }
      if (!res || !res.success) {
        reject(new Error(res?.error || '扩展后台请求失败'));
        return;
      }
      resolve(res.response);
    });
  });
}

function generateKimiTrafficId() {
  return Array.from({ length: 20 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
}

function getKimiHeaders(token) {
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
    'Origin': 'https://kimi.moonshot.cn',
    'Referer': 'https://kimi.moonshot.cn/',
    'X-Traffic-Id': generateKimiTrafficId()
  };
}

function isJwtExpiring(token, thresholdSeconds = 86400 * 3) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length < 2) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    if (!payload.exp) return false;
    return (payload.exp - Math.floor(Date.now() / 1000)) < thresholdSeconds;
  } catch (e) {
    return false;
  }
}

async function renewKimiTokensDirect(refreshToken) {
  if (!refreshToken) throw new Error('未配置 Kimi Refresh Token，无法刷新凭证');
  const res = await extGmXhr({
    url: 'https://kimi.moonshot.cn/api/auth/token/refresh',
    method: 'GET',
    headers: getKimiHeaders(refreshToken),
    timeout: 20000
  });
  if (res.status !== 200) {
    throw new Error(`Kimi 令牌刷新失败 (HTTP ${res.status})`);
  }
  const data = JSON.parse(res.responseText || '{}');
  if (!data.access_token) {
    throw new Error('Kimi 未返回有效的 Access Token');
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshToken
  };
}

function parseKimiSseText(rawText) {
  const lines = String(rawText || '').split('\n');
  let fullText = '';
  let latestAllText = '';
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) continue;
    const jsonStr = trimmed.slice(5).trim();
    if (!jsonStr || jsonStr === '[DONE]') continue;
    try {
      const evt = JSON.parse(jsonStr);
      if (evt.event === 'cmpl' && evt.text) {
        fullText += evt.text;
      } else if (evt.event === 'all_completion' && evt.text) {
        latestAllText = evt.text;
      }
    } catch (e) {}
  }
  return (latestAllText || fullText).trim();
}

async function executeKimiDirect({ messages, refreshToken, accessToken, enableThinking = false }) {
  let curAccess = accessToken;
  let curRefresh = refreshToken;
  let updatedAccessToken = null;
  let updatedRefreshToken = null;

  if ((!curAccess || isJwtExpiring(curAccess, 86400 * 3)) && curRefresh) {
    const fresh = await renewKimiTokensDirect(curRefresh);
    curAccess = fresh.accessToken;
    curRefresh = fresh.refreshToken;
    updatedAccessToken = curAccess;
    updatedRefreshToken = curRefresh;
  }

  let promptContent = '';
  for (const msg of messages) {
    if (msg.role === 'system') promptContent += `[系统要求]:\n${msg.content}\n\n`;
    else if (msg.role === 'user') promptContent += `[待翻译内容]:\n${msg.content}`;
  }
  if (!promptContent) promptContent = messages.map(m => m.content).join('\n\n');

  const attempt = async (token, isRetry = false) => {
    const chatRes = await extGmXhr({
      url: 'https://kimi.moonshot.cn/api/chat',
      method: 'POST',
      headers: getKimiHeaders(token),
      data: JSON.stringify({ name: '翻译会话', is_example: false }),
      timeout: 20000
    });

    if (chatRes.status === 401 && !isRetry && curRefresh) {
      const fresh = await renewKimiTokensDirect(curRefresh);
      curAccess = fresh.accessToken;
      curRefresh = fresh.refreshToken;
      updatedAccessToken = curAccess;
      updatedRefreshToken = curRefresh;
      return attempt(curAccess, true);
    }

    if (chatRes.status < 200 || chatRes.status >= 300) {
      throw new Error(`Kimi 创建会话失败 (HTTP ${chatRes.status})`);
    }

    const chatData = JSON.parse(chatRes.responseText || '{}');
    const chatId = chatData.id;
    if (!chatId) throw new Error('Kimi 会话响应缺少 ID');

    try {
      const streamRes = await extGmXhr({
        url: `https://kimi.moonshot.cn/api/chat/${chatId}/completion/stream`,
        method: 'POST',
        headers: {
          ...getKimiHeaders(token),
          'Accept': 'text/event-stream'
        },
        data: JSON.stringify({
          model: enableThinking ? 'k2' : 'kimi',
          kimiplus_id: 'kimi',
          messages: [{ role: 'user', content: promptContent }],
          refs: [],
          use_search: false
        }),
        timeout: 45000
      });

      if (streamRes.status < 200 || streamRes.status >= 300) {
        throw new Error(`Kimi 生成失败 (HTTP ${streamRes.status})`);
      }

      const content = parseKimiSseText(streamRes.responseText);
      if (!content) throw new Error('Kimi 返回了空结果');
      return content;
    } finally {
      extGmXhr({
        url: `https://kimi.moonshot.cn/api/chat/${chatId}`,
        method: 'DELETE',
        headers: getKimiHeaders(token),
        timeout: 5000
      }).catch(() => {});
    }
  };

  const content = await attempt(curAccess, false);
  return { content, updatedAccessToken, updatedRefreshToken };
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    const err = new Error('已取消本次翻译');
    err.name = 'AbortError';
    throw err;
  }
}

export async function executeTranslation({
  provider,
  query,
  activeLang,
  prompts,
  siliconflow,
  kimi_free,
  apiMode = 'vercel',
  corsProxy = '',
  disableThinking = true,
  signal = undefined
}) {
  throwIfAborted(signal);
  const systemPrompt = activeLang === 'ja' ? prompts.ja : prompts.en;
  const isThinkingEnabled = disableThinking === false;

  // 扩展运行时：完全脱离 Vercel 后端，在本地扩展环境直接调用模型 API
  if (isExtensionRuntime()) {
    if (provider === 'kimi_free') {
      const res = await executeKimiDirect({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: query }
        ],
        refreshToken: kimi_free?.refreshToken || '',
        accessToken: kimi_free?.accessToken || '',
        enableThinking: isThinkingEnabled
      });
      throwIfAborted(signal);
      return {
        content: res.content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim(),
        updatedAccessToken: res.updatedAccessToken,
        updatedRefreshToken: res.updatedRefreshToken
      };
    }

    const sfKey = siliconflow?.key || '';
    if (!sfKey) {
      throw new Error('请先在设置中心配置 SiliconFlow API Key 或切换到 Kimi 免费版。');
    }
    const directUrl = siliconflow?.url || 'https://api.siliconflow.cn/v1/chat/completions';
    const response = await fetch(directUrl, {
      method: 'POST',
      signal,
      headers: {
        'Authorization': `Bearer ${sfKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: siliconflow?.model || 'Qwen/Qwen3-8B',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: query }
        ],
        temperature: 0.1,
        max_tokens: 1500,
        enable_thinking: isThinkingEnabled
      })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error?.message || `HTTP ${response.status}`);
    }

    const data = await response.json();
    let rawResult = data.choices?.[0]?.message?.content;
    if (!rawResult) throw new Error('模型返回了空数据内容。');
    rawResult = rawResult.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    return { content: rawResult };
  }

  let fetchUrl;
  let fetchHeaders;
  let fetchBody;

  if (apiMode === 'vercel') {
    fetchUrl = '/api/translate';
    fetchHeaders = { 'Content-Type': 'application/json' };
    fetchBody = {
      provider,
      model: siliconflow.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: query }
      ],
      key: siliconflow.key,
      refreshToken: kimi_free.refreshToken,
      accessToken: kimi_free.accessToken,
      temperature: 0.1,
      max_tokens: 1500,
      enable_thinking: isThinkingEnabled
    };
  } else {
    if (provider === 'siliconflow') {
      let directUrl = siliconflow.url || 'https://api.siliconflow.cn/v1/chat/completions';
      if (corsProxy) {
        const proxyUrl = corsProxy.endsWith('/') ? corsProxy : `${corsProxy}/`;
        directUrl = `${proxyUrl}${directUrl}`;
      }
      fetchUrl = directUrl;
      fetchHeaders = {
        'Authorization': `Bearer ${siliconflow.key}`,
        'Content-Type': 'application/json'
      };
      fetchBody = {
        model: siliconflow.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: query }
        ],
        temperature: 0.1,
        max_tokens: 1500,
        enable_thinking: isThinkingEnabled
      };
    } else {
      fetchUrl = '/api/translate';
      fetchHeaders = { 'Content-Type': 'application/json' };
      fetchBody = {
        provider: 'kimi_free',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: query }
        ],
        refreshToken: kimi_free.refreshToken,
        accessToken: kimi_free.accessToken,
        enableThinking: isThinkingEnabled
      };
    }
  }

  const response = await fetch(fetchUrl, {
    method: 'POST',
    signal,
    headers: fetchHeaders,
    body: JSON.stringify(fetchBody)
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    const errMsg = errData.error?.message || `HTTP ${response.status}`;
    throw new Error(errMsg);
  }

  const data = await response.json();
  let rawResult = data.choices?.[0]?.message?.content;
  if (!rawResult) {
    throw new Error('模型返回了空数据内容。');
  }

  rawResult = rawResult.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

  return {
    content: rawResult,
    updatedAccessToken: data.updatedAccessToken,
    updatedRefreshToken: data.updatedRefreshToken
  };
}

export async function renewKimiTokens(refreshToken) {
  if (isExtensionRuntime()) {
    return renewKimiTokensDirect(refreshToken);
  }

  const res = await fetch('/api/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'refresh_kimi',
      refreshToken
    })
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `HTTP ${res.status}`);
  }

  const data = await res.json();
  return {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken
  };
}
