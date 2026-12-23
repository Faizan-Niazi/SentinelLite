'use client';

import { EChart, useChartTheme } from './base';

export function LogSourcesArea({
  hours,
  series,
}: {
  hours: string[];
  series: { name: string; data: number[] }[];
}) {
  const colors = useChartTheme();

  if (series.length === 0) {
    return (
      <div className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">
        No event volume in the last 24h.
      </div>
    );
  }

  const labels = hours.map((h) =>
    new Date(h).toLocaleTimeString([], { hour: 'numeric', hour12: true }),
  );

  const option = {
    backgroundColor: 'transparent',
    color: colors.palette,
    tooltip: {
      trigger: 'axis',
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      textStyle: { color: colors.text, fontSize: 12 },
      axisPointer: {
        lineStyle: { color: colors.border, width: 1, type: 'dashed' },
      },
    },
    legend: {
      top: 0,
      right: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: colors.ink, fontSize: 11 },
    },
    grid: { left: 36, right: 12, top: 36, bottom: 28 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: labels,
      axisLine: { lineStyle: { color: colors.grid } },
      axisLabel: { color: colors.ink, fontSize: 10, interval: 5 },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: colors.grid } },
      axisLabel: { color: colors.ink, fontSize: 10 },
    },
    series: series.map((s) => ({
      name: s.name,
      type: 'line',
      stack: 'total',
      smooth: true,
      showSymbol: false,
      lineStyle: { width: 2 },
      areaStyle: { opacity: colors.isDark ? 0.2 : 0.16 },
      emphasis: { focus: 'series' },
      data: s.data,
    })),
  };

  return <EChart option={option} style={{ height: 300 }} />;
}
