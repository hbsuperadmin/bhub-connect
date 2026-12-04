'use client';

import React, { useState, useMemo, useEffect } from 'react';

export interface BellNotificationItem {
  id: string;
  title: string;
  subtitle: string;
  badgeText?: string;
  onSelect?: () => void;
}

interface NotificationBellProps {
  roleScope: 'admin' | 'agent' | 'field';
  items: BellNotificationItem[];
  storageKey?: string;
  panelTitle?: string;
  emptyText?: string;
}

export default function NotificationBell({
  roleScope,
  items,
  storageKey,
  panelTitle,
  emptyText = 'ยังไม่มีรายการแจ้งเตือนใหม่ในขณะนี้',
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);

  const resolvedStorageKey =
    storageKey || `bhub_bell_read_${roleScope}`;

  const resolvedTitle =
    panelTitle ||
    (roleScope === 'admin'
      ? '🔔 แจ้งเตือนฝั่งธุรการ / แอดมิน'
      : roleScope === 'agent'
      ? '🔔 แจ้งเตือนงานใหม่ของ AG'
      : '🔔 แจ้งเตือนคิวใหม่ภาคสนาม');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(resolvedStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setReadIds(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, [resolvedStorageKey]);

  const unreadItems = useMemo(
    () => items.filter((item) => !readIds.includes(item.id)),
    [items, readIds]
  );

  const unreadCount = unreadItems.length;

  function persistReadIds(nextIds: string[]) {
    setReadIds(nextIds);
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(resolvedStorageKey, JSON.stringify(nextIds));
    } catch {
      // ignore storage errors
    }
  }

  function markAsRead(id: string) {
    if (readIds.includes(id)) return;
    persistReadIds([...readIds, id]);
  }

  function markAllAsRead() {
    const allIds = Array.from(new Set([...readIds, ...items.map((i) => i.id)]));
    persistReadIds(allIds);
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={resolvedTitle}
        title={resolvedTitle}
        className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 transition cursor-pointer"
      >
        <span className="text-lg leading-none">🔔</span>
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-extrabold flex items-center justify-center border-2 border-[#0B2545] shadow-xs">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 z-50 overflow-hidden">
          <div className="bg-[#0B2545] text-white px-4 py-3 flex items-center justify-between border-b-2 border-[#E89D25]">
            <span className="text-xs sm:text-sm font-extrabold">
              {resolvedTitle} ({unreadCount})
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-[11px] font-bold text-[#F5B041] hover:underline cursor-pointer"
              >
                อ่านทั้งหมด
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {emptyText}
              </div>
            ) : (
              items.map((item) => {
                const isUnread = !readIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      markAsRead(item.id);
                      setOpen(false);
                      item.onSelect?.();
                    }}
                    className={`w-full text-left p-3.5 hover:bg-sky-50 transition cursor-pointer space-y-1 ${
                      isUnread ? 'bg-amber-50/70' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#0B2545] truncate">
                        {item.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          isUnread
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {item.badgeText || (isUnread ? 'ใหม่' : 'อ่านแล้ว')}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 line-clamp-2">
                      {item.subtitle}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
