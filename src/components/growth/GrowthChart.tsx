import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
  color: string;
}

export function GrowthChart({ title, description, unit, data, color }: GrowthChartProps) {
  if (data.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-text-secondary">
        No {title.toLowerCase()} data yet. Add a measurement to see the chart.
      </div>
    );
  }

  const summary = data
    .map((point) => `${formatDisplayDate(point.date)}: ${point.value} ${unit}`)
    .join('; ');

  return (
    <figure className="flex flex-col gap-2">
      <div
        role="img"
        aria-label={`${title} chart. ${description} Data points: ${summary}`}
        className="h-64 w-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis
              dataKey="date"
              tickFormatter={(value: string) => formatDisplayDate(value)}
              tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
              minTickGap={24}
            />
            <YAxis
              tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
              width={44}
              domain={['auto', 'auto']}
              tickFormatter={(value: number) => `${value}`}
            />
            <Tooltip
              labelFormatter={(label) => formatDisplayDate(String(label))}
              formatter={(value) => [`${String(value)} ${unit}`, title]}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke={color}
              strokeWidth={2.5}
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="text-xs text-text-secondary">{description}</figcaption>
      <details className="text-sm">
        <summary className="cursor-pointer text-primary underline-offset-2 hover:underline">
          View data table
        </summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="visually-hidden">{title} data</caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="py-1.5 pr-4 font-semibold">
                  Date
                </th>
                <th scope="col" className="py-1.5 font-semibold">
                  Value ({unit})
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((point) => (
                <tr key={point.date} className="border-b border-border/60">
                  <td className="py-1.5 pr-4">{formatDisplayDate(point.date)}</td>
                  <td className="py-1.5">{point.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
