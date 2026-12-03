import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary caught error]', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          padding: '24px',
          margin: '20px auto',
          maxWidth: '600px',
          background: 'var(--card-bg, #fff)',
          borderRadius: '16px',
          border: '2px solid var(--border-color, #e5e7eb)',
          boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
          textAlign: 'center'
        }}>
          <div style={{ fontSize: '32px', marginBottom: '8px' }}>🍃</div>
          <h3 style={{ margin: '0 0 8px 0', color: 'var(--text-primary, #333)' }}>
            页面组件解析遇到小插曲
          </h3>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted, #666)', margin: '0 0 16px 0' }}>
            {this.state.error?.message || '未知渲染异常'}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, error: null })}
            style={{
              padding: '8px 20px',
              borderRadius: '20px',
              border: 'none',
              background: 'var(--accent-primary, #ffcc00)',
              color: '#333',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            重试恢复
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
