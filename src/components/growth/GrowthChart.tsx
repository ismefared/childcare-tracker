import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n } from '@/i18n';
import { formatDisplayDate } from '@/utils/date';

export interface GrowthChartPoint {
  date: string;
  value: number;
}

export interface GrowthChartProps {
  title: string;
  description: string;
  unit: string;
  data: GrowthChartPoint[];
  color?: string;
}

export function GrowthChart({ title, description, unit, data, color }: GrowthChartProps) {
  const { t } = useI18n();
  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-border bg-surface-secondary/40 p-6 text-center text-sm text-text-secondary">
        {t('No {{name}} data yet. Add a measurement to see the chart.', { name: title.toLowerCase() })}
      </div>
    );
  }

  const summary = data
    .map((point) => `${formatDisplayDate(point.date)}: ${point.value} ${unit}`)
    .join('; ');
  const stroke = color ?? 'var(--primary-600)';

  return (
    <figure className="flex flex-col gap-3">
      <div
        role="img"
        aria-label={`${title} chart. ${description} Data points: ${summary}`}
        className="h-72 w-full rounded-xl bg-surface-secondary/30 p-2"
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(value: string) => formatDisplayDate(value)}
              tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
              tickLine={false}
              axisLine={{ stroke: 'var(--border)' }}
              minTickGap={24}
              label={{
                value: t('Date'),
                position: 'insideBottom',
                offset: -2,
                fontSize: 11,
                fill: 'var(--text-muted)',
              }}
            />
            <YAxis
              tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
              tickLine={false}
              axisLine={false}
              width={48}
              domain={['auto', 'auto']}
              tickFormatter={(value: number) => `${value}`}
              label={{
                value: unit,
                angle: -90,
                position: 'insideLeft',
                fontSize: 11,
                fill: 'var(--text-muted)',
              }}
            />
            <Tooltip
              labelFormatter={(label) => formatDisplayDate(String(label))}
              formatter={(value) => [`${String(value)} ${unit}`, title]}
              contentStyle={{
                borderRadius: 12,
                border: '1px solid var(--border)',
                background: 'var(--surface)',
                color: 'var(--text-primary)',
                fontSize: 12,
              }}
            />
            <Line
              type="monotone"
              dataKey="value"
              name={title}
              stroke={stroke}
              strokeWidth={2.5}
              dot={{ r: 3.5, strokeWidth: 2, fill: 'var(--surface)' }}
              activeDot={{ r: 5.5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="text-xs text-text-secondary">{description}</figcaption>
      <details className="rounded-xl border border-border px-3 py-2 text-sm">
        <summary className="cursor-pointer font-medium text-primary underline-offset-2 hover:underline">
          {t('View data table')}
        </summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="visually-hidden">{title} data</caption>
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wide text-text-secondary">
                <th scope="col" className="py-2 pr-4 font-semibold">
                  {t('Date')}
                </th>
                <th scope="col" className="py-2 font-semibold">
                  {t('Value')} ({unit})
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((point) => (
                <tr key={point.date} className="border-b border-border/60">
                  <td className="py-2 pr-4">{formatDisplayDate(point.date)}</td>
                  <td className="py-2">{point.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
