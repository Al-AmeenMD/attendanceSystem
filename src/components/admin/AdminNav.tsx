'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ClipboardList,
  History,
  QrCode,
  SlidersHorizontal,
  Users,
} from 'lucide-react';

const NAV_ITEMS = [
  { href: '/admin', label: 'Attendance', icon: ClipboardList, exact: true },
  { href: '/admin/staff', label: 'Directory', icon: Users, exact: false },
  { href: '/admin/qr', label: 'Wall Poster', icon: QrCode, exact: false },
  { href: '/admin/settings', label: 'Security', icon: SlidersHorizontal, exact: false },
  { href: '/admin/audit', label: 'Audit Log', icon: History, exact: false },
];

export function AdminSidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="space-y-0.5">
      {NAV_ITEMS.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname.startsWith(item.href);
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
              active
                ? 'bg-[#141413] text-[#FAF9F6]'
                : 'text-[#5C5A54] hover:bg-[#EFECE6] hover:text-[#141413]'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminMobileNav() {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 overflow-x-auto border-t border-[#E6E3DC] px-4 py-2 lg:hidden">
      {NAV_ITEMS.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname.startsWith(item.href);
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              active
                ? 'bg-[#141413] text-[#FAF9F6]'
                : 'text-[#5C5A54] hover:bg-[#EFECE6] hover:text-[#141413]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
