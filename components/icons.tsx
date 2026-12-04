// The site's icons: small inline SVGs (no icon font or library to download).

import type { SVGProps } from 'react';

function Icon({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

type Props = SVGProps<SVGSVGElement>;

export const HomeIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M3 11l9-8 9 8" />
    <path d="M5 10v10h5v-6h4v6h5V10" />
  </Icon>
);
export const BrowseIcon = (p: Props) => (
  <Icon {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="M21 21l-4.3-4.3" />
  </Icon>
);
export const ListIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M6 4h12v17l-6-4-6 4z" />
  </Icon>
);
export const FriendsIcon = (p: Props) => (
  <Icon {...p}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5" />
    <path d="M16 4.800a3.5 3.5 0 010 6.400M18.5 14.800c1.7.8 2.8 2.6 3 5.2" />
  </Icon>
);
export const PartyIcon = (p: Props) => (
  <Icon {...p}>
    <rect x="2.5" y="5" width="19" height="12" rx="2" />
    <path d="M10 8.500v5l4.5-2.500z" fill="currentColor" stroke="none" />
    <path d="M8 21h8" />
  </Icon>
);
export const PlayIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M7 4.500v15l13-7.500z" fill="currentColor" stroke="none" />
  </Icon>
);
export const PlusIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);
export const CheckIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M5 12.500l4.5 4.500L19 7.5" />
  </Icon>
);
export const StarIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M12 3.500l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.900L3.5 9.700l5.9-.800z" />
  </Icon>
);
export const ThumbUpIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M7 11v9H4v-9zM7 11l4-7c1.5 0 2.5 1 2.5 2.500V10h4.700c1.2 0 2 1.1 1.8 2.200l-1.3 6.200c-.2.9-1 1.6-1.9 1.600H7" />
  </Icon>
);
export const ChevronRightIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M9 5l7 7-7 7" />
  </Icon>
);
export const ArrowLeftIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Icon>
);
export const DownloadIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M12 4v11M7 10.500l5 5 5-5M5 20h14" />
  </Icon>
);
export const UploadIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M12 16V5M7 9.500l5-5 5 5M5 20h14" />
  </Icon>
);
export const UsersCogIcon = (p: Props) => (
  <Icon {...p}>
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 20c.7-3.500 3.500-5.500 7-5.500s6.300 2 7 5.500" />
  </Icon>
);
export const ShieldIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M12 3l7.500 3v5.500c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V6z" />
    <path d="M9 12l2.200 2.200L15.200 10" />
  </Icon>
);
export const SettingsIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="8" cy="17" r="2" />
  </Icon>
);
export const MenuIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Icon>
);
export const CommentIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M20 12a8 8 0 01-11.800 7L4 20l1.200-3.800A8 8 0 1120 12z" />
  </Icon>
);
export const CloseIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);
export const NewsIcon = (p: Props) => (
  <Icon {...p}>
    <path d="M12 3.500l1.800 4.700 4.700 1.800-4.700 1.800L12 16.500l-1.800-4.700L5.500 10l4.700-1.800z" />
    <path d="M18.500 15.500v4M16.500 17.500h4" />
  </Icon>
);
export const ClockIcon = (p: Props) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="8.500" />
    <path d="M12 7.500V12l3 2" />
  </Icon>
);
