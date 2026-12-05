const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const rootDir = path.resolve(__dirname, '..');
const extDir = path.join(rootDir, 'Popup Translator Extension');

function makeEdgeBinaryFrame(mp3Bytes) {
  const header = Buffer.from('Path:audio\r\nContent-Type:audio/mpeg\r\n');
  const buf = new ArrayBuffer(2 + header.length + mp3Bytes.length);
  const view = new DataView(buf);
  view.setUint16(0, header.length, false);
  new Uint8Array(buf, 2, header.length).set(header);
  new Uint8Array(buf, 2 + header.length).set(mp3Bytes);
  return buf;
}

test('Edge TTS Client: prewarmed standby WebSocket, in-flight deduplication, streaming chunks & LRU cache', async () => {
  const originalWebSocket = globalThis.WebSocket;
  const createdSockets = [];

  class MockWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.binaryType = 'blob';
      this.sent = [];
      this.onopen = null;
      this.onmessage = null;
      this.onerror = null;
      this.onclose = null;
      createdSockets.push(this);

      setTimeout(() => {
        if (this.readyState !== 0) return;
        this.readyState = 1;
        this.onopen?.();
      }, 5);
    }

    send(data) {
      this.sent.push(String(data));
      if (String(data).includes('Path:ssml')) {
        // Simulate two streaming MP3 chunks followed by turn.end
        setTimeout(() => {
          this.onmessage?.({ data: makeEdgeBinaryFrame([1, 2, 3, 4]) });
        }, 5);
        setTimeout(() => {
          this.onmessage?.({ data: makeEdgeBinaryFrame([5, 6, 7]) });
        }, 12);
        setTimeout(() => {
          this.onmessage?.({ data: 'X-RequestId:abc\r\nPath:turn.end\r\n\r\n{}' });
        }, 20);
      }
    }

    close() {
      this.readyState = 3;
    }
  }

  globalThis.WebSocket = MockWebSocket;
  try {
    const mod = await import(pathToFileURL(path.join(extDir, 'lib', 'edge-tts-client.js')).href);

    // 1. Prewarm creates 1 standby socket ahead of time with speech.config already sent
    const warmed = await mod.prewarmEdgeSocket();
    assert.equal(warmed, true);
    assert.equal(createdSockets.length, 1);
    assert.ok(createdSockets[0].sent.some((m) => m.includes('Path:speech.config')));

    // 2. streamEdgeSpeech reuses standby socket without creating another connection for synthesis
    //    AND invokes onChunk incrementally before turn.end
    const chunksSeen = [];
    const res1 = await mod.streamEdgeSpeech('ephemeral', {
      langHint: 'en',
      onChunk: (chunk) => chunksSeen.push(Array.from(chunk))
    });
    assert.equal(res1.cached, false);
    assert.deepEqual(chunksSeen, [[1, 2, 3, 4], [5, 6, 7]]);
    assert.deepEqual(Array.from(new Uint8Array(res1.buffer)), [1, 2, 3, 4, 5, 6, 7]);
    // First socket was reused; any newly created socket is solely the background post-turn prewarm
    assert.ok(createdSockets[0].sent.some((m) => m.includes('ephemeral')));

    // Allow background prewarm to settle
    await new Promise((r) => setTimeout(r, 25));
    const countAfterWarm = createdSockets.length;

    // 3. Second call for same word hits audioCache immediately with 0 new WebSockets
    const res2 = await mod.streamEdgeSpeech('ephemeral', { langHint: 'en' });
    assert.equal(res2.cached, true);
    assert.equal(createdSockets.length, countAfterWarm);

    // 4. Concurrent prefetchEdgeSpeech + streamEdgeSpeech for a new word shares 1 synthesis (in-flight dedup)
    const beforeDedup = createdSockets.length;
    const pPrefetch = mod.prefetchEdgeSpeech('serendipity', { langHint: 'en' });
    const pPlay = mod.streamEdgeSpeech('serendipity', { langHint: 'en' });
    const [prefRes, playRes] = await Promise.all([pPrefetch, pPlay]);
    assert.equal(prefRes.cached, true);
    assert.equal(playRes.cached, true);
    assert.deepEqual(Array.from(new Uint8Array(playRes.buffer)), [1, 2, 3, 4, 5, 6, 7]);
    // Only the standby socket at index beforeDedup-1 was used for synthesis (0 extra synthesis sockets)
    const ssmlCount = createdSockets
      .slice(Math.max(0, beforeDedup - 1))
      .reduce((acc, s) => acc + s.sent.filter((m) => m.includes('serendipity')).length, 0);
    assert.equal(ssmlCount, 1, 'concurrent prefetch and play must share a single SSML synthesis');
  } finally {
    globalThis.WebSocket = originalWebSocket;
  }
});

test('Offscreen & Background: Kokoro lazy loading, 5-min Offscreen keepalive, MSE streaming & prefetch routing', () => {
  const offscreenJs = fs.readFileSync(path.join(extDir, 'offscreen.js'), 'utf8');
  const backgroundJs = fs.readFileSync(path.join(extDir, 'background.js'), 'utf8');

  // Kokoro 2MB bundle must be dynamically imported on demand, not statically at top level
  assert.doesNotMatch(offscreenJs, /^import\s+\{[^}]*KokoroTTS[^}]*\}\s+from\s+['"]\.\/lib\/kokoro\.web\.js['"]/m);
  assert.match(offscreenJs, /import\(['"]\.\/lib\/kokoro\.web\.js['"]\)/);

  // Offscreen supports MediaSource audio/mpeg streaming and prefetch/prewarm handlers
  assert.match(offscreenJs, /MediaSource\.isTypeSupported\(['"]audio\/mpeg['"]\)/);
  assert.match(offscreenJs, /EDGE_AUDIO_PREFETCH/);
  assert.match(offscreenJs, /EDGE_AUDIO_PREWARM/);

  // Background keeps Offscreen warm for >= 5 minutes (300000 ms) and proxies prefetch without stopping audio
  assert.match(backgroundJs, /300000/);
  assert.match(backgroundJs, /EDGE_TTS_PREFETCH/);
  assert.match(backgroundJs, /EDGE_AUDIO_PREFETCH/);
});

test('Content Script, Userscript & Workbench: silent prefetch wiring without hover autoplay', () => {
  const contentJs = fs.readFileSync(path.join(extDir, 'content.js'), 'utf8');
  const userscript = fs.readFileSync(path.join(rootDir, '划词翻译+生词高亮.txt'), 'utf8');
  const youdaoAudioJs = fs.readFileSync(path.join(rootDir, 'translator-workbench', 'src', 'services', 'youdaoAudio.js'), 'utf8');
  const imtSpeakerJsx = fs.readFileSync(path.join(rootDir, 'translator-workbench', 'src', 'components', 'ImtSpeaker.jsx'), 'utf8');
  const resultPanelJsx = fs.readFileSync(path.join(rootDir, 'translator-workbench', 'src', 'components', 'ResultPanel.jsx'), 'utf8');

  for (const [name, src] of [['content.js', contentJs], ['划词翻译+生词高亮.txt', userscript]]) {
    assert.match(src, /function prefetchEdgeNeuralTTS\(/, `${name} must define prefetchEdgeNeuralTTS`);
    assert.match(src, /EDGE_TTS_PREFETCH/, `${name} must dispatch EDGE_TTS_PREFETCH`);
    assert.match(src, /handleSpeakerHoverPrefetch/, `${name} must silently prefetch on speaker hover`);
  }

  assert.match(youdaoAudioJs, /export function prefetchWordAudio\(/);
  assert.match(youdaoAudioJs, /EDGE_TTS_PREFETCH/);
  assert.match(imtSpeakerJsx, /onPointerEnter=\{\(\) => prefetchWordAudio/);
  assert.doesNotMatch(imtSpeakerJsx, /onMouseEnter/, 'ImtSpeaker must never autoplay on hover');
  assert.match(resultPanelJsx, /prefetchWordAudio\(dictData\.word/);
});
