import { useState, useMemo, useCallback } from "react";

// ═══════════════════════════════════════════════════════
// FINANCIAL ENGINE
// ═══════════════════════════════════════════════════════
function annuity(principal, rate, years) {
  if (rate === 0) return principal / years;
  return (
    (principal * (rate * Math.pow(1 + rate, years))) /
    (Math.pow(1 + rate, years) - 1)
  );
}

function calcIRR(equity, annualCF, projectLife, salvagePct) {
  if (annualCF <= 0) return null;
  const salvage = (equity / (1 - 0)) * salvagePct; // rough
  let rate = 0.05;
  for (let i = 0; i < 200; i++) {
    let npv = -equity;
    for (let y = 1; y <= projectLife; y++)
      npv += annualCF / Math.pow(1 + rate, y);
    npv += salvage / Math.pow(1 + rate, projectLife);
    let dnpv = 0;
    for (let y = 1; y <= projectLife; y++)
      dnpv -= (y * annualCF) / Math.pow(1 + rate, y + 1);
    dnpv -= (projectLife * salvage) / Math.pow(1 + rate, projectLife + 1);
    if (Math.abs(dnpv) < 1e-12) break;
    const next = rate - npv / dnpv;
    if (Math.abs(next - rate) < 1e-8) {
      rate = next;
      break;
    }
    rate = Math.max(-0.99, Math.min(5, next));
  }
  return rate;
}

function calcNPV(equity, annualCF, projectLife, wacc, salvagePct, capex) {
  const salvage = capex * salvagePct;
  let npv = -equity;
  for (let y = 1; y <= projectLife; y++)
    npv += annualCF / Math.pow(1 + wacc, y);
  npv += salvage / Math.pow(1 + wacc, projectLife);
  return npv;
}

function calcTEA(inputs, tariff) {
  const {
    capexTotal,
    opexBreakdown,
    annualProduction,
    debtFraction,
    interestRate,
    loanTermYrs,
    projectLifeYrs,
    wacc,
    taxRate,
    depreciationYrs,
    salvagePct,
  } = inputs;

  const totalOpex = Object.values(opexBreakdown).reduce(
    (a, b) => a + Number(b),
    0
  );
  const debt = capexTotal * debtFraction;
  const equity = capexTotal * (1 - debtFraction);
  const debtService = annuity(debt, interestRate, loanTermYrs);
  const depreciation = capexTotal / depreciationYrs;
  const revenue = tariff * annualProduction;
  const ebitda = revenue - totalOpex;
  const ebit = ebitda - depreciation;
  const interestExp = debt * interestRate;
  const ebt = ebit - interestExp;
  const tax = Math.max(0, ebt * taxRate);
  const netIncome = ebt - tax;
  const annualCF = netIncome + depreciation - debtService + interestExp;
  const dscr = debtService > 0 ? ebitda / debtService : 999;
  const roe = equity > 0 ? netIncome / equity : 0;
  const roa = capexTotal > 0 ? netIncome / capexTotal : 0;
  const ebitdaMargin = revenue > 0 ? ebitda / revenue : 0;
  const opexRatio = revenue > 0 ? totalOpex / revenue : 0;
  const npv = calcNPV(
    equity,
    annualCF,
    projectLifeYrs,
    wacc,
    salvagePct,
    capexTotal
  );
  const irr = calcIRR(equity, annualCF, projectLifeYrs, salvagePct);
  const payback = annualCF > 0 ? equity / annualCF : Infinity;
  const lcow =
    annualProduction > 0
      ? (totalOpex + debtService + depreciation) / annualProduction
      : 0;

  // Cumulative CF for chart
  const cumCF = [];
  let running = -equity;
  for (let y = 1; y <= Math.min(projectLifeYrs, 25); y++) {
    running += annualCF;
    cumCF.push({ year: y, cf: running });
  }

  return {
    tariff,
    revenue,
    ebitda,
    ebit,
    ebt,
    tax,
    netIncome,
    annualCF,
    dscr,
    roe,
    roa,
    ebitdaMargin,
    opexRatio,
    npv,
    irr,
    payback,
    lcow,
    cumCF,
    debt,
    equity,
    debtService,
    depreciation,
    interestExp,
    totalOpex,
  };
}

// Generate 5 evenly spaced tariffs from breakeven to maxTariff
function getBreakeven(inputs) {
  const totalOpex = Object.values(inputs.opexBreakdown).reduce(
    (a, b) => a + Number(b),
    0
  );
  const debt = inputs.capexTotal * inputs.debtFraction;
  const ds = annuity(debt, inputs.interestRate, inputs.loanTermYrs);
  return inputs.annualProduction > 0
    ? (totalOpex + ds) / inputs.annualProduction
    : 0;
}

// ═══════════════════════════════════════════════════════
// DEFAULTS
// ═══════════════════════════════════════════════════════
const DEFAULT_INPUTS = {
  systemType: "BWRO",
  dailyProduction: 5000,
  operatingDays: 330,
  // CAPEX line items (USD)
  capexItems: {
    membranes: 7200000,
    pretreatment: 2700000,
    civil: 1500000,
    electrical: 800000,
    contingency: 1464000,
  },
  // OPEX line items (USD/yr)
  opexBreakdown: {
    energy: 133000,
    chemicals: 108000,
    membranes: 71000,
    labour: 281000,
    maintenance: 313000,
    insurance: 62500,
    overhead: 83000,
  },
  // Finance
  debtFraction: 0.7,
  interestRate: 0.055,
  loanTermYrs: 15,
  projectLifeYrs: 20,
  wacc: 0.08,
  taxRate: 0.2,
  depreciationYrs: 20,
  salvagePct: 0.1,
  maxTariff: 2.5,
};

// ═══════════════════════════════════════════════════════
// DESIGN — light/clean industrial blueprint aesthetic
// ═══════════════════════════════════════════════════════
const C = {
  bg: "#f0f2f7",
  surface: "#ffffff",
  panel: "#f7f8fc",
  border: "#dde2ee",
  text: "#1a1f35",
  muted: "#6b7494",
  blue: "#1d4ed8",
  teal: "#0f766e",
  green: "#15803d",
  red: "#b91c1c",
  amber: "#b45309",
  violet: "#6d28d9",
  slate: "#475569",
  gold: "#92400e",
  lblue: "#dbeafe",
  lteal: "#ccfbf1",
  lgreen: "#dcfce7",
  lred: "#fee2e2",
  lamber: "#fef3c7",
};

const SCENARIO_COLORS = [C.red, C.amber, C.blue, C.teal, C.green];
const SCENARIO_LABELS = [
  "Breakeven",
  "Conservative",
  "Base Case",
  "Optimistic",
  "Premium",
];

const mono = "'JetBrains Mono', 'Courier New', monospace";
const disp = "'DM Sans', sans-serif";

// ═══════════════════════════════════════════════════════
// FORMATTERS
// ═══════════════════════════════════════════════════════
const fmtM = (v) => (isFinite(v) ? `$${(v / 1e6).toFixed(3)}M` : "—");
const fmtK = (v) => (isFinite(v) ? `$${(v / 1e3).toFixed(1)}k` : "—");
const fmtD = (v, d = 2) => (isFinite(v) ? `$${v.toFixed(d)}` : "—");
const fmtP = (v) => (isFinite(v) ? `${(v * 100).toFixed(1)}%` : "—");
const fmtX = (v) => (isFinite(v) ? `${v.toFixed(2)}×` : "—");
const fmtYr = (v) =>
  isFinite(v) && v < 50 ? `${v.toFixed(1)} yrs` : ">25 yrs";
const fmtAuto = (v) => {
  if (!isFinite(v)) return "—";
  if (Math.abs(v) >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (Math.abs(v) >= 1e3) return `$${(v / 1e3).toFixed(1)}k`;
  return `$${v.toFixed(0)}`;
};

// ═══════════════════════════════════════════════════════
// UI PRIMITIVES
// ═══════════════════════════════════════════════════════
function Section({ title, icon, accent = C.blue, children, style = {} }) {
  return (
    <div
      style={{
        background: C.surface,
        border: `1px solid ${C.border}`,
        borderRadius: 14,
        overflow: "hidden",
        ...style,
      }}
    >
      <div
        style={{
          background: accent + "0e",
          borderBottom: `1px solid ${accent}22`,
          padding: "11px 18px",
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span style={{ fontSize: 15 }}>{icon}</span>
        <span
          style={{
            fontFamily: disp,
            fontSize: 13,
            fontWeight: 700,
            color: accent,
            letterSpacing: 0.2,
          }}
        >
          {title}
        </span>
      </div>
      <div style={{ padding: "16px 18px" }}>{children}</div>
    </div>
  );
}

function Tag({ children, color, bg }) {
  return (
    <span
      style={{
        fontFamily: mono,
        fontSize: 9,
        letterSpacing: 1.5,
        fontWeight: 700,
        color,
        background: bg || color + "18",
        border: `1px solid ${color}30`,
        borderRadius: 4,
        padding: "2px 8px",
        textTransform: "uppercase",
      }}
    >
      {children}
    </span>
  );
}

function MetricTile({ label, value, color = C.blue, sub, size = 22 }) {
  return (
    <div
      style={{
        background: C.panel,
        border: `1px solid ${C.border}`,
        borderRadius: 10,
        padding: "12px 14px",
      }}
    >
      <div
        style={{
          fontFamily: mono,
          fontSize: 8,
          letterSpacing: 2,
          color: C.muted,
          textTransform: "uppercase",
          marginBottom: 6,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontFamily: disp,
          fontSize: size,
          fontWeight: 800,
          color,
          lineHeight: 1,
        }}
      >
        {value}
      </div>
      {sub && (
        <div
          style={{
            fontFamily: mono,
            fontSize: 8,
            color: C.muted,
            marginTop: 5,
          }}
        >
          {sub}
        </div>
      )}
    </div>
  );
}

function NumberInput({
  label,
  value,
  onChange,
  prefix = "$",
  suffix = "",
  min = 0,
  step = 1000,
  note,
}) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 4,
        }}
      >
        <label
          style={{
            fontFamily: mono,
            fontSize: 9,
            color: C.muted,
            letterSpacing: 1,
            textTransform: "uppercase",
          }}
        >
          {label}
        </label>
        {note && (
          <span style={{ fontFamily: mono, fontSize: 8, color: C.muted }}>
            {note}
          </span>
        )}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          overflow: "hidden",
          background: C.surface,
        }}
      >
        {prefix && (
          <span
            style={{
              fontFamily: mono,
              fontSize: 11,
              color: C.muted,
              padding: "0 10px",
              background: C.panel,
              borderRight: `1px solid ${C.border}`,
              alignSelf: "stretch",
              display: "flex",
              alignItems: "center",
            }}
          >
            {prefix}
          </span>
        )}
        <input
          type="number"
          value={value}
          min={min}
          step={step}
          onChange={(e) => onChange(Number(e.target.value))}
          style={{
            flex: 1,
            fontFamily: mono,
            fontSize: 12,
            color: C.text,
            padding: "8px 10px",
            border: "none",
            outline: "none",
            background: "transparent",
          }}
        />
        {suffix && (
          <span
            style={{
              fontFamily: mono,
              fontSize: 10,
              color: C.muted,
              padding: "0 10px",
              background: C.panel,
              borderLeft: `1px solid ${C.border}`,
              alignSelf: "stretch",
              display: "flex",
              alignItems: "center",
            }}
          >
            {suffix}
          </span>
        )}
      </div>
    </div>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  color = C.blue,
}) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: 4,
        }}
      >
        <span
          style={{
            fontFamily: mono,
            fontSize: 9,
            color: C.muted,
            letterSpacing: 1,
            textTransform: "uppercase",
          }}
        >
          {label}
        </span>
        <span
          style={{ fontFamily: mono, fontSize: 10, color, fontWeight: 700 }}
        >
          {format ? format(value) : value}
        </span>
      </div>
      <div style={{ position: "relative", height: 6 }}>
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: 0,
            right: 0,
            height: 4,
            transform: "translateY(-50%)",
            background: C.border,
            borderRadius: 2,
          }}
        />
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: 0,
            width: `${((value - min) / (max - min)) * 100}%`,
            height: 4,
            transform: "translateY(-50%)",
            background: color,
            borderRadius: 2,
          }}
        />
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            opacity: 0,
            cursor: "pointer",
            margin: 0,
          }}
        />
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: `${((value - min) / (max - min)) * 100}%`,
            transform: "translate(-50%, -50%)",
            width: 14,
            height: 14,
            borderRadius: "50%",
            background: color,
            border: "2px solid white",
            boxShadow: `0 1px 4px ${color}66`,
            pointerEvents: "none",
            transition: "left 0.05s",
          }}
        />
      </div>
    </div>
  );
}

// Donut
function Donut({ slices, size = 110 }) {
  const cx = size / 2,
    cy = size / 2,
    r = 38,
    sw = 16;
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  const circ = 2 * Math.PI * r;
  let offset = circ / 4;
  return (
    <svg width={size} height={size}>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke={C.border}
        strokeWidth={sw}
      />
      {slices.map((s, i) => {
        const dash = (s.value / total) * circ;
        const el = (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={s.color}
            strokeWidth={sw}
            strokeDasharray={`${Math.max(0, dash - 1)} ${circ}`}
            strokeDashoffset={-offset}
            strokeLinecap="butt"
          />
        );
        offset += dash;
        return el;
      })}
    </svg>
  );
}

// Waterfall bar chart
function Waterfall({ s, height = 140 }) {
  const items = [
    { l: "Revenue", v: s.revenue, type: "pos" },
    { l: "– OPEX", v: -s.totalOpex, type: "neg" },
    { l: "EBITDA", v: s.ebitda, type: "sub" },
    { l: "– Depr.", v: -s.depreciation, type: "neg" },
    { l: "– Interest", v: -s.interestExp, type: "neg" },
    { l: "– Tax", v: -s.tax, type: "neg" },
    { l: "Net Income", v: s.netIncome, type: "sub" },
  ];
  const W = 420,
    PL = 8,
    PB = 22,
    PT = 8,
    IW = W - PL;
  const IH = height - PB - PT;
  let running = 0;
  const bars = items.map((item) => {
    const isSub = item.type === "sub";
    const start = isSub ? 0 : running;
    const end = isSub ? item.v : running + item.v;
    if (!isSub) running += item.v;
    return { ...item, start, end };
  });
  const allVals = bars.flatMap((b) => [b.start, b.end]);
  const minV = Math.min(0, ...allVals);
  const maxV = Math.max(0, ...allVals);
  const range = maxV - minV || 1;
  const bw = IW / items.length - 5;
  const yOf = (v) => PT + IH - ((v - minV) / range) * IH;
  const zeroY = yOf(0);
  return (
    <svg
      viewBox={`0 0 ${W} ${height}`}
      style={{ width: "100%", height: "auto" }}
    >
      <line
        x1={PL}
        y1={zeroY}
        x2={W}
        y2={zeroY}
        stroke={C.border}
        strokeWidth={1}
        strokeDasharray="3,2"
      />
      {bars.map((b, i) => {
        const x = PL + i * (IW / items.length) + 2;
        const yTop = yOf(Math.max(b.start, b.end));
        const yBot = yOf(Math.min(b.start, b.end));
        const bh = Math.max(2, yBot - yTop);
        const col = b.type === "sub" ? C.blue : b.v >= 0 ? C.green : C.red;
        const val = Math.abs(b.v);
        const lbl =
          val >= 1e6
            ? `$${(val / 1e6).toFixed(1)}M`
            : `$${(val / 1e3).toFixed(0)}k`;
        return (
          <g key={i}>
            <rect
              x={x}
              y={yTop}
              width={bw}
              height={bh}
              rx={3}
              fill={col}
              opacity={b.type === "sub" ? 1 : 0.75}
            />
            <text
              x={x + bw / 2}
              y={b.v >= 0 ? yTop - 3 : yBot + 9}
              textAnchor="middle"
              fontSize={8}
              fill={col}
              fontFamily={mono}
            >
              {lbl}
            </text>
            <text
              x={x + bw / 2}
              y={height - 5}
              textAnchor="middle"
              fontSize={7.5}
              fill={C.muted}
              fontFamily={mono}
            >
              {b.l}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// Cumulative cashflow chart — all 5 scenarios
function CumCFChart({ scenarios, colors }) {
  const W = 520,
    PL = 50,
    PB = 22,
    PT = 8,
    PR = 40;
  const IW = W - PL - PR,
    IH = 140 - PB - PT;
  const allV = scenarios.flatMap((s) => [
    -s.equity,
    ...s.cumCF.map((d) => d.cf),
  ]);
  const minV = Math.min(...allV);
  const maxV = Math.max(...allV);
  const rng = maxV - minV || 1;
  const maxYr = scenarios[0]?.cumCF.length || 20;
  const xOf = (yr) => PL + (yr / maxYr) * IW;
  const yOf = (v) => PT + IH - ((v - minV) / rng) * IH;
  const zeroY = yOf(0);
  const gridVals = [
    minV,
    minV + rng * 0.25,
    minV + rng * 0.5,
    minV + rng * 0.75,
    maxV,
  ];
  return (
    <svg viewBox={`0 0 ${W} 150`} style={{ width: "100%", height: "auto" }}>
      {gridVals.map((v, i) => {
        const y = yOf(v);
        const lbl =
          Math.abs(v) >= 1e6
            ? `$${(v / 1e6).toFixed(1)}M`
            : Math.abs(v) >= 1e3
            ? `$${(v / 1e3).toFixed(0)}k`
            : `$${v.toFixed(0)}`;
        return (
          <g key={i}>
            <line
              x1={PL}
              y1={y}
              x2={W - PR}
              y2={y}
              stroke={C.border}
              strokeWidth={1}
            />
            <text
              x={PL - 3}
              y={y + 3}
              textAnchor="end"
              fontSize={8}
              fill={C.muted}
              fontFamily={mono}
            >
              {lbl}
            </text>
          </g>
        );
      })}
      <line
        x1={PL}
        y1={zeroY}
        x2={W - PR}
        y2={zeroY}
        stroke={C.slate}
        strokeWidth={1.5}
        strokeDasharray="4,3"
      />
      {[0, 5, 10, 15, 20]
        .filter((y) => y <= maxYr)
        .map((yr) => (
          <text
            key={yr}
            x={xOf(yr)}
            y={150 - 5}
            textAnchor="middle"
            fontSize={8}
            fill={C.muted}
            fontFamily={mono}
          >
            Y{yr}
          </text>
        ))}
      {scenarios.map((s, i) => {
        const pts =
          `${xOf(0)},${yOf(-s.equity)} ` +
          s.cumCF.map((d) => `${xOf(d.year)},${yOf(d.cf)}`).join(" ");
        return (
          <g key={i}>
            <polyline
              points={pts}
              fill="none"
              stroke={colors[i]}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.9}
            />
            <circle
              cx={xOf(s.cumCF.length)}
              cy={yOf(s.cumCF[s.cumCF.length - 1].cf)}
              r={3.5}
              fill={colors[i]}
              stroke="white"
              strokeWidth={1}
            />
          </g>
        );
      })}
      <line
        x1={PL}
        y1={PT}
        x2={PL}
        y2={150 - PB}
        stroke={C.border}
        strokeWidth={1}
      />
    </svg>
  );
}

// DSCR bar
function DSCRBar({ dscr }) {
  const cl = Math.min(4, Math.max(0, dscr));
  const pct = (cl / 4) * 100;
  const col =
    dscr < 1 ? C.red : dscr < 1.2 ? C.amber : dscr < 2 ? C.teal : C.green;
  const lbl =
    dscr < 1
      ? "BELOW MIN"
      : dscr < 1.2
      ? "MARGINAL"
      : dscr < 2
      ? "ADEQUATE"
      : "STRONG";
  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: 5,
          alignItems: "center",
        }}
      >
        <span
          style={{
            fontFamily: mono,
            fontSize: 9,
            color: C.muted,
            letterSpacing: 1,
          }}
        >
          DSCR
        </span>
        <div style={{ display: "flex", gap: 7, alignItems: "center" }}>
          <Tag label={lbl} color={col} />
          <span
            style={{
              fontFamily: disp,
              fontSize: 18,
              fontWeight: 800,
              color: col,
            }}
          >
            {dscr.toFixed(2)}×
          </span>
        </div>
      </div>
      <div
        style={{
          height: 8,
          background: `linear-gradient(90deg, ${C.red}, ${C.amber}, ${C.teal}, ${C.green})`,
          borderRadius: 4,
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: `${pct}%`,
            transform: "translate(-50%,-50%)",
            width: 14,
            height: 14,
            borderRadius: "50%",
            background: col,
            border: "2px solid white",
            boxShadow: `0 0 6px ${col}`,
            transition: "left 0.4s",
          }}
        />
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontFamily: mono,
          fontSize: 8,
          color: C.muted,
          marginTop: 3,
        }}
      >
        <span>0×</span>
        <span style={{ color: C.amber }}>1.2× min</span>
        <span>4×</span>
      </div>
    </div>
  );
}

// NPV sensitivity curve
function NPVCurve({ inputs, breakeven, maxTariff }) {
  const W = 480,
    PL = 52,
    PB = 24,
    PT = 10,
    PR = 20;
  const IW = W - PL - PR,
    IH = 130 - PB - PT;
  const pts_data = [];
  for (
    let t = Math.max(0.1, breakeven * 0.5);
    t <= maxTariff * 1.1;
    t += maxTariff / 40
  ) {
    pts_data.push({ t: parseFloat(t.toFixed(3)), npv: calcTEA(inputs, t).npv });
  }
  const npvVals = pts_data.map((d) => d.npv);
  const minV = Math.min(...npvVals);
  const maxV = Math.max(...npvVals);
  const rng = maxV - minV || 1;
  const tMin = pts_data[0].t,
    tMax = pts_data[pts_data.length - 1].t;
  const xOf = (t) => PL + ((t - tMin) / (tMax - tMin)) * IW;
  const yOf = (v) => PT + IH - ((v - minV) / rng) * IH;
  const zeroY = yOf(0);
  const polyPts = pts_data.map((d) => `${xOf(d.t)},${yOf(d.npv)}`).join(" ");
  // Split positive/negative for coloring
  const posPts = pts_data.filter((d) => d.npv >= 0);
  const negPts = pts_data.filter((d) => d.npv < 0);
  const gridLabels = [minV, minV + rng * 0.5, maxV];
  return (
    <svg viewBox={`0 0 ${W} 150`} style={{ width: "100%", height: "auto" }}>
      {gridLabels.map((v, i) => {
        const y = yOf(v);
        const lbl =
          Math.abs(v) >= 1e6
            ? `$${(v / 1e6).toFixed(1)}M`
            : `$${(v / 1e3).toFixed(0)}k`;
        return (
          <g key={i}>
            <line
              x1={PL}
              y1={y}
              x2={W - PR}
              y2={y}
              stroke={C.border}
              strokeWidth={1}
            />
            <text
              x={PL - 3}
              y={y + 3}
              textAnchor="end"
              fontSize={8}
              fill={C.muted}
              fontFamily={mono}
            >
              {lbl}
            </text>
          </g>
        );
      })}
      {minV < 0 && maxV > 0 && (
        <>
          <line
            x1={PL}
            y1={zeroY}
            x2={W - PR}
            y2={zeroY}
            stroke={C.teal}
            strokeWidth={1.5}
            strokeDasharray="4,3"
          />
          <text
            x={W - PR + 3}
            y={zeroY + 3}
            fontSize={8}
            fill={C.teal}
            fontFamily={mono}
          >
            NPV=0
          </text>
        </>
      )}
      <polyline
        points={pts_data
          .filter((d) => d.npv < 0)
          .map((d) => `${xOf(d.t)},${yOf(d.npv)}`)
          .join(" ")}
        fill="none"
        stroke={C.red}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points={pts_data
          .filter((d) => d.npv >= 0)
          .map((d) => `${xOf(d.t)},${yOf(d.npv)}`)
          .join(" ")}
        fill="none"
        stroke={C.green}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Tariff axis */}
      {[0, 0.5, 1, 1.5, 2, 2.5]
        .filter((t) => t >= tMin && t <= tMax)
        .map((t) => (
          <text
            key={t}
            x={xOf(t)}
            y={150 - 5}
            textAnchor="middle"
            fontSize={8}
            fill={C.muted}
            fontFamily={mono}
          >
            ${t.toFixed(1)}
          </text>
        ))}
      <line
        x1={PL}
        y1={PT}
        x2={PL}
        y2={130 - PB}
        stroke={C.border}
        strokeWidth={1}
      />
      <text
        x={PL + IW / 2}
        y={150 - 1}
        textAnchor="middle"
        fontSize={8}
        fill={C.muted}
        fontFamily={mono}
      >
        Water Tariff ($/m³)
      </text>
    </svg>
  );
}

// ═══════════════════════════════════════════════════════
// SCENARIO CARD
// ═══════════════════════════════════════════════════════
function ScenarioCard({ result, label, color, isSelected, onClick }) {
  const viable = result.npv > 0 && result.dscr >= 1.2;
  return (
    <div
      onClick={onClick}
      style={{
        background: isSelected ? color + "08" : C.surface,
        border: `${isSelected ? 2 : 1}px solid ${
          isSelected ? color : C.border
        }`,
        borderRadius: 12,
        padding: "13px 14px",
        cursor: "pointer",
        boxShadow: isSelected
          ? `0 4px 20px ${color}18`
          : "0 1px 3px rgba(0,0,0,0.06)",
        transition: "all 0.18s",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: 8,
        }}
      >
        <div>
          <div
            style={{
              fontFamily: mono,
              fontSize: 8,
              color: C.muted,
              letterSpacing: 1.5,
              marginBottom: 3,
            }}
          >
            {label}
          </div>
          <div
            style={{
              fontFamily: disp,
              fontSize: 24,
              fontWeight: 800,
              color,
              lineHeight: 1,
            }}
          >
            ${result.tariff.toFixed(2)}
            <span style={{ fontSize: 11, color: C.muted, fontWeight: 400 }}>
              /m³
            </span>
          </div>
        </div>
        <Tag
          label={viable ? "VIABLE" : "AT RISK"}
          color={viable ? C.green : C.red}
        />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
        {[
          { l: "Revenue/yr", v: fmtAuto(result.revenue), c: color },
          {
            l: "Net Income",
            v: fmtAuto(result.netIncome),
            c: result.netIncome >= 0 ? C.green : C.red,
          },
          {
            l: "NPV",
            v: fmtAuto(result.npv),
            c: result.npv >= 0 ? C.green : C.red,
          },
          {
            l: "IRR",
            v: result.irr > 0 ? fmtP(result.irr) : "Neg.",
            c: result.irr >= 0.08 ? C.green : C.red,
          },
          {
            l: "DSCR",
            v: fmtX(result.dscr),
            c: result.dscr >= 1.2 ? C.green : C.red,
          },
          {
            l: "Payback",
            v: fmtYr(result.payback),
            c: result.payback < 12 ? C.green : C.amber,
          },
        ].map(({ l, v, c }) => (
          <div
            key={l}
            style={{ background: C.panel, borderRadius: 6, padding: "6px 8px" }}
          >
            <div
              style={{
                fontFamily: mono,
                fontSize: 7.5,
                color: C.muted,
                marginBottom: 2,
              }}
            >
              {l}
            </div>
            <div
              style={{
                fontFamily: disp,
                fontSize: 13,
                fontWeight: 700,
                color: c,
              }}
            >
              {v}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════
export default function TEACalculator() {
  // System
  const [systemType, setSystemType] = useState("BWRO");
  const [dailyProd, setDailyProd] = useState(5000);
  const [opDays, setOpDays] = useState(330);
  const [maxTariff, setMaxTariff] = useState(2.5);

  // CAPEX items
  const [capexItems, setCapexItems] = useState({
    ...DEFAULT_INPUTS.capexItems,
  });

  // OPEX items
  const [opexItems, setOpexItems] = useState({
    ...DEFAULT_INPUTS.opexBreakdown,
  });

  // Finance
  const [debtFrac, setDebtFrac] = useState(0.7);
  const [intRate, setIntRate] = useState(0.055);
  const [loanYrs, setLoanYrs] = useState(15);
  const [projLife, setProjLife] = useState(20);
  const [wacc, setWacc] = useState(0.08);
  const [taxRate, setTaxRate] = useState(0.2);
  const [deprYrs, setDeprYrs] = useState(20);
  const [salvage, setSalvage] = useState(0.1);

  const [selectedScen, setSelectedScen] = useState(2);

  // Derived
  const annualProd = dailyProd * opDays;
  const capexTotal = Object.values(capexItems).reduce(
    (a, b) => a + Number(b),
    0
  );
  const totalOpex = Object.values(opexItems).reduce((a, b) => a + Number(b), 0);

  const inputs = useMemo(
    () => ({
      systemType,
      capexTotal,
      opexBreakdown: opexItems,
      annualProduction: annualProd,
      debtFraction: debtFrac,
      interestRate: intRate,
      loanTermYrs: loanYrs,
      projectLifeYrs: projLife,
      wacc,
      taxRate,
      depreciationYrs: deprYrs,
      salvagePct: salvage,
    }),
    [
      systemType,
      capexTotal,
      opexItems,
      annualProd,
      debtFrac,
      intRate,
      loanYrs,
      projLife,
      wacc,
      taxRate,
      deprYrs,
      salvage,
    ]
  );

  const breakeven = useMemo(() => getBreakeven(inputs), [inputs]);

  const tariffs = useMemo(() => {
    const min = Math.max(0.01, breakeven);
    const max = Math.max(min + 0.01, maxTariff);
    return Array.from({ length: 5 }, (_, i) =>
      parseFloat((min + ((max - min) * i) / 4).toFixed(3))
    );
  }, [breakeven, maxTariff]);

  const scenarios = useMemo(
    () => tariffs.map((t) => calcTEA(inputs, t)),
    [tariffs, inputs]
  );
  const sel = scenarios[selectedScen];
  const selColor = SCENARIO_COLORS[selectedScen];

  const capexSlices = [
    { color: C.blue, value: Number(capexItems.membranes) },
    { color: C.teal, value: Number(capexItems.pretreatment) },
    { color: C.slate, value: Number(capexItems.civil) },
    { color: C.violet, value: Number(capexItems.electrical) },
    { color: C.amber, value: Number(capexItems.contingency) },
  ];
  const opexSlices = [
    { color: C.gold, value: Number(opexItems.energy) },
    { color: C.teal, value: Number(opexItems.chemicals) },
    { color: C.blue, value: Number(opexItems.membranes) },
    { color: C.violet, value: Number(opexItems.labour) },
    { color: C.red, value: Number(opexItems.maintenance) },
    {
      color: C.slate,
      value: Number(opexItems.insurance) + Number(opexItems.overhead),
    },
  ];

  const upd = (setter, key) => (val) =>
    setter((prev) => ({ ...prev, [key]: val }));

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;700&display=swap');
        *{box-sizing:border-box;margin:0;padding:0;}
        body{background:#f0f2f7;}
        ::-webkit-scrollbar{width:5px;height:5px;}
        ::-webkit-scrollbar-thumb{background:#dde2ee;border-radius:3px;}
        input[type=number]::-webkit-inner-spin-button{opacity:0.4;}
        input[type=number]:focus{outline:none;border-color:#1d4ed8!important;box-shadow:0 0 0 3px #1d4ed820;}
      `}</style>

      <div
        style={{
          minHeight: "100vh",
          background: C.bg,
          fontFamily: disp,
          color: C.text,
          padding: "20px 16px",
        }}
      >
        {/* ── HEADER ── */}
        <div
          style={{
            marginBottom: 20,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            {/* ── MEDISUN LOGO ── */}
            <img
              src="https://cdn.prod.website-files.com/657db786d18a2454f13dbfed/65d36d4d21cff6d9731a1604_logo.png"
              alt="MediSun Logo"
              style={{ height: 42, marginBottom: 18, display: "block" }}
            />

            <div
              style={{
                display: "flex",
                gap: 8,
                marginBottom: 8,
                alignItems: "center",
              }}
            >
              <div
                style={{
                  fontFamily: mono,
                  fontSize: 9,
                  letterSpacing: 3,
                  color: C.muted,
                  textTransform: "uppercase",
                }}
              >
                Techno-Economic Analysis Calculator
              </div>
              {/* System type toggle */}
              <div
                style={{
                  display: "flex",
                  background: C.surface,
                  border: `1px solid ${C.border}`,
                  borderRadius: 8,
                  overflow: "hidden",
                }}
              >
                {["BWRO", "SWRO"].map((t) => (
                  <button
                    key={t}
                    onClick={() => setSystemType(t)}
                    style={{
                      fontFamily: mono,
                      fontSize: 9,
                      letterSpacing: 1.5,
                      padding: "5px 14px",
                      background: systemType === t ? C.blue : "transparent",
                      color: systemType === t ? "white" : C.muted,
                      border: "none",
                      cursor: "pointer",
                      fontWeight: 700,
                      transition: "all 0.15s",
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <h1
              style={{
                fontSize: 28,
                fontWeight: 800,
                color: C.text,
                letterSpacing: -0.5,
                lineHeight: 1,
              }}
            >
              {systemType} Water Treatment — TEA
            </h1>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <MetricTile
              label="Annual Production"
              value={`${(annualProd / 1e6).toFixed(2)}M`}
              sub="m³/year"
              color={C.teal}
              size={18}
            />
            <MetricTile
              label="Total CAPEX"
              value={fmtM(capexTotal)}
              color={C.violet}
              size={18}
            />
            <MetricTile
              label="Total OPEX/yr"
              value={fmtK(totalOpex)}
              color={C.amber}
              size={18}
            />
            <MetricTile
              label="Breakeven"
              value={`$${breakeven.toFixed(3)}`}
              sub="/m³"
              color={C.red}
              size={18}
            />
          </div>
        </div>

        {/* ── 3-COLUMN INPUT LAYOUT ── */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: 12,
            marginBottom: 16,
          }}
        >
          {/* COL 1: Production + CAPEX */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Section title="Production Parameters" icon="💧" accent={C.teal}>
              <NumberInput
                label="Daily Production"
                value={dailyProd}
                onChange={setDailyProd}
                prefix=""
                suffix="m³/day"
                step={100}
              />
              <NumberInput
                label="Operating Days / Year"
                value={opDays}
                onChange={setOpDays}
                prefix=""
                suffix="days/yr"
                step={1}
                min={1}
              />
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 8,
                  marginTop: 4,
                  padding: "10px 12px",
                  background: C.panel,
                  borderRadius: 8,
                }}
              >
                <div>
                  <div
                    style={{
                      fontFamily: mono,
                      fontSize: 8,
                      color: C.muted,
                      marginBottom: 3,
                    }}
                  >
                    ANNUAL PRODUCTION
                  </div>
                  <div
                    style={{
                      fontFamily: disp,
                      fontSize: 16,
                      fontWeight: 700,
                      color: C.teal,
                    }}
                  >
                    {(annualProd / 1e6).toFixed(3)}M{" "}
                    <span style={{ fontSize: 10, color: C.muted }}>m³/yr</span>
                  </div>
                </div>
                <div>
                  <div
                    style={{
                      fontFamily: mono,
                      fontSize: 8,
                      color: C.muted,
                      marginBottom: 3,
                    }}
                  >
                    OPEX PER M³
                  </div>
                  <div
                    style={{
                      fontFamily: disp,
                      fontSize: 16,
                      fontWeight: 700,
                      color: C.amber,
                    }}
                  >
                    ${(totalOpex / (annualProd || 1)).toFixed(3)}
                    <span style={{ fontSize: 10, color: C.muted }}>/m³</span>
                  </div>
                </div>
              </div>
            </Section>

            <Section title="CAPEX Breakdown" icon="🏗" accent={C.violet}>
              <div
                style={{
                  display: "flex",
                  gap: 14,
                  alignItems: "flex-start",
                  marginBottom: 14,
                }}
              >
                <div>
                  <Donut slices={capexSlices} size={90} />
                </div>
                <div style={{ flex: 1 }}>
                  {[
                    { k: "membranes", l: "Membranes + Pumps", c: C.blue },
                    {
                      k: "pretreatment",
                      l: "Pre-treatment (UF/MF)",
                      c: C.teal,
                    },
                    { k: "civil", l: "Civil + Tankage", c: C.slate },
                    { k: "electrical", l: "E&I / SCADA", c: C.violet },
                    { k: "contingency", l: "Contingency", c: C.amber },
                  ].map(({ k, l, c }) => (
                    <div
                      key={k}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                        marginBottom: 3,
                      }}
                    >
                      <div
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: "50%",
                          background: c,
                          flexShrink: 0,
                        }}
                      />
                      <span
                        style={{
                          fontFamily: mono,
                          fontSize: 8,
                          color: C.muted,
                          flex: 1,
                        }}
                      >
                        {l}
                      </span>
                      <span
                        style={{
                          fontFamily: mono,
                          fontSize: 9,
                          color: c,
                          fontWeight: 700,
                        }}
                      >
                        {fmtM(Number(capexItems[k]))}
                      </span>
                    </div>
                  ))}
                  <div
                    style={{
                      marginTop: 6,
                      paddingTop: 6,
                      borderTop: `1px solid ${C.border}`,
                      display: "flex",
                      justifyContent: "space-between",
                    }}
                  >
                    <span
                      style={{ fontFamily: mono, fontSize: 8, color: C.muted }}
                    >
                      TOTAL
                    </span>
                    <span
                      style={{
                        fontFamily: mono,
                        fontSize: 10,
                        color: C.violet,
                        fontWeight: 700,
                      }}
                    >
                      {fmtM(capexTotal)}
                    </span>
                  </div>
                </div>
              </div>
              {[
                { k: "membranes", l: "Membranes + Pumps" },
                { k: "pretreatment", l: "Pre-treatment" },
                { k: "civil", l: "Civil Works" },
                { k: "electrical", l: "Electrical & I&C" },
                { k: "contingency", l: "Contingency" },
              ].map(({ k, l }) => (
                <NumberInput
                  key={k}
                  label={l}
                  value={Number(capexItems[k])}
                  onChange={upd(setCapexItems, k)}
                  step={50000}
                />
              ))}
            </Section>
          </div>

          {/* COL 2: OPEX */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Section
              title="OPEX Breakdown (USD/year)"
              icon="⚙"
              accent={C.amber}
            >
              <div
                style={{
                  display: "flex",
                  gap: 14,
                  alignItems: "flex-start",
                  marginBottom: 14,
                }}
              >
                <Donut slices={opexSlices} size={90} />
                <div style={{ flex: 1 }}>
                  {[
                    { k: "energy", l: "Energy", c: C.gold },
                    { k: "chemicals", l: "Chemicals", c: C.teal },
                    { k: "membranes", l: "Membranes", c: C.blue },
                    { k: "labour", l: "Labour", c: C.violet },
                    { k: "maintenance", l: "Maintenance", c: C.red },
                    { k: "insurance", l: "Ins + OVH", c: C.slate },
                  ].map(({ k, l, c }) => (
                    <div
                      key={k}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                        marginBottom: 3,
                      }}
                    >
                      <div
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: "50%",
                          background: c,
                          flexShrink: 0,
                        }}
                      />
                      <span
                        style={{
                          fontFamily: mono,
                          fontSize: 8,
                          color: C.muted,
                          flex: 1,
                        }}
                      >
                        {l}
                      </span>
                      <span
                        style={{
                          fontFamily: mono,
                          fontSize: 9,
                          color: c,
                          fontWeight: 700,
                        }}
                      >
                        {fmtK(Number(opexItems[k]))}/yr
                      </span>
                    </div>
                  ))}
                  <div
                    style={{
                      marginTop: 6,
                      paddingTop: 6,
                      borderTop: `1px solid ${C.border}`,
                      display: "flex",
                      justifyContent: "space-between",
                    }}
                  >
                    <span
                      style={{ fontFamily: mono, fontSize: 8, color: C.muted }}
                    >
                      TOTAL / YR
                    </span>
                    <span
                      style={{
                        fontFamily: mono,
                        fontSize: 10,
                        color: C.amber,
                        fontWeight: 700,
                      }}
                    >
                      {fmtK(totalOpex)}
                    </span>
                  </div>
                </div>
              </div>
              {[
                { k: "energy", l: "Energy" },
                { k: "chemicals", l: "Chemicals" },
                { k: "membranes", l: "Membrane Repl." },
                { k: "labour", l: "Labour" },
                { k: "maintenance", l: "Maintenance" },
                { k: "insurance", l: "Insurance" },
                { k: "overhead", l: "Overhead & Admin" },
              ].map(({ k, l }) => (
                <NumberInput
                  key={k}
                  label={l}
                  value={Number(opexItems[k])}
                  onChange={upd(setOpexItems, k)}
                  step={5000}
                />
              ))}
            </Section>
          </div>

          {/* COL 3: Finance + Tariff */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Section title="Financing Parameters" icon="🏦" accent={C.blue}>
              <SliderRow
                label="Debt Fraction"
                value={debtFrac}
                min={0.3}
                max={0.9}
                step={0.05}
                onChange={setDebtFrac}
                color={C.blue}
                format={(v) =>
                  `${(v * 100).toFixed(0)}% debt / ${(100 - v * 100).toFixed(
                    0
                  )}% equity`
                }
              />
              <SliderRow
                label="Interest Rate"
                value={intRate}
                min={0.02}
                max={0.15}
                step={0.005}
                onChange={setIntRate}
                color={C.blue}
                format={(v) => `${(v * 100).toFixed(1)}% p.a.`}
              />
              <SliderRow
                label="Loan Term"
                value={loanYrs}
                min={5}
                max={25}
                step={1}
                onChange={setLoanYrs}
                color={C.blue}
                format={(v) => `${v} years`}
              />
              <SliderRow
                label="Project Life"
                value={projLife}
                min={10}
                max={30}
                step={1}
                onChange={setProjLife}
                color={C.slate}
                format={(v) => `${v} years`}
              />
              <SliderRow
                label="WACC (Discount Rate)"
                value={wacc}
                min={0.04}
                max={0.2}
                step={0.005}
                onChange={setWacc}
                color={C.teal}
                format={(v) => `${(v * 100).toFixed(1)}%`}
              />
              <SliderRow
                label="Corporate Tax Rate"
                value={taxRate}
                min={0}
                max={0.4}
                step={0.01}
                onChange={setTaxRate}
                color={C.red}
                format={(v) => `${(v * 100).toFixed(0)}%`}
              />
              <SliderRow
                label="Depreciation Period"
                value={deprYrs}
                min={5}
                max={30}
                step={1}
                onChange={setDeprYrs}
                color={C.slate}
                format={(v) => `${v} years SL`}
              />
              <SliderRow
                label="Salvage Value"
                value={salvage}
                min={0}
                max={0.25}
                step={0.01}
                onChange={setSalvage}
                color={C.slate}
                format={(v) => `${(v * 100).toFixed(0)}% of CAPEX`}
              />

              <div
                style={{
                  marginTop: 10,
                  padding: "10px 12px",
                  background: C.panel,
                  borderRadius: 8,
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 8,
                }}
              >
                <div>
                  <div
                    style={{
                      fontFamily: mono,
                      fontSize: 8,
                      color: C.muted,
                      marginBottom: 3,
                    }}
                  >
                    DEBT AMOUNT
                  </div>
                  <div
                    style={{
                      fontFamily: disp,
                      fontSize: 14,
                      fontWeight: 700,
                      color: C.blue,
                    }}
                  >
                    {fmtM(capexTotal * debtFrac)}
                  </div>
                </div>
                <div>
                  <div
                    style={{
                      fontFamily: mono,
                      fontSize: 8,
                      color: C.muted,
                      marginBottom: 3,
                    }}
                  >
                    EQUITY
                  </div>
                  <div
                    style={{
                      fontFamily: disp,
                      fontSize: 14,
                      fontWeight: 700,
                      color: C.violet,
                    }}
                  >
                    {fmtM(capexTotal * (1 - debtFrac))}
                  </div>
                </div>
                <div>
                  <div
                    style={{
                      fontFamily: mono,
                      fontSize: 8,
                      color: C.muted,
                      marginBottom: 3,
                    }}
                  >
                    ANNUAL DEBT SVC
                  </div>
                  <div
                    style={{
                      fontFamily: disp,
                      fontSize: 14,
                      fontWeight: 700,
                      color: C.red,
                    }}
                  >
                    {fmtK(annuity(capexTotal * debtFrac, intRate, loanYrs))}/yr
                  </div>
                </div>
                <div>
                  <div
                    style={{
                      fontFamily: mono,
                      fontSize: 8,
                      color: C.muted,
                      marginBottom: 3,
                    }}
                  >
                    DEPRECIATION/YR
                  </div>
                  <div
                    style={{
                      fontFamily: disp,
                      fontSize: 14,
                      fontWeight: 700,
                      color: C.slate,
                    }}
                  >
                    {fmtK(capexTotal / deprYrs)}/yr
                  </div>
                </div>
              </div>
            </Section>

            <Section title="Tariff Range" icon="💲" accent={C.green}>
              <NumberInput
                label="Maximum Tariff"
                value={maxTariff}
                onChange={setMaxTariff}
                prefix="$"
                suffix="/m³"
                step={0.1}
                note="Sets T5 ceiling"
              />
              <div
                style={{
                  padding: "10px 12px",
                  background: C.lred,
                  border: `1px solid ${C.red}30`,
                  borderRadius: 8,
                }}
              >
                <div
                  style={{
                    fontFamily: mono,
                    fontSize: 8,
                    color: C.red,
                    letterSpacing: 1.5,
                    marginBottom: 4,
                  }}
                >
                  BREAKEVEN TARIFF
                </div>
                <div
                  style={{
                    fontFamily: disp,
                    fontSize: 22,
                    fontWeight: 800,
                    color: C.red,
                  }}
                >
                  ${breakeven.toFixed(3)}
                  <span
                    style={{ fontSize: 12, color: C.muted, fontWeight: 400 }}
                  >
                    /m³
                  </span>
                </div>
                <div
                  style={{
                    fontFamily: mono,
                    fontSize: 8,
                    color: C.muted,
                    marginTop: 3,
                  }}
                >
                  Covers OPEX + full debt service
                </div>
              </div>
              <div style={{ marginTop: 10 }}>
                <div
                  style={{
                    fontFamily: mono,
                    fontSize: 8,
                    color: C.muted,
                    letterSpacing: 1.5,
                    marginBottom: 8,
                    textTransform: "uppercase",
                  }}
                >
                  5 Scenario Tariffs
                </div>
                {tariffs.map((t, i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "5px 0",
                      borderBottom: `1px solid ${C.border}`,
                    }}
                  >
                    <div
                      style={{ display: "flex", alignItems: "center", gap: 7 }}
                    >
                      <div
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          background: SCENARIO_COLORS[i],
                        }}
                      />
                      <span
                        style={{
                          fontFamily: mono,
                          fontSize: 9,
                          color: C.muted,
                        }}
                      >
                        {SCENARIO_LABELS[i]}
                      </span>
                    </div>
                    <span
                      style={{
                        fontFamily: mono,
                        fontSize: 10,
                        color: SCENARIO_COLORS[i],
                        fontWeight: 700,
                      }}
                    >
                      ${t.toFixed(3)}/m³
                    </span>
                  </div>
                ))}
              </div>
            </Section>
          </div>
        </div>

        {/* ── SCENARIO CARDS ── */}
        <Section
          title="Tariff Scenario Analysis — Click to Explore"
          icon="📊"
          accent={C.blue}
          style={{ marginBottom: 14 }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(5,1fr)",
              gap: 10,
            }}
          >
            {scenarios.map((sc, i) => (
              <ScenarioCard
                key={i}
                result={sc}
                label={SCENARIO_LABELS[i]}
                color={SCENARIO_COLORS[i]}
                isSelected={selectedScen === i}
                onClick={() => setSelectedScen(i)}
              />
            ))}
          </div>
        </Section>

        {/* ── SELECTED DETAIL ── */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1.3fr 1fr",
            gap: 12,
            marginBottom: 14,
          }}
        >
          {/* P&L */}
          <Section
            title={`P&L Waterfall — ${
              SCENARIO_LABELS[selectedScen]
            } @ $${sel.tariff.toFixed(2)}/m³`}
            icon="📉"
            accent={selColor}
          >
            <Waterfall s={sel} />
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4,1fr)",
                gap: 8,
                marginTop: 12,
              }}
            >
              {[
                { l: "Revenue", v: fmtAuto(sel.revenue), c: C.green },
                {
                  l: "EBITDA",
                  v: fmtAuto(sel.ebitda),
                  c: sel.ebitda >= 0 ? C.teal : C.red,
                },
                {
                  l: "EBITDA Mgn",
                  v: fmtP(sel.ebitdaMargin),
                  c: sel.ebitdaMargin > 0.2 ? C.green : C.amber,
                },
                {
                  l: "Net Income",
                  v: fmtAuto(sel.netIncome),
                  c: sel.netIncome >= 0 ? C.green : C.red,
                },
              ].map(({ l, v, c }) => (
                <MetricTile key={l} label={l} value={v} color={c} size={16} />
              ))}
            </div>
          </Section>

          {/* Investment Metrics */}
          <Section title="Investment Metrics" icon="📈" accent={selColor}>
            <DSCRBar dscr={sel.dscr} />
            <div
              style={{
                marginTop: 14,
                display: "flex",
                flexDirection: "column",
                gap: 1,
              }}
            >
              {[
                {
                  l:
                    "NPV (WACC " +
                    (wacc * 100).toFixed(0) +
                    "%, " +
                    projLife +
                    "yr)",
                  v: fmtAuto(sel.npv),
                  c: sel.npv >= 0 ? C.green : C.red,
                },
                {
                  l: "Equity IRR",
                  v: sel.irr > 0 ? fmtP(sel.irr) : "Negative",
                  c: sel.irr >= 0.12 ? C.green : sel.irr > 0 ? C.amber : C.red,
                },
                {
                  l: "Simple Payback",
                  v: fmtYr(sel.payback),
                  c: sel.payback < 10 ? C.green : C.amber,
                },
                { l: "LCOW", v: `$${sel.lcow.toFixed(3)}/m³`, c: C.teal },
                {
                  l: "Return on Equity (ROE)",
                  v: fmtP(sel.roe),
                  c: sel.roe > 0 ? C.teal : C.red,
                },
                {
                  l: "Return on Assets (ROA)",
                  v: fmtP(sel.roa),
                  c: sel.roa > 0 ? C.teal : C.red,
                },
                {
                  l: "EBITDA Margin",
                  v: fmtP(sel.ebitdaMargin),
                  c: sel.ebitdaMargin > 0.15 ? C.green : C.amber,
                },
                {
                  l: "OPEX / Revenue",
                  v: fmtP(sel.opexRatio),
                  c: sel.opexRatio < 0.7 ? C.green : C.red,
                },
                {
                  l: "Annual Free Cash Flow",
                  v: fmtAuto(sel.annualCF),
                  c: sel.annualCF >= 0 ? C.green : C.red,
                },
              ].map(({ l, v, c }) => (
                <div
                  key={l}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "7px 0",
                    borderBottom: `1px solid ${C.border}`,
                  }}
                >
                  <span
                    style={{ fontFamily: disp, fontSize: 12, color: C.text }}
                  >
                    {l}
                  </span>
                  <span
                    style={{
                      fontFamily: mono,
                      fontSize: 11,
                      color: c,
                      fontWeight: 700,
                    }}
                  >
                    {v}
                  </span>
                </div>
              ))}
            </div>
          </Section>
        </div>

        {/* ── CHARTS ROW ── */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 12,
            marginBottom: 14,
          }}
        >
          <Section
            title="Cumulative Cash Flow — All 5 Scenarios (Project Life)"
            icon="📆"
            accent={C.teal}
          >
            <div
              style={{
                display: "flex",
                gap: 12,
                marginBottom: 8,
                flexWrap: "wrap",
              }}
            >
              {scenarios.map((sc, i) => (
                <div
                  key={i}
                  style={{ display: "flex", alignItems: "center", gap: 5 }}
                >
                  <div
                    style={{
                      width: 18,
                      height: 3,
                      background: SCENARIO_COLORS[i],
                      borderRadius: 2,
                    }}
                  />
                  <span
                    style={{
                      fontFamily: mono,
                      fontSize: 8,
                      color: SCENARIO_COLORS[i],
                    }}
                  >
                    ${sc.tariff.toFixed(2)}
                  </span>
                </div>
              ))}
              <span style={{ fontFamily: mono, fontSize: 8, color: C.muted }}>
                — — zero line
              </span>
            </div>
            <CumCFChart scenarios={scenarios} colors={SCENARIO_COLORS} />
          </Section>

          <Section
            title="NPV Sensitivity vs Water Tariff"
            icon="📉"
            accent={C.green}
          >
            <NPVCurve
              inputs={inputs}
              breakeven={breakeven}
              maxTariff={maxTariff}
            />
            <div
              style={{
                display: "flex",
                gap: 14,
                marginTop: 8,
                fontFamily: mono,
                fontSize: 8,
                color: C.muted,
              }}
            >
              <span style={{ color: C.green }}>— Positive NPV</span>
              <span style={{ color: C.red }}>— Negative NPV</span>
              <span style={{ color: C.teal }}>— — NPV = 0 threshold</span>
            </div>
          </Section>
        </div>

        {/* ── FULL COMPARISON TABLE ── */}
        <Section
          title="Full Scenario Comparison Table"
          icon="🗂"
          accent={C.slate}
          style={{ marginBottom: 14 }}
        >
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontFamily: mono,
                fontSize: 10,
              }}
            >
              <thead>
                <tr style={{ borderBottom: `2px solid ${C.border}` }}>
                  <th
                    style={{
                      padding: "9px 12px",
                      textAlign: "left",
                      color: C.muted,
                      fontWeight: 500,
                      fontSize: 9,
                    }}
                  >
                    Metric
                  </th>
                  {scenarios.map((sc, i) => (
                    <th
                      key={i}
                      onClick={() => setSelectedScen(i)}
                      style={{
                        padding: "9px 12px",
                        textAlign: "right",
                        color: SCENARIO_COLORS[i],
                        fontWeight: 700,
                        cursor: "pointer",
                        background:
                          selectedScen === i
                            ? SCENARIO_COLORS[i] + "08"
                            : "transparent",
                      }}
                    >
                      ${sc.tariff.toFixed(3)}/m³
                      <div
                        style={{
                          fontFamily: mono,
                          fontSize: 7,
                          color: C.muted,
                          fontWeight: 400,
                        }}
                      >
                        {SCENARIO_LABELS[i]}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  {
                    l: "Annual Revenue",
                    fn: (s) => fmtAuto(s.revenue),
                    b: true,
                  },
                  { l: "  — OPEX", fn: (_) => fmtK(totalOpex), s: true },
                  {
                    l: "EBITDA",
                    fn: (s) => fmtAuto(s.ebitda),
                    c: (s) => (s.ebitda >= 0 ? C.green : C.red),
                    b: true,
                  },
                  {
                    l: "  EBITDA Margin",
                    fn: (s) => fmtP(s.ebitdaMargin),
                    c: (s) => (s.ebitdaMargin > 0.15 ? C.green : C.amber),
                  },
                  {
                    l: "  — Depreciation",
                    fn: (s) => fmtK(s.depreciation),
                    s: true,
                  },
                  {
                    l: "  — Interest",
                    fn: (s) => fmtK(s.interestExp),
                    s: true,
                  },
                  { l: "  — Tax", fn: (s) => fmtK(s.tax), s: true },
                  {
                    l: "Net Income",
                    fn: (s) => fmtAuto(s.netIncome),
                    c: (s) => (s.netIncome >= 0 ? C.green : C.red),
                    b: true,
                  },
                  {
                    l: "Annual Free Cash Flow",
                    fn: (s) => fmtAuto(s.annualCF),
                    c: (s) => (s.annualCF >= 0 ? C.green : C.red),
                  },
                  {
                    l: "DSCR",
                    fn: (s) => fmtX(s.dscr),
                    c: (s) => (s.dscr >= 1.2 ? C.green : C.red),
                    b: true,
                  },
                  {
                    l: "NPV (" + projLife + "yr)",
                    fn: (s) => fmtAuto(s.npv),
                    c: (s) => (s.npv >= 0 ? C.green : C.red),
                    b: true,
                  },
                  {
                    l: "Equity IRR",
                    fn: (s) => (s.irr > 0 ? fmtP(s.irr) : "Neg."),
                    c: (s) =>
                      s.irr >= 0.12 ? C.green : s.irr > 0 ? C.amber : C.red,
                    b: true,
                  },
                  {
                    l: "Simple Payback",
                    fn: (s) => fmtYr(s.payback),
                    c: (s) => (s.payback < 12 ? C.green : C.amber),
                  },
                  {
                    l: "LCOW",
                    fn: (s) => `$${s.lcow.toFixed(3)}/m³`,
                    c: (_) => C.teal,
                  },
                  {
                    l: "ROE",
                    fn: (s) => fmtP(s.roe),
                    c: (s) => (s.roe > 0 ? C.teal : C.red),
                  },
                  {
                    l: "Verdict",
                    fn: (s) =>
                      s.npv > 0 && s.dscr >= 1.2 ? "VIABLE" : "AT RISK",
                    c: (s) => (s.npv > 0 && s.dscr >= 1.2 ? C.green : C.red),
                    b: true,
                  },
                ].map((row) => (
                  <tr
                    key={row.l}
                    style={{
                      borderBottom: `1px solid ${C.bg}`,
                      background: row.b ? C.panel : "transparent",
                    }}
                  >
                    <td
                      style={{
                        padding: "6px 12px",
                        color: row.s ? C.muted : C.text,
                        fontSize: row.s ? 9 : 10,
                        paddingLeft: row.s ? 24 : 12,
                      }}
                    >
                      {row.l}
                    </td>
                    {scenarios.map((sc, i) => {
                      const col = row.c
                        ? row.c(sc)
                        : i === selectedScen
                        ? SCENARIO_COLORS[i]
                        : C.text;
                      return (
                        <td
                          key={i}
                          style={{
                            padding: "6px 12px",
                            textAlign: "right",
                            color: col,
                            fontWeight: row.b ? 700 : 400,
                            fontSize: 10,
                            background:
                              i === selectedScen
                                ? SCENARIO_COLORS[i] + "06"
                                : "transparent",
                          }}
                        >
                          {row.fn(sc)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        {/* FOOTER */}
        <div
          style={{
            textAlign: "center",
            fontFamily: mono,
            fontSize: 8,
            color: C.muted,
            lineHeight: 2,
            marginTop: 8,
          }}
        >
          NPV discounted at WACC over project life · IRR solved via
          Newton-Raphson · DSCR = EBITDA / Annual Debt Service · LCOW = (OPEX +
          Debt Service + Depreciation) / Annual Production
          <br />
          Financing: straight-line depreciation · Tax applied on EBT · All
          values in USD · Order-of-magnitude accuracy ±25–30% · Professional
          feasibility study recommended before FID
        </div>
      </div>
    </>
  );
}
