import React, { useState } from 'react';
import { playWordAudioWithYoudao } from '../services/youdaoAudio';

export default function ImtSpeaker({ word, activeLang = 'en', className = '' }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [lastHoverTime, setLastHoverTime] = useState(0);

  const handlePlay = (e) => {
    if (e) e.stopPropagation();
    if (!word) return;
    playWordAudioWithYoudao(word, activeLang, (playing) => {
      setIsPlaying(playing);
    });
  };

  const handleMouseEnter = () => {
    const now = Date.now();
    if (now - lastHoverTime > 350) {
      setLastHoverTime(now);
      handlePlay();
    }
  };

  return (
    <span
      className={`imt-speaker ${isPlaying ? 'playing' : ''} ${className}`}
      data-text={word}
      data-word={word}
      title="点击或悬停朗读"
      onClick={handlePlay}
      onMouseEnter={handleMouseEnter}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handlePlay();
        }
      }}
    >
      🔊
    </span>
  );
}
