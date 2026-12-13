'use client';

import ReactEChartsCore from 'echarts-for-react/lib/core';
import * as echarts from 'echarts';

// Shared categorical palette (fixed order — never cycled). Distinct on the
// dark chart surface.
export const CHART_PALETTE = [
  '#60a5fa',
  '#f59e0b',
  '#2dd4bf',
  '#a3e635',
  '#c084fc',
  '#f87171',
  '#94a3b8',
];

// Token-ish colors read off the clean light theme so charts match the console.
export const CHART_TEXT = '#09090b';
export const CHART_INK = '#71717a';
export const CHART_SURFACE = '#ffffff';
export const CHART_GRID = 'rgba(9,9,11,0.06)';

export function EChart({
  option,
  style,
}: {
  option: Record<string, unknown>;
  style?: React.CSSProperties;
}) {
  return (
    <ReactEChartsCore
      echarts={echarts}
      option={option}
      notMerge
      lazyUpdate
      style={{ height: 260, width: '100%', ...style }}
    />
  );
}

export { echarts };
