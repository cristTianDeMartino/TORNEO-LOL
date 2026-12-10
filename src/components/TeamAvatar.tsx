"use client";

import { useEffect, useState } from "react";

export type TeamAvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

export interface TeamAvatarProps {
  name: string;
  tag?: string | null;
  logoUrl?: string | null;
  size?: TeamAvatarSize;
  className?: string;
}

const SIZE_CLASSES: Record<TeamAvatarSize, string> = {
  xs: "h-6 w-6 rounded-md text-[9px]",
  sm: "h-8 w-8 rounded-lg text-[10px]",
  md: "h-10 w-10 rounded-xl text-xs",
  lg: "h-12 w-12 rounded-xl text-sm",
  xl: "h-24 w-24 rounded-2xl text-2xl",
};

const FALLBACK_PALETTES = [
  "from-amber-500/30 via-amber-600/20 to-slate-900 text-amber-200 border-amber-500/40",
  "from-sky-500/30 via-cyan-600/20 to-slate-900 text-sky-200 border-sky-500/40",
  "from-emerald-500/30 via-teal-600/20 to-slate-900 text-emerald-200 border-emerald-500/40",
  "from-violet-500/30 via-indigo-600/20 to-slate-900 text-violet-200 border-violet-500/40",
  "from-rose-500/30 via-red-600/20 to-slate-900 text-rose-200 border-rose-500/40",
  "from-cyan-500/30 via-blue-600/20 to-slate-900 text-cyan-200 border-cyan-500/40",
  "from-fuchsia-500/30 via-purple-600/20 to-slate-900 text-fuchsia-200 border-fuchsia-500/40",
  "from-orange-500/30 via-amber-600/20 to-slate-900 text-orange-200 border-orange-500/40",
] as const;

function hashTeamName(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function getTeamBadgeLabel(name: string, tag?: string | null): string {
  const cleanTag = tag?.trim();
  if (cleanTag) {
    return cleanTag.slice(0, 3).toUpperCase();
  }

  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);

  if (words.length === 0) {
    return "EQ";
  }

  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }

  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
}

export function TeamAvatar({
  name,
  tag,
  logoUrl,
  size = "sm",
  className = "",
}: TeamAvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [logoUrl]);

  const normalizedUrl = logoUrl?.trim() || null;
  const showImage = Boolean(normalizedUrl) && !imgError;
  const sizeClass = SIZE_CLASSES[size];

  if (showImage && normalizedUrl) {
    return (
      <span
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border border-slate-700/80 bg-slate-900 shadow-inner shadow-black/40 ring-1 ring-white/5 ${sizeClass} ${className}`}
        title={name}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={normalizedUrl}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  const palette =
    FALLBACK_PALETTES[hashTeamName(name || "team") % FALLBACK_PALETTES.length];
  const label = getTeamBadgeLabel(name, tag);

  return (
    <span
      className={`relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden border bg-gradient-to-br font-mono font-bold tracking-tight shadow-inner shadow-black/40 ring-1 ring-white/5 ${palette} ${sizeClass} ${className}`}
      title={name}
      aria-label={name}
    >
      <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/10 to-transparent" />
      <span className="relative z-10 leading-none">{label}</span>
    </span>
  );
}

export default TeamAvatar;
