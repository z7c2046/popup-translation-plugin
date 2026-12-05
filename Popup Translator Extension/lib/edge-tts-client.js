/**
 * Microsoft Edge Online Neural TTS WebSocket Client
 * 支持在 Chrome 扩展 Offscreen Document 中直连微软神经语音服务 (支持英文、日文、中文)
 */

const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const CHROMIUM_FULL_VERSION = '143.0.3650.75';
const SEC_MS_GEC_VERSION = `2-${CHROMIUM_FULL_VERSION}`;
const WIN_EPOCH = 11644473600;
const S_TO_NS = 1e9;

const _SHA256_INITIAL = [0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A, 0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19];
const _SHA256_STATE = [0xFD9FBEA2, 0x91243CE7, 0xBE499094, 0xCD2E1E0A, 0x6C006F49, 0x04BD35AB, 0xFEB0A7E4, 0x03EFFBD2];
const _SHA256_SCHEDULE = [0xEB24BF9E, 0x1558691F, 0xA0C09EE2, 0x0CFA32BA, 0xA622EE8C, 0xD1DD9491, 0xC0DD25A0, 0xF9E70AB6, 0xF0C31573, 0x7058CE4E, 0x7188E606, 0x00E5AB33, 0xD258B060, 0x72766564];
const _SHA256_ROUND_CONSTANTS = [
  0x428A2F98, 0x71374491, 0xB5C0FBCF, 0xE9B5DBA5, 0x3956C25B, 0x59F111F1, 0x923F82A4, 0xAB1C5ED5,
  0xD807AA98, 0x12835B01, 0x243185BE, 0x550C7DC3, 0x72BE5D74, 0x80DEB1FE, 0x9BDC06A7, 0xC19BF174,
  0xE49B69C1, 0xEFBE4786, 0x0FC19DC6, 0x240CA1CC, 0x2DE92C6F, 0x4A7484AA, 0x5CB0A9DC, 0x76F988DA,
  0x983E5152, 0xA831C66D, 0xB00327C8, 0xBF597FC7, 0xC6E00BF3, 0xD5A79147, 0x06CA6351, 0x14292967,
  0x27B70A85, 0x2E1B2138, 0x4D2C6DFC, 0x53380D13, 0x650A7354, 0x766A0ABB, 0x81C2C92E, 0x92722C85,
  0xA2BFE8A1, 0xA81A664B, 0xC24B8B70, 0xC76C51A3, 0xD192E819, 0xD6990624, 0xF40E3585, 0x106AA070,
  0x19A4C116, 0x1E376C08, 0x2748774C, 0x34B0BCB5, 0x391C0CB3, 0x4ED8AA4A, 0x5B9CCA4F, 0x682E6FF3,
  0x748F82EE, 0x78A5636F, 0x84C87814, 0x8CC70208, 0x90BEFFFA, 0xA4506CEB, 0xBEF9A3F7, 0xC67178F2
];
const _SHA256_BLOCK_CONSTANTS = [
  ..._SHA256_ROUND_CONSTANTS.slice(0, 14),
  0xC9DC06A7,
  ..._SHA256_ROUND_CONSTANTS.slice(15)
];
const _CS64_COEFFICIENTS = [
  [0xE82E91B1, 0xB32700D0], [0x44DE24C6, 0x88DFF51D], [0x3BEB65BC, 0x29514038], [0xC89C5933, 0xB328CBDF],
  [0x8D1EC211, 0xD405B4D5], [0x314EF5D5, 0x26E55F3C], [0xE92491B1, 0x607801C6], [0xF0A5B9D5, 0x82B2C1FB],
  [0x06064CF3, 0xFA51A3DA], [0xDA79FA60, 0x207CC464], [0xBED20560, 0x3C3C74F3], [0x89F9C9F8, 0xD2D14B61],
  [0x35FA38C6, 0xBB04A2C1], [0xCB49E3C6, 0xC5626167]
];

let clockSkewSeconds = 0;
const audioCache = new Map();
const MAX_AUDIO_CACHE = 120;
const inFlightSyntheses = new Map();
const STANDBY_SOCKET_TTL_MS = 22000;
let standbyEntry = null;

const rotr = (v, n) => ((v >>> n) | (v << (32 - n))) >>> 0;
const rol16 = (v) => (((v << 16) | (v >>> 16)) >>> 0);
const sigma0 = (v) => (rotr(v, 7) ^ rotr(v, 18) ^ (v >>> 3)) >>> 0;
const sigma1 = (v) => (rotr(v, 17) ^ rotr(v, 19) ^ (v >>> 10)) >>> 0;

function sha256Rounds(state, words, firstRound = 0) {
  let [a, b, c, d, e, f, g, h] = state.map(x => x >>> 0);
  const constants = firstRound === 14 ? _SHA256_BLOCK_CONSTANTS : _SHA256_ROUND_CONSTANTS;
  for (let i = firstRound; i < 64; i++) {
    const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + constants[i] + words[i]) >>> 0;
    const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
    h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
  }
  return [a, b, c, d, e, f, g, h];
}

function expandSchedule(words, firstWord = 16) {
  for (let i = firstWord; i < 64; i++) {
    words.push((sigma1(words[i - 2]) + words[i - 7] + sigma0(words[i - 15]) + words[i - 16]) >>> 0);
  }
}

function sha256Init(dataBytes) {
  const words = new Array(14).fill(0);
  words.push(((dataBytes[0] << 16) | (dataBytes[1] << 8) | dataBytes[2]) >>> 0);
  words.push(((dataBytes[3] << 24) | (dataBytes[4] << 16) | (dataBytes[5] << 8) | dataBytes[6]) >>> 0);
  for (let i = 16; i < 30; i++) {
    let val = _SHA256_SCHEDULE[i - 16];
    if (i - 2 >= 14) {
      val = (val + (i === 16 ? (sigma1(words[i - 2]) ^ 0x000B92C0) : sigma1(words[i - 2]))) >>> 0;
    }
    if (i - 7 >= 14) val = (val + words[i - 7]) >>> 0;
    if (i - 15 >= 14) {
      val = (val + (i === 29 ? (sigma0(words[i - 15]) ^ 0x059C0B80) : sigma0(words[i - 15]))) >>> 0;
    }
    words.push(val >>> 0);
  }
  words.push((sigma1(words[28]) + words[23] + sigma0(words[15]) + words[14] + 0xC9DC06A7 - _SHA256_ROUND_CONSTANTS[14]) >>> 0);
  expandSchedule(words, 31);
  const working = sha256Rounds(_SHA256_STATE, words, 14);
  return _SHA256_INITIAL.map((x, idx) => (x + working[idx]) >>> 0);
}

function customSha256Digest(dataBytes) {
  const length = 57 + dataBytes.length;
  const zeroPad = (55 - (length % 64) + 64) % 64;
  const rest = dataBytes.slice(7);
  const padded = new Uint8Array(rest.length + 1 + zeroPad + 8);
  padded.set(rest, 0);
  padded[rest.length] = 0x80;
  const view = new DataView(padded.buffer);
  const bitLen = BigInt(length) * 8n;
  view.setUint32(padded.length - 8, Number(bitLen >> 32n), false);
  view.setUint32(padded.length - 4, Number(bitLen & 0xFFFFFFFFn), false);

  let state = sha256Init(dataBytes.slice(0, 7));
  for (let offset = 0; offset < padded.length; offset += 64) {
    const words = [];
    for (let j = 0; j < 16; j++) words.push(view.getUint32(offset + j * 4, false));
    expandSchedule(words);
    const working = sha256Rounds(state, words);
    state = state.map((x, idx) => (x + working[idx]) >>> 0);
  }
  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  state.forEach((w, idx) => outView.setUint32(idx * 4, w, false));
  return out;
}

function cs64Digest(dataBytes, digestBytes) {
  const dView = new DataView(digestBytes.buffer);
  const keyA = (dView.getUint32(0, true) | 1) >>> 0;
  const keyB = (dView.getUint32(4, true) | 1) >>> 0;
  const factors = [Math.imul(keyA, 0x82893933) >>> 0, Math.imul(keyB, 0x82893933) >>> 0];
  const terms = _CS64_COEFFICIENTS.map(([c], idx) => Math.imul(c, factors[idx % 2]) >>> 0);
  const offsets = _CS64_COEFFICIENTS.map(([, o]) => o >>> 0);

  const prefixed = new Uint8Array(1 + dataBytes.length);
  prefixed.set(dataBytes, 1);
  const padLen = (-prefixed.length % 4 + 4) % 4;
  const padded = new Uint8Array(prefixed.length + padLen);
  padded.set(prefixed, 0);
  const pv = new DataView(padded.buffer);
  const words = [];
  for (let i = 0; i < padded.length; i += 4) words.push(pv.getUint32(i, true));
  if (words.length % 2 === 1) words.push(0);

  words.forEach((word, idx) => {
    let term = Math.imul(word, idx % 2 === 0 ? keyA : keyB) >>> 0;
    let offset = Math.imul(rol16(word), idx % 2 === 0 ? 0xEF0569FB : 0xC31713DB) >>> 0;
    if (idx === 0) {
      term = (term + (Math.imul(0xF2F90B1A, factors[0]) >>> 0)) >>> 0;
      offset = (offset + 0x0B1A0000) >>> 0;
    }
    terms.push(term);
    offsets.push(offset);
  });

  let swapAcc = 0, swapLast = 0, state = 0, acc = 0;
  for (let i = 0; i < terms.length; i += 2) {
    const x = terms[i], y = terms[i + 1];
    let q = Math.imul(rol16((offsets[i] + x) >>> 0), 0x76F50F34) >>> 0;
    swapAcc = (swapAcc + ((Math.imul(rol16(q), 0xC3EFEA97) + q) >>> 0)) >>> 0;
    q = Math.imul(rol16((offsets[i + 1] + y) >>> 0), 0x1881CE3C) >>> 0;
    swapLast = (Math.imul(rol16(q), 0x35BD1EC9) + q) >>> 0;
    swapAcc = (swapAcc + swapLast) >>> 0;

    state = (Math.imul(state, keyA) + x) >>> 0;
    state = Math.imul(rol16(state), 0xCF98B111) >>> 0;
    state = Math.imul(rol16(state), 0x87085B9F) >>> 0;
    state = Math.imul(rol16(state), 0x12CEB96D) >>> 0;
    state = Math.imul(rol16(state), 0x257E1D83) >>> 0;
    acc = (acc + state) >>> 0;
    const t = (Math.imul(state, keyB) + y) >>> 0;
    const t2 = Math.imul(rol16(t), 0xA27416F5) >>> 0;
    const t3 = Math.imul(rol16(t2), 0xD38396FF) >>> 0;
    state = Math.imul(rol16(Math.imul(rol16(t3), 0x7C932B89) >>> 0), 0xBFA49F69) >>> 0;
    acc = (acc + state) >>> 0;
  }

  const out = new Uint8Array(8);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, (swapLast ^ state) >>> 0, true);
  ov.setUint32(4, (swapAcc ^ acc) >>> 0, true);
  return out;
}

export function generateSecMsGecV2(unixSeconds = null) {
  let ticks = (unixSeconds !== null ? unixSeconds : (Date.now() / 1000 + clockSkewSeconds)) + WIN_EPOCH;
  ticks -= ticks % 300;
  ticks *= S_TO_NS / 100;
  const bytes = new TextEncoder().encode(`${Math.round(ticks)}${TRUSTED_CLIENT_TOKEN}`);
  const digest = customSha256Digest(bytes);
  const cs64 = cs64Digest(bytes, digest);
  const toHex = (arr) => Array.from(arr, b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `${toHex(cs64)}-${toHex(digest)}`;
}

export function detectSpeechLang(text, langHint = '') {
  const clean = String(text || '').trim();
  if (langHint === 'ja') return 'ja';
  if (langHint === 'zh') return 'zh';
  // 包含平假名、片假名、半角片假名或日语汉字标点，明确判定为日语
  if (/[\u3040-\u309F\u30A0-\u30FF\u31F0-\u31FF\uFF65-\uFF9F]/.test(clean)) return 'ja';
  if (langHint === 'en') {
    if (/^[A-Za-z0-9\s.,'"?!:;()\-_/]+$/.test(clean) || /[A-Za-z]/.test(clean)) return 'en';
  }
  if (/[\u4E00-\u9FFF]/.test(clean) && !/[A-Za-z]/.test(clean)) return 'zh';
  return 'en';
}

export function resolveEdgeTtsVoice(text, langHint = '', preferred = {}) {
  const lang = detectSpeechLang(text, langHint);
  if (lang === 'ja') {
    return {
      lang: 'ja-JP',
      voiceName: preferred.jaVoice || 'ja-JP-NanamiNeural'
    };
  }
  if (lang === 'zh') {
    return {
      lang: 'zh-CN',
      voiceName: preferred.zhVoice || 'zh-CN-XiaoxiaoNeural'
    };
  }
  return {
    lang: 'en-US',
    voiceName: preferred.enVoice || 'en-US-AriaNeural'
  };
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function randomHex32() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

async function syncServerClockSkew() {
  try {
    const res = await fetch(`https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/voices/list?trustedclienttoken=${TRUSTED_CLIENT_TOKEN}`);
    const dateHdr = res.headers.get('date');
    if (dateHdr) {
      const serverSec = Date.parse(dateHdr) / 1000;
      if (Number.isFinite(serverSec)) {
        clockSkewSeconds = serverSec - (Date.now() / 1000);
        return true;
      }
    }
  } catch (e) {}
  return false;
}

function buildSpeechConfigMessage() {
  return (
    `Content-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
    JSON.stringify({
      context: {
        synthesis: {
          audio: {
            metadataoptions: { sentenceBoundaryEnabled: false, wordBoundaryEnabled: false },
            outputFormat: 'audio-24khz-48kbitrate-mono-mp3'
          }
        }
      }
    })
  );
}

function buildSsmlMessage(reqId, text, voiceInfo, rate = '+0%') {
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${voiceInfo.lang}"><voice name="${voiceInfo.voiceName}"><prosody rate="${rate}">${escapeXml(text)}</prosody></voice></speak>`;
  return `X-RequestId:${reqId}\r\nContent-Type:application/ssml+xml\r\nPath:ssml\r\n\r\n${ssml}`;
}

function clearStandbyEntry(target = null) {
  if (!standbyEntry) return;
  if (target && standbyEntry !== target) return;
  const entry = standbyEntry;
  standbyEntry = null;
  entry.failed = true;
  try {
    if (entry.ws && (entry.ws.readyState === 0 || entry.ws.readyState === 1)) {
      entry.ws.onopen = null;
      entry.ws.onerror = null;
      entry.ws.onclose = null;
      entry.ws.onmessage = null;
      entry.ws.close();
    }
  } catch (e) {}
}

export function prewarmEdgeSocket() {
  if (typeof WebSocket === 'undefined') return Promise.resolve(false);
  const now = Date.now();
  if (
    standbyEntry &&
    !standbyEntry.failed &&
    now - standbyEntry.createdAt < STANDBY_SOCKET_TTL_MS &&
    standbyEntry.ws &&
    (standbyEntry.ws.readyState === 0 || standbyEntry.ws.readyState === 1)
  ) {
    return standbyEntry.readyPromise.then(() => true).catch(() => false);
  }

  clearStandbyEntry();

  const connId = randomHex32();
  const secMsGec = generateSecMsGecV2();
  const wsUrl = `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}&Sec-MS-GEC=${secMsGec}&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}&ConnectionId=${connId}`;

  let ws;
  try {
    ws = new WebSocket(wsUrl);
    ws.binaryType = 'arraybuffer';
  } catch (e) {
    return Promise.resolve(false);
  }

  const entry = {
    ws,
    createdAt: now,
    failed: false,
    readyPromise: null
  };

  entry.readyPromise = new Promise((resolve, reject) => {
    const prewarmTimer = setTimeout(() => {
      entry.failed = true;
      clearStandbyEntry(entry);
      reject(new Error('Standby WebSocket prewarm timeout'));
    }, 6000);

    ws.onopen = () => {
      clearTimeout(prewarmTimer);
      if (standbyEntry !== entry || entry.failed) {
        reject(new Error('Standby WebSocket superseded'));
        return;
      }
      try {
        ws.send(buildSpeechConfigMessage());
        resolve(entry);
      } catch (e) {
        entry.failed = true;
        clearStandbyEntry(entry);
        reject(e);
      }
    };

    ws.onerror = () => {
      clearTimeout(prewarmTimer);
      entry.failed = true;
      if (standbyEntry === entry) standbyEntry = null;
      reject(new Error('Standby WebSocket error'));
    };

    ws.onclose = () => {
      clearTimeout(prewarmTimer);
      entry.failed = true;
      if (standbyEntry === entry) standbyEntry = null;
      reject(new Error('Standby WebSocket closed'));
    };
  });

  // Prevent unhandled rejection when prewarm runs fire-and-forget
  entry.readyPromise.catch(() => {});
  standbyEntry = entry;
  return entry.readyPromise.then(() => true).catch(() => false);
}

function takeStandbySocket() {
  if (!standbyEntry) return null;
  const entry = standbyEntry;
  standbyEntry = null;
  const age = Date.now() - entry.createdAt;
  if (
    entry.failed ||
    age >= STANDBY_SOCKET_TTL_MS ||
    !entry.ws ||
    (entry.ws.readyState !== 0 && entry.ws.readyState !== 1)
  ) {
    try {
      if (entry.ws && (entry.ws.readyState === 0 || entry.ws.readyState === 1)) {
        entry.ws.close();
      }
    } catch (e) {}
    return null;
  }
  return entry;
}

function openEdgeTtsSocket(
  text,
  voiceInfo,
  rate = '+0%',
  { onChunk = null, shouldAbort = null, useStandby = true } = {}
) {
  return new Promise((resolve, reject) => {
    const reqId = randomHex32();
    const audioChunks = [];
    let settled = false;
    let usedStandby = false;
    let ws = null;

    const timeoutId = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { ws?.close(); } catch (e) {}
        reject(new Error('Edge TTS WebSocket timeout'));
      }
    }, 8000);

    const finishError = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      try { ws?.close(); } catch (e) {}
      reject(err instanceof Error ? err : new Error(String(err || 'Edge TTS error')));
    };

    const attachSynthesisHandlers = (socket, alreadyConfigured) => {
      ws = socket;

      socket.onmessage = async (event) => {
        try {
          if (shouldAbort && shouldAbort()) {
            finishError(new Error('Edge TTS aborted'));
            return;
          }

          if (typeof event.data === 'string') {
            if (event.data.includes('Path:turn.end')) {
              settled = true;
              clearTimeout(timeoutId);
              try { socket.close(); } catch (e) {}
              const totalLen = audioChunks.reduce((sum, c) => sum + c.byteLength, 0);
              if (!totalLen) {
                reject(new Error('Edge TTS returned empty audio stream'));
                return;
              }
              const merged = new Uint8Array(totalLen);
              let offset = 0;
              for (const chunk of audioChunks) {
                merged.set(chunk, offset);
                offset += chunk.byteLength;
              }
              // Keep next click warm without blocking current return
              Promise.resolve().then(() => prewarmEdgeSocket());
              resolve(merged.buffer);
            }
            return;
          }

          let buffer = event.data;
          if (buffer instanceof Blob) {
            buffer = await buffer.arrayBuffer();
          }
          if (buffer instanceof ArrayBuffer && buffer.byteLength > 2) {
            const view = new DataView(buffer);
            const headerLen = view.getUint16(0, false);
            const dataOffset = 2 + headerLen;
            if (dataOffset < buffer.byteLength) {
              const chunk = new Uint8Array(buffer, dataOffset);
              audioChunks.push(chunk);
              if (onChunk && (!shouldAbort || !shouldAbort())) {
                try {
                  onChunk(chunk);
                } catch (e) {}
              }
            }
          }
        } catch (e) {
          finishError(e);
        }
      };

      socket.onerror = () => {
        if (usedStandby && audioChunks.length === 0 && !settled) {
          settled = true;
          clearTimeout(timeoutId);
          try { socket.close(); } catch (e) {}
          openEdgeTtsSocket(text, voiceInfo, rate, { onChunk, shouldAbort, useStandby: false })
            .then(resolve)
            .catch(reject);
          return;
        }
        finishError(new Error('Edge TTS WebSocket handshake or transport error'));
      };

      socket.onclose = (ev) => {
        if (settled) return;
        if (usedStandby && audioChunks.length === 0) {
          settled = true;
          clearTimeout(timeoutId);
          openEdgeTtsSocket(text, voiceInfo, rate, { onChunk, shouldAbort, useStandby: false })
            .then(resolve)
            .catch(reject);
          return;
        }
        finishError(new Error(`Edge TTS closed prematurely (${ev.code})`));
      };

      const sendRequestPayload = () => {
        try {
          if (!alreadyConfigured) {
            socket.send(buildSpeechConfigMessage());
          }
          socket.send(buildSsmlMessage(reqId, text, voiceInfo, rate));
        } catch (e) {
          finishError(e);
        }
      };

      if (socket.readyState === 1) {
        sendRequestPayload();
      } else {
        socket.onopen = sendRequestPayload;
      }
    };

    const standby = useStandby ? takeStandbySocket() : null;
    if (standby) {
      usedStandby = true;
      standby.readyPromise
        .then(() => {
          if (settled) return;
          if (shouldAbort && shouldAbort()) {
            finishError(new Error('Edge TTS aborted'));
            return;
          }
          if (standby.ws && standby.ws.readyState === 1) {
            attachSynthesisHandlers(standby.ws, true);
          } else {
            settled = true;
            clearTimeout(timeoutId);
            openEdgeTtsSocket(text, voiceInfo, rate, { onChunk, shouldAbort, useStandby: false })
              .then(resolve)
              .catch(reject);
          }
        })
        .catch(() => {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          openEdgeTtsSocket(text, voiceInfo, rate, { onChunk, shouldAbort, useStandby: false })
            .then(resolve)
            .catch(reject);
        });
      return;
    }

    const connId = randomHex32();
    const secMsGec = generateSecMsGecV2();
    const wsUrl = `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}&Sec-MS-GEC=${secMsGec}&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}&ConnectionId=${connId}`;

    let freshWs;
    try {
      freshWs = new WebSocket(wsUrl);
      freshWs.binaryType = 'arraybuffer';
    } catch (e) {
      clearTimeout(timeoutId);
      reject(e);
      return;
    }
    attachSynthesisHandlers(freshWs, false);
  });
}

function storeInAudioCache(cacheKey, buffer) {
  if (audioCache.size >= MAX_AUDIO_CACHE) {
    const oldestKey = audioCache.keys().next().value;
    audioCache.delete(oldestKey);
  }
  audioCache.set(cacheKey, buffer);
}

export async function streamEdgeSpeech(
  text,
  { langHint = '', enVoice = '', jaVoice = '', rate = '+0%', onChunk = null, shouldAbort = null } = {}
) {
  const clean = String(text || '').trim();
  if (!clean) throw new Error('Empty speech text');

  const voiceInfo = resolveEdgeTtsVoice(clean, langHint, { enVoice, jaVoice });
  const cacheKey = `${voiceInfo.voiceName}|${rate}|${clean}`;

  if (audioCache.has(cacheKey)) {
    const cached = audioCache.get(cacheKey);
    audioCache.delete(cacheKey);
    audioCache.set(cacheKey, cached);
    return { buffer: cached, voice: voiceInfo.voiceName, lang: voiceInfo.lang, cached: true };
  }

  if (inFlightSyntheses.has(cacheKey)) {
    const buffer = await inFlightSyntheses.get(cacheKey);
    return { buffer, voice: voiceInfo.voiceName, lang: voiceInfo.lang, cached: true };
  }

  let receivedChunk = false;
  const wrappedOnChunk = onChunk
    ? (chunk) => {
        receivedChunk = true;
        onChunk(chunk);
      }
    : null;

  const synthesisPromise = (async () => {
    let buffer;
    try {
      buffer = await openEdgeTtsSocket(clean, voiceInfo, rate, {
        onChunk: wrappedOnChunk,
        shouldAbort,
        useStandby: true
      });
    } catch (err) {
      if (shouldAbort && shouldAbort()) throw err;
      if (receivedChunk) throw err;
      // 若本地时钟偏差导致认证被拒，校准服务器时间后自动重试一次
      const synced = await syncServerClockSkew();
      if (!synced) throw err;
      buffer = await openEdgeTtsSocket(clean, voiceInfo, rate, {
        onChunk: wrappedOnChunk,
        shouldAbort,
        useStandby: false
      });
    }
    storeInAudioCache(cacheKey, buffer);
    return buffer;
  })();

  inFlightSyntheses.set(cacheKey, synthesisPromise);
  try {
    const buffer = await synthesisPromise;
    return { buffer, voice: voiceInfo.voiceName, lang: voiceInfo.lang, cached: false };
  } finally {
    inFlightSyntheses.delete(cacheKey);
  }
}

export async function prefetchEdgeSpeech(text, { langHint = '', enVoice = '', jaVoice = '', rate = '+0%' } = {}) {
  const clean = String(text || '').trim();
  if (!clean) return { cached: false };

  const voiceInfo = resolveEdgeTtsVoice(clean, langHint, { enVoice, jaVoice });
  const cacheKey = `${voiceInfo.voiceName}|${rate}|${clean}`;
  if (audioCache.has(cacheKey)) {
    return { cached: true, voice: voiceInfo.voiceName, lang: voiceInfo.lang };
  }

  try {
    const res = await streamEdgeSpeech(clean, { langHint, enVoice, jaVoice, rate });
    return { cached: true, voice: res.voice, lang: res.lang };
  } catch (e) {
    return { cached: false };
  }
}

export async function synthesizeEdgeSpeech(text, { langHint = '', enVoice = '', jaVoice = '', rate = '+0%' } = {}) {
  const res = await streamEdgeSpeech(text, { langHint, enVoice, jaVoice, rate });
  return { buffer: res.buffer, voice: res.voice, lang: res.lang };
}
