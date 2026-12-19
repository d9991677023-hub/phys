import type {
  ConceptCardData,
  ConceptIllustration as ConceptIllustrationData,
  SymbolDef,
} from '../schema/lessonSchema';
import { FormulaBlock } from './FormulaBlock';

interface ConceptCardProps {
  card: ConceptCardData;
  symbols: Record<string, SymbolDef>;
}

function ConceptIllustration({
  illustration,
  symbols,
}: {
  illustration: ConceptIllustrationData;
  symbols: Record<string, SymbolDef>;
}) {
  const colorF = symbols.F?.color ?? '#38bdf8';
  const colorM = symbols.m?.color ?? '#fbbf24';
  const colorA = symbols.a?.color ?? '#34d399';
  const colorS = symbols.s?.color ?? '#38bdf8';
  const colorV = symbols.v?.color ?? '#a78bfa';
  const colorT = symbols.t?.color ?? '#fbbf24';
  const colorDr = symbols.dr?.color ?? '#34d399';

  const renderGraphic = () => {
    if (illustration.kind === 'svg_file' && illustration.src) {
      return (
        <img
          src={illustration.src}
          alt={illustration.alt}
          className="mx-auto max-h-44 w-full object-contain"
        />
      );
    }

    if (illustration.kind === 'force_vectors') {
      return (
        <svg
          role="img"
          aria-label={illustration.alt}
          viewBox="0 0 320 130"
          className="h-auto w-full"
        >
          <defs>
            <marker
              id="arrow-force"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="4"
              orient="auto"
            >
              <path d="M0,1 L7,4 L0,7 Z" fill={colorF} />
            </marker>
            <marker
              id="arrow-accel"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="4"
              orient="auto"
            >
              <path d="M0,1 L7,4 L0,7 Z" fill={colorA} />
            </marker>
          </defs>

          <line
            x1="16"
            y1="96"
            x2="304"
            y2="96"
            stroke="#334155"
            strokeWidth="2"
            strokeLinecap="round"
          />

          <rect
            x="84"
            y="46"
            width="86"
            height="38"
            rx="10"
            fill="#1e293b"
            stroke={colorM}
            strokeWidth="2.5"
          />
          <text
            x="127"
            y="71"
            textAnchor="middle"
            fill={colorM}
            fontSize="18"
            fontWeight="700"
          >
            m
          </text>
          <circle cx="104" cy="89" r="7" fill="#0f172a" stroke="#94a3b8" strokeWidth="2.5" />
          <circle cx="150" cy="89" r="7" fill="#0f172a" stroke="#94a3b8" strokeWidth="2.5" />

          <line
            x1="176"
            y1="65"
            x2="262"
            y2="65"
            stroke={colorF}
            strokeWidth="3.5"
            strokeLinecap="round"
            markerEnd="url(#arrow-force)"
          />
          <text x="220" y="54" textAnchor="middle" fill={colorF} fontSize="15" fontWeight="700">
            F
          </text>

          <line
            x1="176"
            y1="26"
            x2="236"
            y2="26"
            stroke={colorA}
            strokeWidth="3"
            strokeDasharray="6 4"
            strokeLinecap="round"
            markerEnd="url(#arrow-accel)"
          />
          <text x="206" y="18" textAnchor="middle" fill={colorA} fontSize="14" fontWeight="700">
            a
          </text>
        </svg>
      );
    }

    if (illustration.kind === 'mass_inertia') {
      return (
        <svg
          role="img"
          aria-label={illustration.alt}
          viewBox="0 0 320 144"
          className="h-auto w-full"
        >
          <defs>
            <marker
              id="arrow-inertia-f"
              markerWidth="7"
              markerHeight="7"
              refX="5"
              refY="3.5"
              orient="auto"
            >
              <path d="M0,1 L6,3.5 L0,6 Z" fill={colorF} />
            </marker>
            <marker
              id="arrow-inertia-a"
              markerWidth="7"
              markerHeight="7"
              refX="5"
              refY="3.5"
              orient="auto"
            >
              <path d="M0,1 L6,3.5 L0,6 Z" fill={colorA} />
            </marker>
          </defs>

          <rect
            x="24"
            y="24"
            width="48"
            height="34"
            rx="8"
            fill="#1e293b"
            stroke={colorM}
            strokeWidth="2"
          />
          <text x="48" y="46" textAnchor="middle" fill={colorM} fontSize="14" fontWeight="700">
            m
          </text>
          <line
            x1="78"
            y1="41"
            x2="152"
            y2="41"
            stroke={colorF}
            strokeWidth="3"
            markerEnd="url(#arrow-inertia-f)"
          />
          <text x="115" y="33" textAnchor="middle" fill={colorF} fontSize="12" fontWeight="700">
            F
          </text>
          <line
            x1="176"
            y1="41"
            x2="286"
            y2="41"
            stroke={colorA}
            strokeWidth="3"
            strokeDasharray="5 4"
            markerEnd="url(#arrow-inertia-a)"
          />
          <text x="232" y="32" textAnchor="middle" fill={colorA} fontSize="12" fontWeight="700">
            большое a
          </text>

          <line x1="20" y1="72" x2="300" y2="72" stroke="#1e293b" strokeWidth="1.5" />

          <rect
            x="16"
            y="88"
            width="76"
            height="42"
            rx="8"
            fill="#1e293b"
            stroke={colorM}
            strokeWidth="2.5"
          />
          <text x="54" y="114" textAnchor="middle" fill={colorM} fontSize="15" fontWeight="700">
            2m
          </text>
          <line
            x1="98"
            y1="109"
            x2="172"
            y2="109"
            stroke={colorF}
            strokeWidth="3"
            markerEnd="url(#arrow-inertia-f)"
          />
          <text x="135" y="101" textAnchor="middle" fill={colorF} fontSize="12" fontWeight="700">
            F
          </text>
          <line
            x1="196"
            y1="109"
            x2="250"
            y2="109"
            stroke={colorA}
            strokeWidth="3"
            strokeDasharray="5 4"
            markerEnd="url(#arrow-inertia-a)"
          />
          <text x="224" y="100" textAnchor="middle" fill={colorA} fontSize="12" fontWeight="700">
            a / 2
          </text>
        </svg>
      );
    }

    if (illustration.kind === 'path_vs_displacement') {
      return (
        <svg
          role="img"
          aria-label={illustration.alt}
          viewBox="0 0 320 148"
          className="h-auto w-full"
        >
          <defs>
            <marker
              id="arrow-displacement"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="4"
              orient="auto"
            >
              <path d="M0,1 L7,4 L0,7 Z" fill={colorDr} />
            </marker>
          </defs>

          {/* Curved trajectory = Path s */}
          <path
            d="M 46 106 C 92 18, 178 20, 212 80 C 230 112, 250 110, 272 56"
            fill="none"
            stroke={colorS}
            strokeWidth="3.5"
            strokeDasharray="7 5"
            strokeLinecap="round"
          />

          {/* Straight vector = Displacement dr */}
          <line
            x1="46"
            y1="106"
            x2="266"
            y2="58"
            stroke={colorDr}
            strokeWidth="3.5"
            strokeLinecap="round"
            markerEnd="url(#arrow-displacement)"
          />

          {/* Points A and B */}
          <circle cx="46" cy="106" r="6" fill="#0f172a" stroke="#f8fafc" strokeWidth="2.5" />
          <text x="36" y="128" textAnchor="middle" fill="#f8fafc" fontSize="13" fontWeight="700">
            A
          </text>
          <circle cx="272" cy="56" r="6" fill="#0f172a" stroke="#f8fafc" strokeWidth="2.5" />
          <text x="284" y="52" textAnchor="start" fill="#f8fafc" fontSize="13" fontWeight="700">
            B
          </text>

          <text x="128" y="34" textAnchor="middle" fill={colorS} fontSize="12" fontWeight="700">
            Путь s (длина кривой)
          </text>
          <text x="168" y="110" textAnchor="middle" fill={colorDr} fontSize="12" fontWeight="700">
            Перемещение Δr⃗
          </text>
        </svg>
      );
    }

    return (
      <svg
        role="img"
        aria-label={illustration.alt}
        viewBox="0 0 320 150"
        className="h-auto w-full"
      >
        <defs>
          <marker
            id="arrow-axis"
            markerWidth="7"
            markerHeight="7"
            refX="5"
            refY="3.5"
            orient="auto"
          >
            <path d="M0,1 L6,3.5 L0,6 Z" fill="#64748b" />
          </marker>
        </defs>

        <line x1="48" y1="122" x2="292" y2="122" stroke="#64748b" strokeWidth="2" markerEnd="url(#arrow-axis)" />
        <line x1="48" y1="122" x2="48" y2="18" stroke="#64748b" strokeWidth="2" markerEnd="url(#arrow-axis)" />

        <line x1="120" y1="122" x2="120" y2="90" stroke="#334155" strokeWidth="1.5" strokeDasharray="4 4" />
        <line x1="192" y1="122" x2="192" y2="58" stroke="#334155" strokeWidth="1.5" strokeDasharray="4 4" />
        <line x1="264" y1="122" x2="264" y2="26" stroke="#334155" strokeWidth="1.5" strokeDasharray="4 4" />

        <line
          x1="48"
          y1="122"
          x2="268"
          y2="24"
          stroke={colorS}
          strokeWidth="3.5"
          strokeLinecap="round"
        />

        <circle cx="120" cy="90" r="4" fill={colorS} />
        <circle cx="192" cy="58" r="4" fill={colorS} />
        <circle cx="264" cy="26" r="4" fill={colorS} />

        <text x="34" y="24" fill={colorS} fontSize="14" fontWeight="700">
          s
        </text>
        <text x="294" y="138" fill={colorT} fontSize="14" fontWeight="700">
          t
        </text>
        <text x="150" y="54" fill={colorV} fontSize="12" fontWeight="700">
          наклон = v
        </text>
      </svg>
    );
  };

  return (
    <figure className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3">
      {renderGraphic()}
      {illustration.caption ? (
        <figcaption className="mt-2 text-center text-xs text-slate-400">
          {illustration.caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

export function ConceptCard({ card, symbols }: ConceptCardProps) {
  const paragraphs = card.body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <article className="flex flex-col gap-4 rounded-3xl border border-slate-800 bg-slate-900/75 p-5 shadow-lg">
      <div className="flex items-center gap-2">
        <span className="rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-sky-300 uppercase">
          Концепция
        </span>
      </div>

      <h2 className="text-xl font-semibold leading-snug text-white">
        {card.title}
      </h2>

      {card.illustration ? (
        <ConceptIllustration illustration={card.illustration} symbols={symbols} />
      ) : null}

      <div className="space-y-3 text-sm leading-relaxed text-slate-200">
        {paragraphs.map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>

      {card.formula ? (
        <FormulaBlock
          latex={card.formula}
          symbols={symbols}
          caption={card.formulaCaption}
        />
      ) : null}

      {card.callout ? (
        <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-100">
          <span className="font-semibold text-amber-300">Запомни: </span>
          {card.callout}
        </div>
      ) : null}
    </article>
  );
}
