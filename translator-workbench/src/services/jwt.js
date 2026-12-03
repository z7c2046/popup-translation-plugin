export function parseJwt(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch (e) {
    return null;
  }
}

export function formatExpiryCountdown(expSec) {
  if (!expSec) return { text: '无有效期信息', isExpiring: false, isExpired: false, days: 0 };
  const nowSec = Math.floor(Date.now() / 1000);
  const diffSec = expSec - nowSec;
  const dateStr = new Date(expSec * 1000).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });

  if (diffSec <= 0) {
    return { text: `已到期 (${dateStr})`, isExpiring: true, isExpired: true, days: 0 };
  }
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  return {
    text: `剩余 ${days} 天 ${hours} 小时 (${dateStr})`,
    isExpiring: days < 7,
    isExpired: false,
    days
  };
}
