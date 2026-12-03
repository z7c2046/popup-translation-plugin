import React from 'react';

export default function SegmentedControl({
  options = [],
  value,
  onChange,
  variant = 'primary', // 'primary' | 'gold' | 'modern'
  size = 'middle', // 'middle' | 'large'
  className = ''
}) {
  const selectedIndex = Math.max(0, options.findIndex((opt) => opt.value === value));
  const count = options.length;

  return (
    <div className={`segmented-control-track ${size} variant-${variant} ${className}`}>
      <div className="segmented-inner-box">
        {/* The smooth sliding pill indicator */}
        <div
          className="segmented-indicator"
          style={{
            width: `${100 / count}%`,
            transform: `translateX(${selectedIndex * 100}%)`
          }}
        />

        {/* The clickable tabs */}
        {options.map((opt) => {
          const isSelected = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              className={`segmented-tab-btn ${isSelected ? 'selected' : ''}`}
              onClick={() => onChange(opt.value)}
            >
              {opt.icon && <span className="tab-icon">{opt.icon}</span>}
              <span className="tab-label">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
