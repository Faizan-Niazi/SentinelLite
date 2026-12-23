'use client';

import { useMemo } from 'react';
import ReactEChartsCore from 'echarts-for-react/lib/core';
import * as echarts from 'echarts';
import { useTheme } from '@/lib/theme';

// Tactical Cyan / Teal / Amber / Emerald / Coral categorical palette.
export const CHART_PALETTE = [
  '#0891b2',
  '#0d9488',
  '#d97706',
  '#059669',
  '#e11d48',
  '#2563eb',
  '#64748b',
];

const DARK_CHART_PALETTE = [
  '#22d3ee',
  '#2dd4bf',
  '#fbbf24',
  '#34d399',
  '#fb7185',
  '#38bdf8',
  '#94a3b8',
];

// Default light constants kept for backwards compatibility with any direct imports.
export const CHART_TEXT = '#0f172a';
export const CHART_INK = '#5a687c';
export const CHART_SURFACE = '#ffffff';
export const CHART_GRID = 'rgba(15,23,42,0.08)';

export interface ChartThemeColors {
  isDark: boolean;
  palette: string[];
  text: string;
  ink: string;
  surface: string;
  border: string;
  grid: string;
}

export function useChartTheme(): ChartThemeColors {
  const { theme } = useTheme();
  return useMemo(() => {
    const isDark = theme === 'dark';
    return {
      isDark,
      palette: isDark ? DARK_CHART_PALETTE : CHART_PALETTE,
      text: isDark ? '#f1f5f9' : '#0f172a',
      ink: isDark ? '#8a99ad' : '#5a687c',
      surface: isDark ? '#0d131f' : '#ffffff',
      border: isDark ? '#1f293b' : '#cbd5e1',
      grid: isDark ? 'rgba(148,163,184,0.10)' : 'rgba(15,23,42,0.08)',
    };
  }, [theme]);
}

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
