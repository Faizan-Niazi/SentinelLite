'use client';

import { EChart, useChartTheme } from './base';

export function AlertTypesDonut({
  data,
}: {
  data: { type: string; count: number }[];
}) {
  const colors = useChartTheme();
  const total = data.reduce((s, d) => s + d.count, 0);

  if (total === 0) {
    return (
      <div className="flex h-[260px] items-center justify-center text-sm text-muted-foreground">
        No events yet.
      </div>
    );
  }

  const option = {
    backgroundColor: 'transparent',
    color: colors.palette,
    tooltip: {
      trigger: 'item',
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      textStyle: { color: colors.text, fontSize: 12 },
      formatter: '{b}: {c} ({d}%)',
    },
    legend: {
      bottom: 0,
      left: 'center',
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: colors.ink, fontSize: 11 },
    },
    title: {
      text: total.toLocaleString(),
      subtext: 'Total events',
      left: 'center',
      top: '31%',
      textStyle: { color: colors.text, fontSize: 24, fontWeight: 700 },
      subtextStyle: { color: colors.ink, fontSize: 11 },
    },
    series: [
      {
        type: 'pie',
        radius: ['54%', '74%'],
        center: ['50%', '40%'],
        avoidLabelOverlap: true,
        label: { show: false },
        labelLine: { show: false },
        itemStyle: {
          borderColor: colors.surface,
          borderWidth: 2,
          borderRadius: 3,
        },
        data: data.map((d) => ({ name: d.type, value: d.count })),
      },
    ],
  };

  return <EChart option={option} style={{ height: 300 }} />;
}
