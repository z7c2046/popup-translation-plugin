export default async function handler(req, res) {
    // Enable CORS
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
    res.setHeader(
        'Access-Control-Allow-Headers',
        'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
    );

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: { message: 'Method Not Allowed' } });
    }

    try {
        const { provider, model, messages, temperature, max_tokens, key: clientKey, refreshToken: clientRefreshToken, accessToken: clientAccessToken, action } = req.body;

        // Credentials must be supplied by client or server environment variables
        const DEFAULT_SF_KEY = '';
        const DEFAULT_KIMI_REFRESH_TOKEN = '';
        const DEFAULT_KIMI_ACCESS_TOKEN = '';

        // 1. Dedicated Kimi Token Rotation Refresh Action
        if (provider === 'kimi_refresh' || action === 'refresh_kimi') {
            const rToken = clientRefreshToken || process.env.KIMI_REFRESH_TOKEN || DEFAULT_KIMI_REFRESH_TOKEN;
            const renewed = await refreshKimiTokens(rToken);
            return res.status(200).json({
                success: true,
                accessToken: renewed.accessToken,
                refreshToken: renewed.refreshToken
            });
        }

        // 2. SiliconFlow Translation
        if (provider === 'siliconflow') {
            const url = 'https://api.siliconflow.cn/v1/chat/completions';
            const rawKey = clientKey || null;
            let apiKey = process.env.SILICONFLOW_API_KEY || rawKey || DEFAULT_SF_KEY;

            if (!apiKey) {
                return res.status(500).json({
                    error: {
                        message: '未配置 SiliconFlow 的 API 密钥。'
                    }
                });
            }

            const targetModel = model || 'Qwen/Qwen3-8B';

            let apiResponse = await fetch(url, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    model: targetModel,
                    messages: messages,
                    temperature: temperature ?? 0.1,
                    max_tokens: max_tokens || 1500,
                    enable_thinking: false
                })
            });

            // If client key failed with 401 and was different from DEFAULT_SF_KEY, fallback and retry with DEFAULT_SF_KEY
            if (apiResponse.status === 401 && apiKey !== DEFAULT_SF_KEY) {
                console.log('[SiliconFlow] Client key returned 401, falling back to DEFAULT_SF_KEY...');
                apiKey = DEFAULT_SF_KEY;
                apiResponse = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${apiKey}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        model: targetModel,
                        messages: messages,
                        temperature: temperature ?? 0.1,
                        max_tokens: max_tokens || 1500,
                        enable_thinking: false
                    })
                });
            }

            if (!apiResponse.ok) {
                const errData = await apiResponse.json().catch(() => ({}));
                const errMsg = errData.error?.message || `HTTP ${apiResponse.status}`;
                return res.status(apiResponse.status).json({ error: { message: errMsg } });
            }

            const data = await apiResponse.json();
            return res.status(200).json(data);

        // 3. Kimi Free Translation with Rolling Token Rotation
        } else if (provider === 'kimi_free') {
            const rToken = clientRefreshToken || process.env.KIMI_REFRESH_TOKEN || DEFAULT_KIMI_REFRESH_TOKEN;
            let aToken = clientAccessToken || process.env.KIMI_ACCESS_TOKEN || DEFAULT_KIMI_ACCESS_TOKEN;

            if (!rToken && !aToken) {
                return res.status(400).json({
                    error: { message: '未配置 Kimi Refresh Token 或 Access Token' }
                });
            }

            const kimiResult = await executeKimiTranslation(messages, rToken, aToken);
            return res.status(200).json({
                choices: [
                    {
                        message: {
                            role: 'assistant',
                            content: kimiResult.content
                        }
                    }
                ],
                updatedAccessToken: kimiResult.newAccessToken,
                updatedRefreshToken: kimiResult.newRefreshToken
            });

        } else {
            return res.status(400).json({ error: { message: `不支持的服务商: ${provider}` } });
        }

    } catch (error) {
        console.error('Vercel serverless function error:', error);
        return res.status(500).json({ error: { message: error.message || '服务器内部错误' } });
    }
}

// Refresh Kimi Access Token & Rolling Refresh Token via GET endpoint
async function refreshKimiTokens(refreshToken) {
    const res = await fetch('https://kimi.moonshot.cn/api/auth/token/refresh', {
        method: 'GET',
        headers: {
            'Authorization': `Bearer ${refreshToken}`
        }
    });

    if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Kimi 令牌刷新失败 (HTTP ${res.status}): ${text}`);
    }

    const data = await res.json();
    return {
        accessToken: data.access_token || refreshToken,
        refreshToken: data.refresh_token || refreshToken
    };
}

// Check if a JWT is expired or within threshold (in seconds)
function isJwtExpiring(token, thresholdSeconds = 86400 * 3) {
    try {
        const payloadStr = Buffer.from(token.split('.')[1], 'base64').toString('utf8');
        const payload = JSON.parse(payloadStr);
        if (!payload.exp) return false;
        const nowSec = Math.floor(Date.now() / 1000);
        return (payload.exp - nowSec) < thresholdSeconds;
    } catch (e) {
        return false;
    }
}

// Execute Kimi conversation flow
async function executeKimiTranslation(messages, refreshToken, accessToken) {
    let currentAccessToken = accessToken;
    let currentRefreshToken = refreshToken;

    // Proactively refresh tokens if access token is already expired or within 3 days of expiring
    if (isJwtExpiring(currentAccessToken, 86400 * 3)) {
        try {
            const fresh = await refreshKimiTokens(currentRefreshToken);
            currentAccessToken = fresh.accessToken;
            currentRefreshToken = fresh.refreshToken;
        } catch (e) {
            console.warn('Proactive refresh attempt warning:', e.message);
        }
    }

    // Combine system prompt and user prompt
    let promptContent = '';
    for (const msg of messages) {
        if (msg.role === 'system') {
            promptContent += `[系统要求]:\n${msg.content}\n\n`;
        } else if (msg.role === 'user') {
            promptContent += `[待翻译内容]:\n${msg.content}`;
        }
    }
    if (!promptContent) {
        promptContent = messages.map(m => m.content).join('\n\n');
    }

    async function attemptChat(token, isRetry = false) {
        // Step 1: Create conversation
        const chatRes = await fetch('https://kimi.moonshot.cn/api/chat', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ name: '翻译会话', is_example: false })
        });

        if (chatRes.status === 401 && !isRetry && currentRefreshToken) {
            // Access token expired, rotate both tokens and retry once
            const fresh = await refreshKimiTokens(currentRefreshToken);
            currentAccessToken = fresh.accessToken;
            currentRefreshToken = fresh.refreshToken;
            return attemptChat(currentAccessToken, true);
        }

        if (!chatRes.ok) {
            const errBody = await chatRes.text().catch(() => '');
            throw new Error(`Kimi 创建会话失败 (${chatRes.status}): ${errBody}`);
        }

        const chatData = await chatRes.json();
        const chatId = chatData.id;

        try {
            // Step 2: Request completion stream
            const streamRes = await fetch(`https://kimi.moonshot.cn/api/chat/${chatId}/completion/stream`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    messages: [{ role: 'user', content: promptContent }],
                    refs: [],
                    use_search: false
                })
            });

            if (!streamRes.ok) {
                const errText = await streamRes.text().catch(() => '');
                throw new Error(`Kimi 流式生成失败 (${streamRes.status}): ${errText}`);
            }

            const reader = streamRes.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let fullText = '';
            let latestAllText = '';

            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split('\n');
                    buffer = lines.pop(); // keep remainder
                    
                    let finished = false;
                    for (const line of lines) {
                        const trimmed = line.trim();
                        if (trimmed.startsWith('data:')) {
                            const jsonStr = trimmed.slice(5).trim();
                            if (!jsonStr || jsonStr === '[DONE]') continue;
                            try {
                                const parsed = JSON.parse(jsonStr);
                                if (parsed.event === 'all' && parsed.text) {
                                    latestAllText = parsed.text;
                                } else if (parsed.event === 'cmpl' && parsed.text) {
                                    fullText += parsed.text;
                                } else if (parsed.event === 'all_done') {
                                    finished = true;
                                    break;
                                }
                            } catch (e) {}
                        }
                    }
                    if (finished) {
                        reader.cancel().catch(() => {});
                        break;
                    }
                }
            } catch (streamErr) {
                console.warn('Kimi stream ended with catch:', streamErr.message);
            }

            let result = latestAllText || fullText;
            // Clean up any potential <think> tags
            result = result.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

            if (!result) {
                throw new Error("Kimi 返回了空的数据内容，请重试。");
            }

            return {
                content: result,
                newAccessToken: currentAccessToken,
                newRefreshToken: currentRefreshToken
            };
        } finally {
            // Step 3: Cleanup conversation asynchronously
            fetch(`https://kimi.moonshot.cn/api/chat/${chatId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            }).catch(() => {});
        }
    }

    return await attemptChat(currentAccessToken);
}
