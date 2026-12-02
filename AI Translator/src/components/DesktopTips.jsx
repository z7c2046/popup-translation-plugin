import React from 'react';

export default function DesktopTips({ skin }) {
  const isAnimal = skin === 'animal-island';

  return (
    <div className="desktop-tips-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', fontWeight: 700 }}>
        <span>{isAnimal ? '🏝️ 岛民快捷指南' : '🏝️ 桌面快捷操作指南'}</span>
      </div>
      <ul style={{ paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <li>
          <strong>快捷翻译：</strong>在输入框按下 <kbd style={{ padding: '1px 5px', borderRadius: '4px', border: '1px solid currentColor', fontSize: '0.75rem' }}>Enter</kbd> 即可极速触发，<kbd style={{ padding: '1px 5px', borderRadius: '4px', border: '1px solid currentColor', fontSize: '0.75rem' }}>Ctrl</kbd> + <kbd style={{ padding: '1px 5px', borderRadius: '4px', border: '1px solid currentColor', fontSize: '0.75rem' }}>Enter</kbd> 换行。
        </li>
        <li>
          <strong>微软神经语音：</strong>将鼠标悬停在 <span style={{ color: '#0b8079', fontWeight: 600 }}>🔊</span> 喇叭图标上自动试听，再次点击重复朗读（支持英/日原声）。
        </li>
        <li>
          <strong>词典与全篇双模式：</strong>单词输入将激活深度词典，长句或段落自动触发流畅整段互译。
        </li>
        <li>
          <strong>个性皮肤：</strong>右上角随时切换【🍃 动森物语】与【✨ 现代极简】双设计体系。
        </li>
      </ul>
    </div>
  );
}
