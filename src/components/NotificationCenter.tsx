import React, { useEffect, useState } from 'react';
import { Activity, Bell, CheckCheck, Megaphone, Wifi, X } from 'lucide-react';
import type { NotificationItem } from '../shared/types';
import { formatDate } from './PlatformIcon';

interface NotificationCenterProps {
  notifications: NotificationItem[];
  open: boolean;
  onClose: () => void;
  onMarkAllRead: () => Promise<void>;
  onSelectNotification: (item: NotificationItem) => void;
  liveToast: NotificationItem | null;
  onDismissToast: () => void;
}

type NotificationTab = 'announcements' | 'activity';

export function NotificationCenter({
  notifications,
  open,
  onClose,
  onMarkAllRead,
  onSelectNotification,
  liveToast,
  onDismissToast,
}: NotificationCenterProps) {
  const [activeTab, setActiveTab] = useState<NotificationTab>('announcements');
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  return (
    <>
      {/* Live Toast */}
      {liveToast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:w-96 z-50 bg-[#080808] border border-[#2860E8] rounded-2xl p-4 shadow-2xl flex items-start justify-between gap-3"
        >
          <button
            type="button"
            onClick={() => {
              onSelectNotification(liveToast);
              onDismissToast();
            }}
            className="text-left flex-1 min-w-0 cursor-pointer"
          >
            <p className="text-xs font-semibold text-[#2860E8]">Live Status Update</p>
            <p className="text-sm font-semibold text-[#F0F0F0] mt-0.5 truncate">{liveToast.title}</p>
            <p className="text-xs text-[#686868] mt-0.5 line-clamp-2">{liveToast.message}</p>
          </button>
          <button
            type="button"
            onClick={onDismissToast}
            aria-label="Dismiss alert"
            className="p-1.5 text-[#F0F0F0] bg-[#282828] hover:bg-[#2060E8] rounded-full transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Notification Sheet / Drawer */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="notifications-panel-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-start sm:justify-end sm:p-6"
          onClick={onClose}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#080808] border border-[#282828] rounded-t-3xl sm:rounded-2xl w-full sm:w-[400px] h-[72vh] sm:h-[540px] sm:max-h-[82vh] flex flex-col shadow-2xl overflow-hidden"
          >
            {/* Mobile Drag Handle */}
            <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-[#282828]" />
            </div>

            {/* Header */}
            <div className="px-5 pt-3 pb-3.5 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <h2
                  id="notifications-panel-title"
                  className="font-display text-lg font-bold text-[#F0F0F0] tracking-tight"
                >
                  Notifications
                </h2>
                <Wifi className="w-4 h-4 text-emerald-400 shrink-0" aria-label="Live connected" />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2860E8] hover:text-[#2060E8] transition-colors cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close notifications"
                  className="w-9 h-9 flex items-center justify-center text-[#F0F0F0] bg-[#282828] hover:bg-[#2060E8] rounded-full transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Two-Tab Bar: Announcements | Activity */}
            <div
              role="tablist"
              aria-label="Notification categories"
              className="grid grid-cols-2 border-y border-[#282828] bg-[#080808] shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'announcements'}
                onClick={() => setActiveTab('announcements')}
                className={`min-h-[46px] flex items-center justify-center gap-2 px-4 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'announcements'
                    ? 'text-[#F0F0F0] border-[#2060E8] bg-[#101010]/70'
                    : 'text-[#686868] border-transparent hover:text-[#F0F0F0]'
                }`}
              >
                <Megaphone className="w-4 h-4 shrink-0" />
                <span>Announcements</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'activity'}
                onClick={() => setActiveTab('activity')}
                className={`min-h-[46px] flex items-center justify-center gap-2 px-4 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'activity'
                    ? 'text-[#F0F0F0] border-[#2060E8] bg-[#101010]/70'
                    : 'text-[#686868] border-transparent hover:text-[#F0F0F0]'
                }`}
              >
                <Activity className="w-4 h-4 shrink-0" />
                <span>Activity</span>
                {unreadCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#2060E8] text-[10px] font-mono font-semibold text-[#F0F0F0] inline-flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>

            {/* Tab Panel Content */}
            <div className="flex-1 overflow-y-auto bg-[#080808]">
              {activeTab === 'announcements' ? (
                <div className="h-full min-h-[240px] flex flex-col items-center justify-center p-8 text-center">
                  <Bell className="w-10 h-10 text-[#686868] mb-3" strokeWidth={1.6} />
                  <p className="text-sm font-medium text-[#686868]">No announcements yet</p>
                </div>
              ) : notifications.length === 0 ? (
                <div className="h-full min-h-[240px] flex flex-col items-center justify-center p-8 text-center">
                  <Activity className="w-10 h-10 text-[#686868] mb-3" strokeWidth={1.6} />
                  <p className="text-sm font-medium text-[#686868]">No activity yet</p>
                </div>
              ) : (
                <div className="divide-y divide-[#282828]">
                  {notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectNotification(item);
                        onClose();
                      }}
                      className={`w-full text-left p-4 transition-colors hover:bg-[#101010] cursor-pointer ${
                        item.read ? 'opacity-75' : 'bg-[#2060E8]/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#686868]">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#2860E8] capitalize">
                          {!item.read && (
                            <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#2060E8]" />
                          )}
                          {item.kind}
                        </span>
                        <span className="font-mono tabular-nums">{formatDate(item.createdAt)}</span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[#F0F0F0]">{item.title}</p>
                      <p className="mt-0.5 text-xs text-[#686868] leading-relaxed">{item.message}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Summary Bar */}
            <div className="px-5 py-3 bg-[#101010] border-t border-[#282828] flex items-center justify-center shrink-0">
              <span className="text-xs font-mono text-[#686868] tabular-nums">
                {unreadCount} unread of {notifications.length} total
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
