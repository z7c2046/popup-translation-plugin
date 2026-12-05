import React, { useState } from 'react';
import { playWordAudioWithYoudao, stopWordAudio, prefetchWordAudio } from '../services/youdaoAudio';

export default function ImtSpeaker({ word, activeLang = 'en', className = '' }) {
  const [isPlaying, setIsPlaying] = useState(false);

  const handleTogglePlay = (e) => {
    if (e) e.stopPropagation();
    if (!word) return;

    if (isPlaying) {
      stopWordAudio();
      setIsPlaying(false);
      return;
    }

    playWordAudioWithYoudao(word, activeLang, (playing) => {
      setIsPlaying(playing);
    });
  };

  const label = isPlaying ? `停止朗读 ${word}` : `朗读 ${word}`;

  return (
    <button
      type="button"
      className={`imt-speaker ${isPlaying ? 'playing' : ''} ${className}`}
      data-text={word}
      data-word={word}
      title={isPlaying ? '点击停止朗读' : '点击朗读发音'}
      aria-label={label}
      aria-pressed={isPlaying}
      onClick={handleTogglePlay}
      onPointerEnter={() => prefetchWordAudio(word, activeLang)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
        {isPlaying && (
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        )}
      </svg>
    </button>
  );
}
