import React from 'react';

export default function DesktopTips({ skin }) {
  const isAnimal = skin === 'animal-island';

  return (
    <div className="desktop-tips-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', fontWeight: 700 }}>
        <span>{isAnimal ? '🏝️ 岛民快捷指南' : '桌面快捷操作指南'}</span>
      </div>
      <ul style={{ paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <li>
          <strong>快捷翻译：</strong>在输入框按下 <kbd style={{ padding: '1px 5px', borderRadius: '4px', border: '1px solid currentColor', fontSize: '0.78rem' }}>Enter</kbd> 即可触发，<kbd style={{ padding: '1px 5px', borderRadius: '4px', border: '1px solid currentColor', fontSize: '0.78rem' }}>Ctrl</kbd> + <kbd style={{ padding: '1px 5px', borderRadius: '4px', border: '1px solid currentColor', fontSize: '0.78rem' }}>Enter</kbd> 换行。
        </li>
        <li>
          <strong>神经语音朗读：</strong>点击喇叭图标开始朗读（再次点击可停止，支持英/日原声）。
        </li>
        <li>
          <strong>词典与全篇双模式：</strong>单词输入将激活深度词典，长句或段落自动触发流畅整段互译。
        </li>
        <li>
          <strong>界面外观：</strong>点击右上角设置按钮可随时切换「现代极简」「黑白极简」与「动森经典」皮肤。
        </li>
      </ul>
    </div>
  );
}
