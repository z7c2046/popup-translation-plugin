import React, { useState, useEffect } from 'react';
import {
  checkWordInNotion,
  addWordToNotion,
  removeWordFromNotion,
  getLocalFavoriteStatus
} from '../services/notion';

export default function FavoriteButton({
  word = '',
  meaning = '',
  activeLang = 'en',
  skin = 'animal-island',
  notionConfig = {},
  onToast = () => {}
}) {
  const isAnimal = skin === 'animal-island';
  const cleanWord = (word || '').trim();

  // Local state initialized quickly from local cache
  const [isFavorite, setIsFavorite] = useState(() => {
    return cleanWord ? getLocalFavoriteStatus(cleanWord, activeLang).isFav : false;
  });
  const [pageId, setPageId] = useState(() => {
    return cleanWord ? getLocalFavoriteStatus(cleanWord, activeLang).pageId : null;
  });
  const [isChecking, setIsChecking] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isPopping, setIsPopping] = useState(false);

  // Sync credentials based on current active language
  const credentials = notionConfig?.[activeLang] || {};

  // Check Notion whenever word or language changes
  useEffect(() => {
    if (!cleanWord) {
      setIsFavorite(false);
      setPageId(null);
      return;
    }

    // 1. Immediately consult cache for instantaneous rendering
    const local = getLocalFavoriteStatus(cleanWord, activeLang);
    setIsFavorite(local.isFav);
    setPageId(local.pageId);

    // 2. Perform async remote check in Notion
    let isCancelled = false;
    setIsChecking(true);

    checkWordInNotion(cleanWord, activeLang, credentials)
      .then((res) => {
        if (!isCancelled) {
          setIsFavorite(res.exists);
          setPageId(res.pageId);
        }
      })
      .catch((err) => {
        console.warn('[FavoriteButton] Check error:', err);
      })
      .finally(() => {
        if (!isCancelled) {
          setIsChecking(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [cleanWord, activeLang, credentials.token, credentials.databaseId]);

  if (!cleanWord) return null;

  const handleToggle = async (e) => {
    e.stopPropagation();
    if (isSyncing) return;

    const langName = activeLang === 'ja' ? '日语' : '英语';

    if (!isFavorite) {
      // Add to Notion
      setIsSyncing(true);
      setIsPopping(true);
      setTimeout(() => setIsPopping(false), 500);

      try {
        const res = await addWordToNotion(cleanWord, meaning, activeLang, credentials);
        setIsFavorite(true);
        setPageId(res.pageId);
        onToast(`⭐ 已将「${cleanWord}」加入${langName}生词本！`, 'success');
      } catch (err) {
        setIsFavorite(false);
        onToast(err.message || '收藏失败，请检查网络或 Notion 授权', 'error');
      } finally {
        setIsSyncing(false);
      }
    } else {
      // Remove from Notion
      setIsSyncing(true);
      try {
        await removeWordFromNotion(pageId, cleanWord, activeLang, credentials);
        setIsFavorite(false);
        setPageId(null);
        onToast(`已从${langName}生词本移除「${cleanWord}」`, 'info');
      } catch (err) {
        onToast(err.message || '取消收藏失败', 'error');
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const tooltipText = isSyncing
    ? '正在同步 Notion 生词本...'
    : isFavorite
    ? `已收藏至${activeLang === 'ja' ? '日语' : '英语'}生词本（点击取消）`
    : `点击收藏至${activeLang === 'ja' ? '日语' : '英语'}生词本`;

  return (
    <button
      type="button"
      className={`favorite-star-btn ${isFavorite ? 'favorited' : 'unfavorited'} ${isPopping ? 'popping' : ''} ${isSyncing ? 'syncing' : ''} ${isAnimal ? 'skin-animal' : 'skin-modern'}`}
      onClick={handleToggle}
      title={tooltipText}
      aria-label={tooltipText}
      disabled={isSyncing}
    >
      <svg
        viewBox="0 0 48 48"
        className="star-svg-icon"
        xmlns="http://www.w3.org/2000/svg"
      >
        {isFavorite ? (
          <>
            {/* Filled Golden Animal Crossing Star */}
            <defs>
              <linearGradient id="acStarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffe066" />
                <stop offset="60%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#d97706" />
              </linearGradient>
            </defs>
            <path
              d="M24 5 L29.5 17.5 L43 18.5 L32.5 28 L35.5 42 L24 34.5 L12.5 42 L15.5 28 L5 18.5 L18.5 17.5 Z"
              fill="url(#acStarGrad)"
              stroke="#b45309"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {/* Cute Star Eyes unified across skins */}
            <ellipse cx="20" cy="23.5" rx="1.4" ry="2.6" fill="#451a03" />
            <ellipse cx="28" cy="23.5" rx="1.4" ry="2.6" fill="#451a03" />
            <circle cx="19.5" cy="22.2" r="0.6" fill="#ffffff" />
            <circle cx="27.5" cy="22.2" r="0.6" fill="#ffffff" />
          </>
        ) : (
          /* Blank / Outline Five-Pointed Star */
          <path
            d="M24 5 L29.5 17.5 L43 18.5 L32.5 28 L35.5 42 L24 34.5 L12.5 42 L15.5 28 L5 18.5 L18.5 17.5 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}
      </svg>
    </button>
  );
}
