import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import type {
  AppView,
  CountryCode,
  GlobalSellingConfig,
  NavigationItem,
  NavigationTarget,
} from '../types';
import { DEFAULT_NAVIGATION_ITEMS, getVisibleNavigationItems } from '../utils/navigation';
import {
  convertInrAmount,
  DEFAULT_GLOBAL_SELLING_CONFIG,
  formatCurrencyPrice,
  getMarketForCountry,
} from '../utils/globalSelling';
import { CountrySelector } from './CountrySelector';

interface HeaderProps {
  currentView: AppView;
  currentPath: string;
  cartCount: number;
  wishlistCount: number;
  isSignedIn: boolean;
  isAdmin: boolean;
  announcementEnabled: boolean;
  announcementText: string;
  navigationItems: NavigationItem[];
  navigationLoading?: boolean;
  selectedCountry?: CountryCode;
  globalConfig?: GlobalSellingConfig;
  onSelectCountry?: (code: CountryCode) => void;
  onNavigate: (view: AppView, categoryId?: string) => void;
  onNavigateUrl: (url: string, target?: NavigationTarget) => void;
  onOpenCart: () => void;
  onOpenSearch: () => void;
}

export function Header({
  currentView,
  currentPath,
  cartCount,
  isSignedIn,
  isAdmin,
  announcementEnabled,
  announcementText,
  navigationItems,
  navigationLoading = false,
  selectedCountry = 'IN',
  globalConfig = DEFAULT_GLOBAL_SELLING_CONFIG,
  onSelectCountry,
  onNavigate,
  onNavigateUrl,
  onOpenCart,
  onOpenSearch,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [openDesktopMenuId, setOpenDesktopMenuId] = useState<string | null>(null);
  const [expandedMobileIds, setExpandedMobileIds] = useState<Set<string>>(() => new Set());
  const navContainerRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  const activeMarket = getMarketForCountry(globalConfig, selectedCountry);
  const localizedAnnouncementText =
    activeMarket.code === 'IN'
      ? announcementText
      : `${activeMarket.flag} Express international shipping to ${activeMarket.name} (${activeMarket.currency})${
          activeMarket.freeShippingThresholdInr > 0
            ? ` · Complimentary above ${formatCurrencyPrice(
                convertInrAmount(
                  activeMarket.freeShippingThresholdInr,
                  activeMarket.currency,
                  globalConfig,
                  { applyPsychologicalRounding: false },
                ),
                activeMarket.currency,
              )}`
            : ''
        }`;

  const visibleItems = getVisibleNavigationItems(
    navigationItems.length > 0 ? navigationItems : DEFAULT_NAVIGATION_ITEMS,
  );

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleClose = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setOpenDesktopMenuId(null);
    }, 170);
  };

  useEffect(() => {
    return () => clearCloseTimer();
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (navContainerRef.current && !navContainerRef.current.contains(e.target as Node)) {
        setOpenDesktopMenuId(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenDesktopMenuId(null);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const handleLinkActivate = (item: NavigationItem) => {
    setOpenDesktopMenuId(null);
    setMobileMenuOpen(false);
    onNavigateUrl(item.url, item.target);
  };

  const isItemActive = (item: NavigationItem): boolean => {
    const normalizedItemUrl = item.url.replace(/\/+$/, '') || '/';
    const normalizedCurrent = currentPath.replace(/\/+$/, '') || '/';
    if (normalizedItemUrl === normalizedCurrent) return true;
    if (normalizedItemUrl !== '/' && normalizedCurrent.startsWith(`${normalizedItemUrl}/`)) return true;
    return (item.children || []).some((child) => isItemActive(child));
  };

  const toggleMobileAccordion = (id: string) => {
    setExpandedMobileIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <div ref={navContainerRef} className="sticky top-0 z-40 w-full">
      {/* 1. Slim Announcement Bar (<= 36px, dismissible) */}
      {announcementEnabled && !bannerDismissed && localizedAnnouncementText.trim() && (
        <div className="bg-[#111111] text-[#F4F1EA] h-9 px-4 flex items-center justify-between text-xs tracking-wide">
          <div className="w-6 shrink-0" aria-hidden="true" />
          <p className="truncate text-center font-normal">{localizedAnnouncementText}</p>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss announcement"
            className="w-6 h-6 flex items-center justify-center text-[#B5A58D] hover:text-[#F4F1EA] transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. Premium 3-Zone Navigation Header (Preserving Screenshot Reference) */}
      <header className="bg-[#F4F1EA]/95 backdrop-blur-lg border-b border-[#DDD7CB] h-[68px] px-3 sm:px-6 md:px-8 lg:px-12 flex items-center justify-between gap-1.5 md:gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            setOpenDesktopMenuId(null);
            setMobileMenuOpen(false);
            onNavigate('home');
          }}
          className="font-display text-[15px] sm:text-lg md:text-[21px] font-bold tracking-[0.12em] sm:tracking-[0.22em] text-[#111111] whitespace-nowrap shrink-0"
        >
          AVEZQARIO
        </a>

        {/* Zone 2: Dynamic Single-line Desktop Navigation with Hover/Keyboard Dropdowns */}
        <nav
          aria-label="Primary navigation"
          data-loading={navigationLoading ? 'true' : 'false'}
          className="hidden md:flex items-center justify-center gap-6 lg:gap-8 text-[13px] tracking-[0.03em] font-medium text-[#444444]"
        >
          {visibleItems.map((item) => {
            const hasChildren = item.children && item.children.length > 0;
            const isOpen = openDesktopMenuId === item.id;
            const active = isItemActive(item);

            return (
              <div
                key={item.id}
                className="relative"
                onMouseEnter={() => {
                  clearCloseTimer();
                  setOpenDesktopMenuId(hasChildren ? item.id : null);
                }}
                onMouseLeave={() => {
                  if (hasChildren) scheduleClose();
                }}
              >
                <div className="flex items-center gap-1">
                  <a
                    href={item.url}
                    target={item.target === '_blank' ? '_blank' : undefined}
                    rel={item.target === '_blank' ? 'noopener noreferrer' : undefined}
                    data-active={active}
                    onClick={(e) => {
                      if (item.target !== '_blank') {
                        e.preventDefault();
                      }
                      handleLinkActivate(item);
                    }}
                    onKeyDown={(e) => {
                      if (hasChildren && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                        e.preventDefault();
                        setOpenDesktopMenuId(item.id);
                      }
                    }}
                    className={`editorial-link inline-flex items-center gap-1 py-1 whitespace-nowrap shrink-0 transition-colors hover:text-[#111111] ${
                      active || isOpen ? 'text-[#111111]' : ''
                    }`}
                  >
                    <span>{item.title}</span>
                  </a>
                  {hasChildren && (
                    <button
                      type="button"
                      aria-label={`Toggle ${item.title} submenu`}
                      aria-expanded={isOpen}
                      aria-haspopup="menu"
                      onClick={() => setOpenDesktopMenuId((prev) => (prev === item.id ? null : item.id))}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setOpenDesktopMenuId(item.id);
                        }
                      }}
                      className="p-0.5 text-[#555555] hover:text-[#111111] transition-colors"
                    >
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#111111]' : ''
                        }`}
                      />
                    </button>
                  )}
                </div>

                {hasChildren && isOpen && (
                  <DesktopSubmenu
                    items={item.children}
                    level={1}
                    currentPath={currentPath}
                    onActivate={handleLinkActivate}
                    onCloseParent={() => setOpenDesktopMenuId(null)}
                  />
                )}
              </div>
            );
          })}

          {isAdmin && (
            <button
              type="button"
              data-active={currentView === 'admin'}
              onClick={() => {
                setOpenDesktopMenuId(null);
                onNavigate('admin');
              }}
              className={`editorial-link whitespace-nowrap shrink-0 transition-colors hover:text-[#111111] ${
                currentView === 'admin' ? 'text-[#111111]' : ''
              }`}
            >
              Admin
            </button>
          )}
        </nav>

        {/* Zone 3: Country Selector + Minimal Utility Controls + Primary Bag Action */}
        <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
          {onSelectCountry && (
            <CountrySelector
              selectedCountry={selectedCountry}
              globalConfig={globalConfig}
              onSelectCountry={onSelectCountry}
            />
          )}
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search catalog"
            className="w-8 h-9 sm:w-10 sm:h-10 flex items-center justify-center text-[#111111] hover:text-[#777777] transition-colors"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigate('account');
            }}
            aria-label={isSignedIn ? 'Customer account' : 'Sign in'}
            className={`w-8 h-9 sm:w-10 sm:h-10 flex items-center justify-center transition-colors ${
              currentView === 'account' ? 'text-[#111111]' : 'text-[#222222] hover:text-[#777777]'
            }`}
          >
            <User className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Open shopping bag, ${cartCount} items`}
            className="h-9 sm:h-10 px-2 sm:px-4 bg-[#111111] text-[#F4F1EA] text-xs font-medium flex items-center gap-1 sm:gap-2 hover:bg-[#2a2a2a] transition-colors whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span className="tabular-nums hidden sm:inline">Bag ({cartCount})</span>
            <span className="tabular-nums sm:hidden">{cartCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden w-8 h-9 flex items-center justify-center text-[#111111]"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer with Expandable Submenus & Smooth Scrolling */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden bg-[#F4F1EA] border-b border-[#DDD7CB] shadow-xl max-h-[calc(100vh-104px)] overflow-y-auto px-5 py-4"
        >
          <ul className="divide-y divide-[#E5DFD4]">
            {visibleItems.map((item) => (
              <MobileNavBranch
                key={item.id}
                item={item}
                depth={0}
                expandedIds={expandedMobileIds}
                onToggle={toggleMobileAccordion}
                onActivate={handleLinkActivate}
              />
            ))}
          </ul>

          <div className="pt-4 mt-2 border-t border-[#DDD7CB] space-y-1">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('cart');
              }}
              className="w-full min-h-[44px] py-2.5 px-1 text-left text-sm font-medium text-[#222222] flex items-center justify-between"
            >
              <span>Shopping Bag</span>
              <span className="tabular-nums text-xs text-[#666666]">({cartCount})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('account');
              }}
              className="w-full min-h-[44px] py-2.5 px-1 text-left text-sm font-medium text-[#222222]"
            >
              {isSignedIn ? 'Account & Orders' : 'Sign In / Account'}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('admin');
                }}
                className="w-full min-h-[44px] py-2.5 px-1 text-left text-sm font-semibold text-[#111111]"
              >
                Admin Dashboard
              </button>
            )}
          </div>

          {onSelectCountry && (
            <CountrySelector
              variant="drawer"
              selectedCountry={selectedCountry}
              globalConfig={globalConfig}
              onSelectCountry={(code) => {
                onSelectCountry(code);
              }}
            />
          )}
        </nav>
      )}
    </div>
  );
}

interface DesktopSubmenuProps {
  items: NavigationItem[];
  level: number;
  currentPath: string;
  onActivate: (item: NavigationItem) => void;
  onCloseParent: () => void;
}

function DesktopSubmenu({
  items,
  level,
  currentPath,
  onActivate,
  onCloseParent,
}: DesktopSubmenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [alignRight, setAlignRight] = useState(false);
  const [hoveredChildId, setHoveredChildId] = useState<string | null>(null);

  useEffect(() => {
    const el = menuRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    if (rect.right > window.innerWidth - 16) {
      setAlignRight(true);
    }
  }, []);

  const positionClasses =
    level === 1
      ? `top-full pt-2.5 ${alignRight ? 'right-0' : 'left-0'}`
      : `top-0 ${alignRight ? 'right-full pr-1.5' : 'left-full pl-1.5'}`;

  return (
    <div
      ref={menuRef}
      role="menu"
      className={`absolute ${positionClasses} z-50 min-w-[216px]`}
    >
      <div className="bg-[#F4F1EA] border border-[#DDD7CB] shadow-[0_14px_32px_rgba(17,17,17,0.09)] py-1.5 animate-[fadeIn_160ms_cubic-bezier(0.16,1,0.3,1)]">
        {items.map((child) => {
          const hasGrandchildren = child.children && child.children.length > 0;
          const normalized = child.url.replace(/\/+$/, '') || '/';
          const isCurrent = (currentPath.replace(/\/+$/, '') || '/') === normalized;

          return (
            <div
              key={child.id}
              className="relative"
              onMouseEnter={() => setHoveredChildId(hasGrandchildren ? child.id : null)}
              onMouseLeave={() => setHoveredChildId(null)}
            >
              <div className="flex items-center justify-between hover:bg-[#EAE5DB] transition-colors">
                <a
                  role="menuitem"
                  href={child.url}
                  target={child.target === '_blank' ? '_blank' : undefined}
                  rel={child.target === '_blank' ? 'noopener noreferrer' : undefined}
                  onClick={(e) => {
                    if (child.target !== '_blank') {
                      e.preventDefault();
                    }
                    onActivate(child);
                  }}
                  onKeyDown={(e) => {
                    if (hasGrandchildren && e.key === 'ArrowRight') {
                      e.preventDefault();
                      setHoveredChildId(child.id);
                    } else if (e.key === 'Escape') {
                      onCloseParent();
                    }
                  }}
                  className={`flex-1 px-4 py-2 text-[13px] whitespace-nowrap transition-colors ${
                    isCurrent
                      ? 'text-[#111111] font-semibold'
                      : 'text-[#333333] hover:text-[#111111]'
                  }`}
                >
                  {child.title}
                </a>
                {hasGrandchildren && (
                  <button
                    type="button"
                    aria-label={`Expand ${child.title} submenu`}
                    onClick={() =>
                      setHoveredChildId((prev) => (prev === child.id ? null : child.id))
                    }
                    className="pr-3 py-2 text-[#666666] hover:text-[#111111]"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {hasGrandchildren && hoveredChildId === child.id && (
                <DesktopSubmenu
                  items={child.children}
                  level={level + 1}
                  currentPath={currentPath}
                  onActivate={onActivate}
                  onCloseParent={onCloseParent}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface MobileNavBranchProps {
  item: NavigationItem;
  depth: number;
  expandedIds: Set<string>;
  onToggle: (id: string) => void;
  onActivate: (item: NavigationItem) => void;
}

function MobileNavBranch({
  item,
  depth,
  expandedIds,
  onToggle,
  onActivate,
}: MobileNavBranchProps) {
  const hasChildren = item.children && item.children.length > 0;
  const isExpanded = expandedIds.has(item.id);

  return (
    <li className={depth > 0 ? 'border-t border-[#E8E2D6]' : ''}>
      <div className="flex items-center justify-between gap-2 min-h-[46px]">
        <a
          href={item.url}
          target={item.target === '_blank' ? '_blank' : undefined}
          rel={item.target === '_blank' ? 'noopener noreferrer' : undefined}
          onClick={(e) => {
            if (hasChildren && item.url === '/about' && item.id === 'nav-pages') {
              e.preventDefault();
              onToggle(item.id);
              return;
            }
            if (item.target !== '_blank') {
              e.preventDefault();
            }
            onActivate(item);
          }}
          className={`flex-1 py-3 px-1 text-left transition-colors ${
            depth === 0
              ? 'text-[15px] font-medium text-[#111111]'
              : 'text-sm text-[#333333] hover:text-[#111111]'
          }`}
        >
          {item.title}
        </a>

        {hasChildren && (
          <button
            type="button"
            onClick={() => onToggle(item.id)}
            aria-label={isExpanded ? `Collapse ${item.title}` : `Expand ${item.title}`}
            aria-expanded={isExpanded}
            className="w-11 h-11 flex items-center justify-center text-[#333333] hover:text-[#111111] shrink-0"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${
                isExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>
        )}
      </div>

      {hasChildren && isExpanded && (
        <ul className="pl-4 pb-2 border-l border-[#DDD7CB] ml-2 space-y-0.5">
          {item.children.map((child) => (
            <MobileNavBranch
              key={child.id}
              item={child}
              depth={depth + 1}
              expandedIds={expandedIds}
              onToggle={onToggle}
              onActivate={onActivate}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
