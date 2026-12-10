'use client';

import { PageTransitionShell } from '@/components/PageTransitionLink';

export default function DashboardTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PageTransitionShell>{children}</PageTransitionShell>;
}
