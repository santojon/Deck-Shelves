type IconProps = { size?: number; style?: React.CSSProperties };

const baseProps = (size: number, style?: React.CSSProperties): React.SVGProps<SVGSVGElement> => ({
  xmlns: "http://www.w3.org/2000/svg",
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  style: { flexShrink: 0, verticalAlign: "middle", ...style },
});

export function BookmarkIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...baseProps(size, style)}>
      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
    </svg>
  );
}

export function SideNavIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...baseProps(size, style)}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="9" y1="4" x2="9" y2="20" />
      <line x1="5.4" y1="8" x2="6.6" y2="8" />
      <line x1="5.4" y1="12" x2="6.6" y2="12" />
      <line x1="5.4" y1="16" x2="6.6" y2="16" />
    </svg>
  );
}

export function StackIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...baseProps(size, style)}>
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  );
}

export function WandIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...baseProps(size, style)}>
      <path d="M5 3v4" />
      <path d="M3 5h4" />
      <path d="M19 17v4" />
      <path d="M17 19h4" />
      <path d="M14 6l4 4-10 10-4-4z" />
    </svg>
  );
}

type ColoredIconProps = IconProps & { color?: string };

export function CheckIcon({ size = 14, style, color = "#4caf50" }: ColoredIconProps) {
  return (
    <svg
      {...baseProps(size, { marginRight: 3, ...style })}
      stroke={color}
      strokeWidth={2.5}
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export function ChevronLeftIcon({ size = 22, style }: IconProps) {
  return (
    <svg {...baseProps(size, style)} strokeWidth={2.5}>
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

export function PuzzleIcon({ size = 14, style }: IconProps) {
  return (
    <svg {...baseProps(size, style)} strokeWidth={2}>
      <path d="M19.5 14.5c-1 0-2 .5-2 1.5s1 1.5 2 1.5c.5 0 1-.5 1-1V9c0-.5-.5-1-1-1h-4.5c0-1-.5-2-1.5-2s-1.5 1-1.5 2H7c-.5 0-1 .5-1 1v3.5c-1 0-2 .5-2 1.5s1 1.5 2 1.5V19c0 .5.5 1 1 1h4.5c0 1 .5 2 1.5 2s1.5-1 1.5-2H19c.5 0 1-.5 1-1v-4.5z" />
    </svg>
  );
}

export function DownloadIcon({ size = 14, style }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, ...style }}>
      <path d="M12 3v12m0 0l-5-5m5 5l5-5" />
      <path d="M4 17v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
    </svg>
  );
}

export function BanIcon({ size = 14, style }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, ...style }}>
      <circle cx="12" cy="12" r="9" />
      <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
    </svg>
  );
}

export function DeckShelvesLogo({ size = 40 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" style={{ flexShrink: 0 }}>
      <g transform="translate(-340.6,-224.7) scale(0.76)" stroke="#000000" strokeWidth="2" strokeLinejoin="round">
        <rect x="550" y="460" width="80" height="285" rx="8" ry="8" fill="#0080FF" />
        <rect x="551" y="500" width="79" height="25" fill="#0044B0" stroke="none" />
        <rect x="645" y="500" width="75" height="245" rx="8" ry="8" fill="#0080FF" />
        <rect x="646" y="535" width="73" height="25" fill="#0044B0" stroke="none" />
        <rect x="740" y="530" width="75" height="215" rx="8" ry="8" fill="#FFFFFF" />
        <rect x="741" y="570" width="73" height="25" fill="#D2D2D2" stroke="none" />
        <rect x="840" y="470" width="75" height="275" rx="8" ry="8" fill="#FFFFFF" />
        <rect x="841" y="505" width="73" height="25" fill="#D2D2D2" stroke="none" />
        <g transform="rotate(-15)">
          <rect x="750" y="750" width="60" height="225" rx="8" ry="8" fill="#0080FF" />
          <rect x="751" y="785" width="58" height="25" fill="#0044B0" stroke="none" />
        </g>
        <rect x="500" y="750" width="570" height="25" rx="8" ry="8" fill="#FFFFFF" />
        <rect x="530" y="780" width="25" height="25" rx="8" ry="8" fill="#FFFFFF" />
        <rect x="1020" y="780" width="25" height="25" rx="8" ry="8" fill="#FFFFFF" />
      </g>
    </svg>
  );
}
