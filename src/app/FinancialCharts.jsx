import React from 'react';
import {
  ComposedChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ReferenceLine,
} from "recharts";
const { useLocale } = require('../i18n/LocaleContext.js');

function CashFlowTooltip({ active, payload, label, COLORS, isFiniteNumber }) {
  const { t } = useLocale();
  if (!active || !payload || !payload.length) return null;
  const v = payload[0].value;
  const formatSigned = (n) => {
    if (!isFiniteNumber(n)) return "—";
    const sign = n < 0 ? "-" : "";
    return `${sign}${Math.round(Math.abs(n)).toLocaleString("en-US")} ${t("units.sar")}`;
  };
  return (
    <div className="rounded-lg px-3 py-2 text-xs" style={{ background: COLORS.panelRaised, border: `1px solid ${COLORS.hairline}`, color: COLORS.parchment }}>
      <div style={{ color: COLORS.slate }}>{t("cashFlow.tooltipYear", { value: label })}</div>
      <div className="rf-num font-bold" style={{ color: v < 0 ? COLORS.negative : COLORS.brass }}>{formatSigned(v)}</div>
    </div>
  );
}

export function CashFlowChart({ cashflows, COLORS, isFiniteNumber }) {
  const { t } = useLocale();
  const data = cashflows.map((v, i) => ({ year: i, value: v }));
  return (
    <div style={{ width: "100%", height: 260 }}>
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={COLORS.hairlineSoft} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="year"
            tick={{ fill: COLORS.slate, fontSize: 11 }}
            tickFormatter={(y) => t("cashFlow.chartYearTick", { value: y })}
            axisLine={{ stroke: COLORS.hairline }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: COLORS.slate, fontSize: 10 }}
            tickFormatter={(v) => t("cashFlow.chartMillionTick", { value: (v / 1e6).toFixed(0) })}
            axisLine={false}
            tickLine={false}
            width={38}
          />
          <ReferenceLine y={0} stroke={COLORS.hairline} />
          <Tooltip content={<CashFlowTooltip COLORS={COLORS} isFiniteNumber={isFiniteNumber} />} cursor={{ fill: COLORS.hairlineSoft, opacity: 0.3 }} />
          <Bar dataKey="value" radius={[3, 3, 3, 3]}>
            {data.map((d, i) => (
              <Cell key={i} fill={d.value < 0 ? COLORS.negative : COLORS.brass} />
            ))}
          </Bar>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function SensitivityTooltip({ active, payload, COLORS, fmtPct }) {
  const { t } = useLocale();
  if (!active || !payload || !payload.length) return null;
  const d = payload[0] && payload[0].payload;
  if (!d) return null;
  return (
    <div className="rounded-lg px-3 py-2 text-xs" style={{ background: COLORS.panelRaised, border: `1px solid ${COLORS.hairline}`, color: COLORS.parchment }}>
      <div style={{ color: COLORS.slate }}>{d.label}</div>
      <div className="rf-num">{t("sensitivity.tooltipRange", { lo: fmtPct(d.lo), hi: fmtPct(d.hi) })}</div>
    </div>
  );
}

export function SensitivityChart({ data, COLORS, fmtPct }) {
  return (
    <div style={{ width: "100%", height: 220 }}>
      <ResponsiveContainer>
        <ComposedChart data={data} layout="vertical" margin={{ top: 5, right: 24, left: 0, bottom: 5 }}>
          <CartesianGrid stroke={COLORS.hairlineSoft} strokeDasharray="3 3" horizontal={false} />
          <XAxis
            type="number"
            tickFormatter={(v) => `${(v * 100).toFixed(0)}%`}
            tick={{ fill: COLORS.slate, fontSize: 10 }}
            axisLine={{ stroke: COLORS.hairline }}
            tickLine={false}
          />
          <YAxis type="category" dataKey="label" width={112} tick={{ fill: COLORS.parchment, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<SensitivityTooltip COLORS={COLORS} fmtPct={fmtPct} />} cursor={{ fill: COLORS.hairlineSoft, opacity: 0.3 }} />
          <Bar dataKey="base" stackId="s" fill="transparent" />
          <Bar dataKey="range" stackId="s" radius={[3, 3, 3, 3]} fill={COLORS.brass} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

