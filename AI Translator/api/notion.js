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

    // Credentials must come from request body or server environment variables
    const DEFAULTS = {
        ja: {
            token: '',
            databaseId: '',
            titleProp: '名称'
        },
        en: {
            token: '',
            databaseId: '',
            titleProp: 'Words'
        }
    };

    try {
        const { action, lang = 'en', word, meaning, pageId, token: clientToken, databaseId: clientDbId } = req.body;
        const config = DEFAULTS[lang] || DEFAULTS.en;
        const token = clientToken || process.env[`NOTION_TOKEN_${lang.toUpperCase()}`] || config.token;
        const databaseId = clientDbId || process.env[`NOTION_DB_${lang.toUpperCase()}`] || config.databaseId;
        const titleProp = config.titleProp || (lang === 'ja' ? '名称' : 'Words');

        if (!token || !databaseId) {
            return res.status(400).json({ error: { message: `未配置 Notion ${lang === 'ja' ? '日语' : '英语'}生词本的 Token 或 Database ID` } });
        }

        const notionHeaders = {
            'Authorization': `Bearer ${token}`,
            'Notion-Version': '2022-06-28',
            'Content-Type': 'application/json'
        };

        // 1. Check if word exists
        if (action === 'check') {
            if (!word || !word.trim()) {
                return res.status(400).json({ error: { message: 'Word is required for check' } });
            }
            const cleanWord = word.trim();
            const queryRes = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
                method: 'POST',
                headers: notionHeaders,
                body: JSON.stringify({
                    filter: {
                        property: titleProp,
                        title: { equals: cleanWord }
                    },
                    page_size: 1
                })
            });

            if (!queryRes.ok) {
                const errData = await queryRes.json().catch(() => ({}));
                return res.status(queryRes.status).json({ error: { message: errData.message || 'Notion API check failed' } });
            }

            const queryData = await queryRes.json();
            const exists = queryData.results?.length > 0;
            const foundPageId = exists ? queryData.results[0].id : null;
            return res.status(200).json({ exists, pageId: foundPageId, word: cleanWord });
        }

        // 2. Add word to Notion database
        if (action === 'add') {
            if (!word || !word.trim()) {
                return res.status(400).json({ error: { message: 'Word is required for add' } });
            }
            const cleanWord = word.trim();

            // Check if already present to prevent duplicate records
            const checkRes = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
                method: 'POST',
                headers: notionHeaders,
                body: JSON.stringify({
                    filter: {
                        property: titleProp,
                        title: { equals: cleanWord }
                    },
                    page_size: 1
                })
            });

            if (checkRes.ok) {
                const checkData = await checkRes.json();
                if (checkData.results?.length > 0) {
                    return res.status(200).json({
                        success: true,
                        alreadyExisted: true,
                        pageId: checkData.results[0].id,
                        word: cleanWord
                    });
                }
            }

            // Build page properties
            const properties = {
                [titleProp]: {
                    title: [{ text: { content: cleanWord } }]
                }
            };

            // English database specific: ID and Meaning properties
            if (lang === 'en') {
                if (meaning) {
                    properties['Meaning'] = {
                        rich_text: [{ text: { content: meaning.slice(0, 2000) } }]
                    };
                }

                // Query max ID for auto-increment
                try {
                    const sortRes = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
                        method: 'POST',
                        headers: notionHeaders,
                        body: JSON.stringify({
                            sorts: [{ property: 'ID', direction: 'descending' }],
                            page_size: 1
                        })
                    });
                    if (sortRes.ok) {
                        const sortData = await sortRes.json();
                        const maxId = sortData.results?.[0]?.properties?.ID?.number;
                        if (typeof maxId === 'number') {
                            properties['ID'] = { number: maxId + 1 };
                        }
                    }
                } catch (e) {
                    console.warn('[Notion] Failed to calculate next ID:', e.message);
                }
            }

            const createRes = await fetch('https://api.notion.com/v1/pages', {
                method: 'POST',
                headers: notionHeaders,
                body: JSON.stringify({
                    parent: { database_id: databaseId },
                    properties
                })
            });

            if (!createRes.ok) {
                const errData = await createRes.json().catch(() => ({}));
                return res.status(createRes.status).json({ error: { message: errData.message || 'Failed to create Notion page' } });
            }

            const createData = await createRes.json();
            return res.status(200).json({
                success: true,
                pageId: createData.id,
                word: cleanWord
            });
        }

        // 3. Remove (archive) word from Notion database
        if (action === 'remove') {
            let targetPageId = pageId;

            // If pageId not provided, search by word
            if (!targetPageId && word) {
                const searchRes = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
                    method: 'POST',
                    headers: notionHeaders,
                    body: JSON.stringify({
                        filter: {
                            property: titleProp,
                            title: { equals: word.trim() }
                        },
                        page_size: 1
                    })
                });
                if (searchRes.ok) {
                    const searchData = await searchRes.json();
                    if (searchData.results?.length > 0) {
                        targetPageId = searchData.results[0].id;
                    }
                }
            }

            if (!targetPageId) {
                return res.status(404).json({ error: { message: 'Page not found in Notion database' } });
            }

            const archiveRes = await fetch(`https://api.notion.com/v1/pages/${targetPageId}`, {
                method: 'PATCH',
                headers: notionHeaders,
                body: JSON.stringify({ archived: true })
            });

            if (!archiveRes.ok) {
                const errData = await archiveRes.json().catch(() => ({}));
                return res.status(archiveRes.status).json({ error: { message: errData.message || 'Failed to remove from Notion' } });
            }

            return res.status(200).json({ success: true, pageId: targetPageId });
        }

        // 4. List words (for caching/syncing)
        if (action === 'list') {
            const listRes = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
                method: 'POST',
                headers: notionHeaders,
                body: JSON.stringify({ page_size: 100 })
            });

            if (!listRes.ok) {
                const errData = await listRes.json().catch(() => ({}));
                return res.status(listRes.status).json({ error: { message: errData.message || 'Failed to list words' } });
            }

            const listData = await listRes.json();
            const words = (listData.results || []).map(r => {
                const titleArr = r.properties?.[titleProp]?.title || [];
                const wordText = titleArr.map(t => t.plain_text).join('').trim();
                return {
                    id: r.id,
                    word: wordText
                };
            }).filter(item => Boolean(item.word));

            return res.status(200).json({ success: true, words });
        }

        return res.status(400).json({ error: { message: `Unknown action: ${action}` } });
    } catch (e) {
        console.error('[Notion API] Error:', e);
        return res.status(500).json({ error: { message: e.message } });
    }
}
