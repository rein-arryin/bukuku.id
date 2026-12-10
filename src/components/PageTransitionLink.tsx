'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';

function normalizePath(value: string): string {
  return (value.split(/[?#]/)[0] || '/').replace(/\/+$/, '') || '/';
}

export function PageTransitionShell({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  useEffect(() => {
    document.documentElement.classList.remove('page-leaving');
    const handlePageShow = () => {
      document.documentElement.classList.remove('page-leaving');
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  return <div className={`page-transition-root ${className}`}>{children}</div>;
}

interface PageTransitionLinkProps {
  href: string;
  children: React.ReactNode;
  className?: string;
  title?: string;
  onClick?: () => void;
}

export function PageTransitionLink({
  href,
  children,
  className = '',
  title,
  onClick,
}: PageTransitionLinkProps) {
  const router = useRouter();
  const pathname = usePathname();

  const handleMouseEnter = () => {
    router.prefetch(href);
  };

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (onClick) onClick();

    // Respect modifier keys for new-tab clicks
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }

    e.preventDefault();

    // Clicking the page we are already on must not run the leave animation.
    // router.push() to the same route does not remount the template, so the
    // `page-leaving` class would stay on <html> and make the page invisible
    // (blank) until a manual refresh.
    if (normalizePath(href) === normalizePath(pathname || '/')) {
      document.documentElement.classList.remove('page-leaving');
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      router.push(href);
      return;
    }

    document.documentElement.classList.add('page-leaving');
    window.setTimeout(() => {
      router.push(href);
    }, 220);
  };

  return (
    <Link
      href={href}
      prefetch={true}
      onMouseEnter={handleMouseEnter}
      onClick={handleClick}
      className={className}
      title={title}
    >
      {children}
    </Link>
  );
}
