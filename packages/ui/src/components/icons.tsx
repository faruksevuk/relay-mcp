import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function I({ size = 16, children, ...rest }: P & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconBolt = (p: P) => (
  <I {...p} fill="currentColor" stroke="none">
    <path d="M13.2 2.2 4.6 13h5.2l-1 8.8L17.4 11h-5.2l1-8.8Z" />
  </I>
);
export const IconPlus = (p: P) => (
  <I {...p}><path d="M12 5v14M5 12h14" /></I>
);
export const IconPencil = (p: P) => (
  <I {...p}><path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></I>
);
export const IconTrash = (p: P) => (
  <I {...p}><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6" /></I>
);
export const IconCheck = (p: P) => (
  <I {...p}><path d="m4 12.5 5 5L20 6.5" /></I>
);
export const IconX = (p: P) => (
  <I {...p}><path d="M6 6l12 12M18 6 6 18" /></I>
);
export const IconChevronRight = (p: P) => (
  <I {...p}><path d="m9 5 7 7-7 7" /></I>
);
export const IconArrowRight = (p: P) => (
  <I {...p}><path d="M4 12h16m-6-6 6 6-6 6" /></I>
);
export const IconInbox = (p: P) => (
  <I {...p}><path d="M3 13h4l2 3h6l2-3h4" /><path d="M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" /></I>
);
export const IconSparkle = (p: P) => (
  <I {...p}><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" /><path d="M19 15l.9 2.4L22 18.3l-2.1.9L19 21.5l-.9-2.3-2.1-.9 2.1-.9L19 15Z" /></I>
);
export const IconRocket = (p: P) => (
  <I {...p}><path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2 0-2.8a2 2 0 0 0-3 .8Z" /><path d="M12 15l-3-3a12 12 0 0 1 4-7c1.7-1.6 4.5-2.8 7-3-.2 2.5-1.4 5.3-3 7a12 12 0 0 1-7 4" /><path d="M9 12H5.5L3 9.5A13 13 0 0 1 9 7M12 15v3.5L14.5 21a13 13 0 0 0 2.5-6V15" /></I>
);
export const IconCheckCircle = (p: P) => (
  <I {...p}><circle cx="12" cy="12" r="9" /><path d="m8.5 12.2 2.3 2.3 4.7-5" /></I>
);
export const IconFolder = (p: P) => (
  <I {...p}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" /></I>
);
export const IconGear = (p: P) => (
  <I {...p}><circle cx="12" cy="12" r="3.2" /><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.1-1.55 1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.1 1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.01a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.01a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z" /></I>
);
export const IconClock = (p: P) => (
  <I {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.2 1.8" /></I>
);
export const IconPaperclip = (p: P) => (
  <I {...p}><path d="m21 11.5-8.5 8.5a5.66 5.66 0 0 1-8-8L13 3.5a3.77 3.77 0 0 1 5.33 5.33L10 17.33a1.89 1.89 0 0 1-2.67-2.67L15 7" /></I>
);
export const IconExternal = (p: P) => (
  <I {...p}><path d="M15 3h6v6M21 3l-9 9" /><path d="M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" /></I>
);
export const IconSearch = (p: P) => (
  <I {...p}><circle cx="11" cy="11" r="7" /><path d="m20.5 20.5-4.6-4.6" /></I>
);
export const IconSun = (p: P) => (
  <I {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></I>
);
export const IconMoon = (p: P) => (
  <I {...p}><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z" /></I>
);
export const IconAlert = (p: P) => (
  <I {...p}><path d="M10.3 3.9 1.9 18a2 2 0 0 0 1.7 3h16.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4m0 4h.01" /></I>
);
export const IconInfo = (p: P) => (
  <I {...p}><circle cx="12" cy="12" r="9" /><path d="M12 8h.01M11 12h1v5h1" /></I>
);
export const IconCopy = (p: P) => (
  <I {...p}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></I>
);
export const IconUser = (p: P) => (
  <I {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" /></I>
);
export const IconLogout = (p: P) => (
  <I {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></I>
);
export const IconGlobe = (p: P) => (
  <I {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z" /></I>
);
export const IconRefresh = (p: P) => (
  <I {...p}><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" /></I>
);
export const IconKey = (p: P) => (
  <I {...p}><circle cx="8" cy="15" r="4" /><path d="m10.8 12.2 8.7-8.7M18 5l3 3M15 8l2.5 2.5" /></I>
);
export const IconBook = (p: P) => (
  <I {...p}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></I>
);
export const IconHome = (p: P) => (
  <I {...p}><path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9Z" /><path d="M9 21v-8h6v8" /></I>
);
export const IconDownload = (p: P) => (
  <I {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></I>
);
