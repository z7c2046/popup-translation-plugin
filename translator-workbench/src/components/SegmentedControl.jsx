import React from 'react';

export default function SegmentedControl({
  options = [],
  value,
  onChange,
  variant = 'primary', // 'primary' | 'gold' | 'modern'
  size = 'middle', // 'middle' | 'large'
  className = '',
  ariaLabel = '选项切换'
}) {
  const selectedIndex = Math.max(0, options.findIndex((opt) => opt.value === value));
  const count = Math.max(1, options.length);

  return (
    <div
      className={`segmented-control-track ${size} variant-${variant} ${className}`}
      role="radiogroup"
      aria-label={ariaLabel}
    >
      <div className="segmented-inner-box">
        {/* The smooth sliding pill indicator */}
        <div
          className="segmented-indicator"
          aria-hidden="true"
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
              role="radio"
              aria-checked={isSelected}
              className={`segmented-tab-btn ${isSelected ? 'selected' : ''}`}
              onClick={() => onChange(opt.value)}
            >
              {opt.icon && <span className="tab-icon" aria-hidden="true">{opt.icon}</span>}
              <span className="tab-label">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
