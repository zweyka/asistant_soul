'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Text, Label } from '@gravity-ui/uikit';
import { useState, useEffect } from 'react';
import type { ReactNode } from 'react';

interface NavItem {
  href: string;
  label: string;
  emoji: string;
  badge?: string;
}

const navItems: NavItem[] = [
  { href: '/',               label: 'Dashboard',      emoji: '📊' },
  { href: '/agents',         label: 'Агенты',         emoji: '🤖' },
  { href: '/tools',          label: 'Инструменты',    emoji: '🔧' },
  { href: '/conversations',  label: 'Диалоги',        emoji: '💬' },
  { href: '/chat',           label: 'Чат',            emoji: '✉️' },
  { href: '/budget',         label: 'Бюджет',         emoji: '💰' },
  { href: '/knowledge',      label: 'База знаний',    emoji: '📚' },
];

const monitoringLinks = [
  { href: 'http://localhost:3001', label: 'Grafana',    emoji: '📈' },
  { href: 'http://localhost:16686', label: 'Jaeger',   emoji: '🔍' },
  { href: 'http://localhost:9090',  label: 'Prometheus', emoji: '📡' },
];

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="app-layout">
        <aside className="sidebar" />
        <main className="main-content">{children}</main>
      </div>
    );
  }

  return (
    <div className="app-layout">
      <aside className="sidebar">
        {/* Brand */}
        <div className="sidebar-brand">
          <span className="sidebar-brand-icon">🤖</span>
          <Text variant="subheader-2" color="primary">
            AssistantSoul
          </Text>
        </div>

        {/* Main nav */}
        <nav className="sidebar-nav">
          <Text
            variant="caption-2"
            color="secondary"
            className="sidebar-section-title"
          >
            НАВИГАЦИЯ
          </Text>
          {navItems.map((item) => {
            const active = item.href === '/'
              ? pathname === '/'
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-item ${active ? 'nav-item--active' : ''}`}
              >
                <span className="nav-item-emoji">{item.emoji}</span>
                <Text variant="body-2">{item.label}</Text>
                {item.badge && (
                  <Label theme="info" size="xs" className="nav-item-badge">
                    {item.badge}
                  </Label>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Monitoring links */}
        <nav className="sidebar-nav sidebar-nav--monitoring">
          <Text
            variant="caption-2"
            color="secondary"
            className="sidebar-section-title"
          >
            МОНИТОРИНГ
          </Text>
          {monitoringLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="nav-item nav-item--external"
            >
              <span className="nav-item-emoji">{link.emoji}</span>
              <Text variant="body-2">{link.label}</Text>
              <span className="nav-item-external-icon">↗</span>
            </a>
          ))}
        </nav>

        {/* Footer */}
        <div className="sidebar-footer">
          <Text variant="caption-1" color="hint">
            AssistantSoul Admin v1.0
          </Text>
        </div>
      </aside>

      <main className="main-content">
        {children}
      </main>
    </div>
  );
}
