import React, { useId } from 'react';
import {
  CANVA_GRAPHIC_PRESET_MAP,
  resolvePrimitiveColor,
  type CanvaSvgGradient,
  type CanvaSvgPrimitive,
} from '../../slides/canvaElementsCatalog';
import type {
  SlideChartElement,
  SlideElement,
  SlideGraphicElement,
  SlideShapeElement,
  SlideTableElement,
} from '../../types/notes';

interface SlideElementNodeProps {
  element: SlideElement;
  editing?: boolean;
  onChangeText?: (nextText: string) => void;
  onUpdateElement?: (patch: Partial<SlideElement>) => void;
  onFinishEdit?: () => void;
}

export const GraphicElementSvg: React.FC<{
  presetId: string;
  viewBox?: string;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  accentColor?: string;
  preserveAspectRatio?: string;
  className?: string;
}> = ({
  presetId,
  viewBox,
  fillColor,
  strokeColor,
  strokeWidth,
  accentColor,
  preserveAspectRatio = 'none',
  className = 'block h-full w-full overflow-visible',
}) => {
  const reactId = useId();
  const gradScopeId = `g-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const preset = CANVA_GRAPHIC_PRESET_MAP.get(presetId);
  const vb = viewBox || preset?.viewBox || '0 0 100 100';
  const defaultSw = preset?.defaultStrokeWidth ?? 3;
  const swScale = defaultSw > 0 && strokeWidth >= 0 ? strokeWidth / defaultSw : 1;

  if (!preset) {
    return (
      <svg viewBox={vb} preserveAspectRatio={preserveAspectRatio} className={className} aria-hidden="true">
        <rect
          x="8"
          y="8"
          width="84"
          height="84"
          rx="12"
          fill={fillColor || '#DBF2FC'}
          stroke={strokeColor || '#072D59'}
          strokeWidth={strokeWidth}
        />
      </svg>
    );
  }

  const colors = { fillColor, strokeColor, accentColor };

  return (
    <svg viewBox={vb} preserveAspectRatio={preserveAspectRatio} className={className} aria-hidden="true">
      {preset.gradients && preset.gradients.length > 0 && (
        <defs>
          {preset.gradients.map((g: CanvaSvgGradient) =>
            g.type === 'radial' ? (
              <radialGradient
                key={g.id}
                id={`${gradScopeId}-${g.id}`}
                cx={g.cx ?? '50%'}
                cy={g.cy ?? '50%'}
                r={g.r ?? '50%'}
              >
                {g.stops.map((st, sIdx) => (
                  <stop
                    key={sIdx}
                    offset={st.offset}
                    stopColor={resolvePrimitiveColor(st.color, colors)}
                    stopOpacity={st.opacity}
                  />
                ))}
              </radialGradient>
            ) : (
              <linearGradient
                key={g.id}
                id={`${gradScopeId}-${g.id}`}
                x1={g.x1 ?? '0%'}
                y1={g.y1 ?? '0%'}
                x2={g.x2 ?? '100%'}
                y2={g.y2 ?? '100%'}
              >
                {g.stops.map((st, sIdx) => (
                  <stop
                    key={sIdx}
                    offset={st.offset}
                    stopColor={resolvePrimitiveColor(st.color, colors)}
                    stopOpacity={st.opacity}
                  />
                ))}
              </linearGradient>
            ),
          )}
        </defs>
      )}
      {preset.primitives.map((p: CanvaSvgPrimitive, idx: number) => {
        const fill = 'fill' in p ? resolvePrimitiveColor(p.fill, colors, gradScopeId) : 'none';
        const strokeRaw = resolvePrimitiveColor(p.stroke, colors, gradScopeId);
        const stroke = strokeRaw === 'none' || strokeRaw === 'transparent' ? 'none' : strokeRaw;
        const sw =
          p.strokeWidth !== undefined
            ? Math.max(0, Number((p.strokeWidth * swScale).toFixed(2)))
            : strokeWidth;

        if (p.type === 'path') {
          return (
            <path
              key={idx}
              d={p.d}
              fill={fill}
              stroke={stroke}
              strokeWidth={stroke === 'none' ? 0 : sw}
              strokeDasharray={p.strokeDasharray}
              strokeLinecap={p.strokeLinecap}
              strokeLinejoin={p.strokeLinejoin}
              opacity={p.opacity}
              fillRule={p.fillRule}
            />
          );
        }
        if (p.type === 'circle') {
          return (
            <circle
              key={idx}
              cx={p.cx}
              cy={p.cy}
              r={p.r}
              fill={fill}
              stroke={stroke}
              strokeWidth={stroke === 'none' ? 0 : sw}
              strokeDasharray={p.strokeDasharray}
              opacity={p.opacity}
            />
          );
        }
        if (p.type === 'ellipse') {
          return (
            <ellipse
              key={idx}
              cx={p.cx}
              cy={p.cy}
              rx={p.rx}
              ry={p.ry}
              fill={fill}
              stroke={stroke}
              strokeWidth={stroke === 'none' ? 0 : sw}
              opacity={p.opacity}
            />
          );
        }
        if (p.type === 'rect') {
          return (
            <rect
              key={idx}
              x={p.x}
              y={p.y}
              width={p.width}
              height={p.height}
              rx={p.rx}
              ry={p.ry}
              fill={fill}
              stroke={stroke}
              strokeWidth={stroke === 'none' ? 0 : sw}
              strokeDasharray={p.strokeDasharray}
              opacity={p.opacity}
            />
          );
        }
        if (p.type === 'polygon') {
          return (
            <polygon
              key={idx}
              points={p.points}
              fill={fill}
              stroke={stroke}
              strokeWidth={stroke === 'none' ? 0 : sw}
              strokeLinejoin={p.strokeLinejoin}
              opacity={p.opacity}
            />
          );
        }
        if (p.type === 'polyline') {
          return (
            <polyline
              key={idx}
              points={p.points}
              fill={fill}
              stroke={stroke}
              strokeWidth={stroke === 'none' ? 0 : sw}
              strokeLinecap={p.strokeLinecap}
              strokeLinejoin={p.strokeLinejoin}
              opacity={p.opacity}
            />
          );
        }
        return (
          <line
            key={idx}
            x1={p.x1}
            y1={p.y1}
            x2={p.x2}
            y2={p.y2}
            stroke={stroke}
            strokeWidth={stroke === 'none' ? 0 : sw}
            strokeDasharray={p.strokeDasharray}
            strokeLinecap={p.strokeLinecap}
            opacity={p.opacity}
          />
        );
      })}
    </svg>
  );
};

const ShapeSvg: React.FC<{ el: SlideShapeElement }> = ({ el }) => {
  const { width: w, height: h, fillColor, strokeColor, strokeWidth, cornerRadius, shape } = el;
  const stroke = strokeWidth > 0 ? strokeColor : 'none';
  const fill = fillColor || 'transparent';

  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${Math.max(1, w)} ${Math.max(1, h)}`}
      preserveAspectRatio="none"
      className="block overflow-visible"
    >
      {shape === 'circle' && (
        <ellipse
          cx={w / 2}
          cy={h / 2}
          rx={Math.max(1, w / 2 - strokeWidth / 2)}
          ry={Math.max(1, h / 2 - strokeWidth / 2)}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      )}
      {(shape === 'rect' || shape === 'rounded-rect' || shape === 'pill') && (
        <rect
          x={strokeWidth / 2}
          y={strokeWidth / 2}
          width={Math.max(1, w - strokeWidth)}
          height={Math.max(1, h - strokeWidth)}
          rx={shape === 'pill' ? Math.min(w, h) / 2 : cornerRadius}
          ry={shape === 'pill' ? Math.min(w, h) / 2 : cornerRadius}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      )}
      {shape === 'triangle' && (
        <polygon
          points={`${w / 2},${strokeWidth} ${w - strokeWidth},${h - strokeWidth} ${strokeWidth},${h - strokeWidth}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      )}
      {shape === 'star' && (
        <polygon
          points={`${w * 0.5},${h * 0.04} ${w * 0.62},${h * 0.36} ${w * 0.97},${h * 0.36} ${w * 0.69},${h * 0.58} ${w * 0.79},${h * 0.94} ${w * 0.5},${h * 0.72} ${w * 0.21},${h * 0.94} ${w * 0.31},${h * 0.58} ${w * 0.03},${h * 0.36} ${w * 0.38},${h * 0.36}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      )}
      {shape === 'arrow' && (
        <polygon
          points={`0,${h * 0.3} ${w * 0.68},${h * 0.3} ${w * 0.68},${h * 0.08} ${w},${h * 0.5} ${w * 0.68},${h * 0.92} ${w * 0.68},${h * 0.7} 0,${h * 0.7}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      )}
      {shape === 'speech-bubble' && (
        <path
          d={`M 16 4 H ${w - 16} Q ${w - 4} 4 ${w - 4} 16 V ${h * 0.76} Q ${w - 4} ${h * 0.86} ${w - 16} ${h * 0.86} H ${w * 0.35} L ${w * 0.2} ${h - 2} L ${w * 0.22} ${h * 0.86} H 16 Q 4 ${h * 0.86} 4 ${h * 0.76} V 16 Q 4 4 16 4 Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      )}
      {(shape === 'line' || shape === 'divider') && (
        <line
          x1={0}
          y1={h / 2}
          x2={w}
          y2={h / 2}
          stroke={fillColor !== 'transparent' ? fillColor : strokeColor}
          strokeWidth={Math.max(2, strokeWidth || 4)}
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

const DEFAULT_PIE_COLORS = ['#072D59', '#FD6E88', '#0F766E', '#D97706', '#2563EB', '#7C3AED'];

const SlideTableNode: React.FC<{
  el: SlideTableElement;
  editing: boolean;
  onUpdateElement?: (patch: Partial<SlideElement>) => void;
}> = ({ el, editing, onUpdateElement }) => {
  const rows = el.rows.length > 0 ? el.rows : [['Cell']];
  const updateCell = (rIdx: number, cIdx: number, val: string) => {
    const nextRows = rows.map((row, r) =>
      r === rIdx ? row.map((cell, c) => (c === cIdx ? val : cell)) : row,
    );
    onUpdateElement?.({ rows: nextRows });
  };

  return (
    <div
      data-testid="slide-table-element"
      className="h-full w-full overflow-hidden rounded-lg border"
      style={{
        borderColor: el.borderColor || '#CBD5E1',
        fontSize: `${el.fontSize || 16}px`,
      }}
    >
      <table className="h-full w-full table-fixed border-collapse">
        <tbody>
          {rows.map((row, rIdx) => {
            const isHeader = el.headerRow && rIdx === 0;
            return (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    style={{
                      backgroundColor: isHeader ? el.headerBgColor : el.cellBgColor,
                      color: isHeader ? el.headerTextColor : el.cellTextColor,
                      borderColor: el.borderColor || '#CBD5E1',
                      fontWeight: isHeader ? 700 : 500,
                    }}
                    className="border px-2.5 py-1.5 align-middle"
                  >
                    {editing ? (
                      <input
                        type="text"
                        data-testid={`slide-table-cell-${rIdx}-${cIdx}`}
                        value={cell}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                        className="w-full bg-transparent text-inherit outline-none"
                      />
                    ) : (
                      <span className="block truncate">{cell}</span>
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const SlideChartNode: React.FC<{ el: SlideChartElement }> = ({ el }) => {
  const data = el.data ?? [];
  const maxVal = Math.max(1, ...data.map((d) => Math.max(0, d.value)));
  const vw = 440;
  const vh = 230;
  const padX = 28;
  const padY = 24;
  const plotW = vw - padX * 2;
  const plotH = vh - padY * 2;

  return (
    <div
      data-testid="slide-chart-element"
      data-chart-kind={el.chartKind}
      className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white p-4 text-[#072D59] shadow-sm"
    >
      <div className="mb-1 truncate text-base font-extrabold">{el.title || 'Chart'}</div>
      <div className="min-h-0 flex-1">
        <svg viewBox={`0 0 ${vw} ${vh}`} className="h-full w-full overflow-visible">
          {el.chartKind === 'pie' &&
            (() => {
              const total = Math.max(1, data.reduce((s, d) => s + Math.max(0, d.value), 0));
              const cx = vw / 2;
              const cy = vh / 2;
              const r = 86;
              let start = -Math.PI / 2;
              return data.map((d, idx) => {
                const slice = (Math.max(0, d.value) / total) * Math.PI * 2;
                const end = start + slice;
                const x1 = cx + r * Math.cos(start);
                const y1 = cy + r * Math.sin(start);
                const x2 = cx + r * Math.cos(end);
                const y2 = cy + r * Math.sin(end);
                const largeArc = slice > Math.PI ? 1 : 0;
                const pathD =
                  slice >= Math.PI * 1.999
                    ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.1} ${cy - r} Z`
                    : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
                start = end;
                return (
                  <path
                    key={idx}
                    d={pathD}
                    fill={d.color || DEFAULT_PIE_COLORS[idx % DEFAULT_PIE_COLORS.length]}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  />
                );
              });
            })()}

          {el.chartKind === 'line' &&
            (() => {
              const pts = data.map((d, idx) => {
                const px = padX + (plotW * (idx + 0.5)) / Math.max(1, data.length);
                const py = padY + plotH - (Math.max(0, d.value) / maxVal) * (plotH - 18);
                return { px, py, d };
              });
              const poly = pts.map((p) => `${p.px},${p.py}`).join(' ');
              return (
                <>
                  <line x1={padX} y1={padY + plotH} x2={padX + plotW} y2={padY + plotH} stroke="#CBD5E1" strokeWidth={2} />
                  <polyline fill="none" stroke="#FD6E88" strokeWidth={4} strokeLinejoin="round" points={poly} />
                  {pts.map((p, idx) => (
                    <g key={idx}>
                      <circle cx={p.px} cy={p.py} r={6} fill={p.d.color || '#072D59'} stroke="#FFFFFF" strokeWidth={2} />
                      <text x={p.px} y={padY + plotH + 18} textAnchor="middle" fontSize="13" fontWeight="600" fill="#475569">
                        {p.d.label}
                      </text>
                      {el.showValues !== false && (
                        <text x={p.px} y={p.py - 12} textAnchor="middle" fontSize="12" fontWeight="700" fill="#072D59">
                          {p.d.value}
                        </text>
                      )}
                    </g>
                  ))}
                </>
              );
            })()}

          {el.chartKind === 'bar' &&
            data.map((d, idx) => {
              const slotW = plotW / Math.max(1, data.length);
              const bw = Math.max(20, slotW * 0.54);
              const bh = (Math.max(0, d.value) / maxVal) * (plotH - 18);
              const bx = padX + idx * slotW + (slotW - bw) / 2;
              const by = padY + plotH - bh;
              return (
                <g key={idx}>
                  <rect
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    rx={6}
                    fill={d.color || DEFAULT_PIE_COLORS[idx % DEFAULT_PIE_COLORS.length]}
                  />
                  <text x={bx + bw / 2} y={padY + plotH + 18} textAnchor="middle" fontSize="13" fontWeight="600" fill="#475569">
                    {d.label}
                  </text>
                  {el.showValues !== false && (
                    <text x={bx + bw / 2} y={Math.max(12, by - 8)} textAnchor="middle" fontSize="12" fontWeight="700" fill="#072D59">
                      {d.value}
                    </text>
                  )}
                </g>
              );
            })}
        </svg>
      </div>
      {el.showLegend !== false && data.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-2 text-[11px] font-semibold text-[#475569]">
          {data.map((d, idx) => (
            <span key={idx} className="inline-flex items-center gap-1">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: d.color || DEFAULT_PIE_COLORS[idx % DEFAULT_PIE_COLORS.length] }}
              />
              <span>{d.label}: {d.value}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

export const SlideElementNode: React.FC<SlideElementNodeProps> = ({
  element,
  editing = false,
  onChangeText,
  onUpdateElement,
  onFinishEdit,
}) => {
  if (element.kind === 'table') {
    return <SlideTableNode el={element} editing={editing} onUpdateElement={onUpdateElement} />;
  }

  if (element.kind === 'chart') {
    return <SlideChartNode el={element} />;
  }
  if (element.kind === 'shape') {
    return (
      <div
        className="h-full w-full"
        style={{
          filter: element.shadow ? 'drop-shadow(0 12px 24px rgba(7,45,89,0.16))' : undefined,
        }}
      >
        <ShapeSvg el={element} />
      </div>
    );
  }

  if (element.kind === 'graphic') {
    const graphic = element as SlideGraphicElement;
    return (
      <div
        data-testid={`slide-graphic-${graphic.presetId}`}
        className="h-full w-full"
        style={{
          filter: graphic.shadow ? 'drop-shadow(0 12px 24px rgba(7,45,89,0.18))' : undefined,
        }}
      >
        <GraphicElementSvg
          presetId={graphic.presetId}
          viewBox={graphic.viewBox}
          fillColor={graphic.fillColor}
          strokeColor={graphic.strokeColor}
          strokeWidth={graphic.strokeWidth}
          accentColor={graphic.accentColor}
        />
      </div>
    );
  }

  if (element.kind === 'image') {
    const transformParts: string[] = [];
    if (element.flipX) transformParts.push('scaleX(-1)');
    if (element.flipY) transformParts.push('scaleY(-1)');
    return (
      <img
        src={element.dataUrl}
        alt=""
        draggable={false}
        style={{
          width: '100%',
          height: '100%',
          objectFit: element.objectFit,
          borderRadius: `${element.borderRadius}px`,
          transform: transformParts.length > 0 ? transformParts.join(' ') : undefined,
          boxShadow: element.shadow ? '0 14px 32px rgba(7, 45, 89, 0.18)' : undefined,
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        fontFamily: element.fontFamily,
        fontSize: `${element.fontSize}px`,
        fontWeight: element.bold ? 700 : 400,
        fontStyle: element.italic ? 'italic' : 'normal',
        textDecoration:
          [element.underline ? 'underline' : '', element.strikethrough ? 'line-through' : '']
            .filter(Boolean)
            .join(' ') || undefined,
        color: element.color,
        backgroundColor: element.backgroundColor || 'transparent',
        textAlign: element.align,
        lineHeight: element.lineHeight,
        padding: `${element.padding}px`,
        borderRadius: element.borderRadius ? `${element.borderRadius}px` : undefined,
        letterSpacing: element.letterSpacing ? `${element.letterSpacing}em` : undefined,
        textTransform: element.uppercase ? 'uppercase' : undefined,
      }}
      className="h-full w-full overflow-hidden whitespace-pre-wrap break-words"
    >
      {editing ? (
        <textarea
          autoFocus
          data-testid={`slide-text-editor-${element.id}`}
          value={element.text}
          onChange={(e) => onChangeText?.(e.target.value)}
          onBlur={onFinishEdit}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
              onFinishEdit?.();
            }
          }}
          style={{
            fontFamily: 'inherit',
            fontSize: 'inherit',
            fontWeight: 'inherit',
            fontStyle: 'inherit',
            color: 'inherit',
            textAlign: 'inherit',
            lineHeight: 'inherit',
          }}
          className="h-full w-full resize-none border-0 bg-transparent outline-none"
        />
      ) : (
        element.text
      )}
    </div>
  );
};
