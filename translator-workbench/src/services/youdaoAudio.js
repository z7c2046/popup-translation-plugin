let currentPlayingAudio = null;
let playRequestId = 0;
const prefetchedEdgeWords = new Set();

export function prefetchWordAudio(word, activeLang = 'en') {
  const cleanWord = String(word || '').trim().replace(/^[#*`\s]+|[#*`\s]+$/g, '');
  if (!cleanWord || cleanWord.length > 160) return;

  const hasExtRuntime = typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function';
  if (!hasExtRuntime) return;

  const resolvedLang = detectSpeechLanguage(cleanWord, activeLang);
  const key = `${resolvedLang}|${cleanWord}`;
  if (prefetchedEdgeWords.has(key)) return;
  if (prefetchedEdgeWords.size >= 120) {
    const first = prefetchedEdgeWords.values().next().value;
    prefetchedEdgeWords.delete(first);
  }
  prefetchedEdgeWords.add(key);

  const run = async () => {
    try {
      if (chrome.storage?.local) {
        const cfg = await chrome.storage.local.get({ lexipro_tts_engine: 'edge' });
        if ((cfg.lexipro_tts_engine || 'edge') !== 'edge') return;
      }
      chrome.runtime.sendMessage({
        type: 'EDGE_TTS_PREFETCH',
        text: cleanWord,
        langHint: resolvedLang
      }, () => { void chrome.runtime?.lastError; });
    } catch (e) {}
  };
  run();
}

function detectSpeechLanguage(text, activeLang = 'en') {
  const clean = String(text || '').trim();
  if (activeLang === 'ja' || /[\u3040-\u309F\u30A0-\u30FF\u31F0-\u31FF\uFF65-\uFF9F]/.test(clean)) {
    return 'ja';
  }
  if (/[\u4e00-\u9fa5]/.test(clean) && !/[A-Za-z]/.test(clean)) {
    return 'zh';
  }
  return 'en';
}

function fallbackSpeechSynthesis(cleanWord, lang) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(cleanWord);
    utt.lang = lang === 'ja' ? 'ja-JP' : lang === 'zh' ? 'zh-CN' : 'en-US';
    utt.rate = 0.95;
    window.speechSynthesis.speak(utt);
  } catch (e) {}
}

function playWithYoudao(cleanWord, lang, reqId, onStatusChange) {
  let audioUrl;
  if (lang === 'ja') {
    audioUrl = `https://dict.youdao.com/dictvoice?le=jap&audio=${encodeURIComponent(cleanWord)}`;
  } else if (lang === 'zh') {
    audioUrl = `https://dict.youdao.com/dictvoice?le=zh&audio=${encodeURIComponent(cleanWord)}`;
  } else {
    audioUrl = `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(cleanWord)}&type=2`;
  }

  const audio = new Audio(audioUrl);
  currentPlayingAudio = audio;

  audio.onended = () => {
    if (reqId === playRequestId && onStatusChange) onStatusChange(false);
    if (currentPlayingAudio === audio) currentPlayingAudio = null;
  };

  audio.onerror = () => {
    if (reqId === playRequestId && onStatusChange) onStatusChange(false);
    if (currentPlayingAudio === audio) currentPlayingAudio = null;
    if (reqId === playRequestId) {
      fallbackSpeechSynthesis(cleanWord, lang);
    }
  };

  audio.play().catch(() => {
    if (reqId === playRequestId && onStatusChange) onStatusChange(false);
    if (reqId === playRequestId) {
      fallbackSpeechSynthesis(cleanWord, lang);
    }
  });
}

export function playWordAudioWithYoudao(word, activeLang = 'en', onStatusChange = null) {
  if (!word) return false;

  const cleanWord = String(word).trim().replace(/^[#*`\s]+|[#*`\s]+$/g, '');
  if (!cleanWord) return false;

  const reqId = ++playRequestId;

  if (currentPlayingAudio) {
    try {
      currentPlayingAudio.pause();
      currentPlayingAudio.currentTime = 0;
    } catch (e) {}
    currentPlayingAudio = null;
  }

  const resolvedLang = detectSpeechLanguage(cleanWord, activeLang);
  if (onStatusChange) onStatusChange(true);

  const hasExtRuntime = typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function';
  if (hasExtRuntime) {
    const finishStatus = () => {
      if (reqId === playRequestId && onStatusChange) onStatusChange(false);
    };

    const run = async () => {
      let ttsEngine = 'edge';
      try {
        if (chrome.storage?.local) {
          const cfg = await chrome.storage.local.get({ lexipro_tts_engine: 'edge' });
          ttsEngine = cfg.lexipro_tts_engine || 'edge';
        }
      } catch (e) {}

      if (reqId !== playRequestId) return;

      if (ttsEngine !== 'youdao') {
        try {
          chrome.runtime.sendMessage({ type: 'EDGE_TTS_STOP' }, () => { void chrome.runtime?.lastError; });
          chrome.runtime.sendMessage({
            type: 'EDGE_TTS_PLAY',
            text: cleanWord,
            langHint: resolvedLang
          }, (res) => {
            if (reqId !== playRequestId) return;
            const err = chrome.runtime?.lastError;
            if (!err && res && res.success) {
              setTimeout(finishStatus, 450);
            } else {
              playWithYoudao(cleanWord, resolvedLang, reqId, onStatusChange);
            }
          });
          return;
        } catch (e) {}
      }

      playWithYoudao(cleanWord, resolvedLang, reqId, onStatusChange);
    };

    run();
    return true;
  }

  playWithYoudao(cleanWord, resolvedLang, reqId, onStatusChange);
  return true;
}

export function stopWordAudio() {
  ++playRequestId;
  if (currentPlayingAudio) {
    try {
      currentPlayingAudio.pause();
      currentPlayingAudio.currentTime = 0;
    } catch (e) {}
    currentPlayingAudio = null;
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
    } catch (e) {}
  }
  const hasExtRuntime = typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function';
  if (hasExtRuntime) {
    try {
      chrome.runtime.sendMessage({ type: 'EDGE_TTS_STOP' }, () => { void chrome.runtime?.lastError; });
    } catch (e) {}
  }
}
