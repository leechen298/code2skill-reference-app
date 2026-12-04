import { useEffect, useState } from 'react';

export type AppRoute =
  | { kind: 'list' }
  | { kind: 'create' }
  | { kind: 'edit'; employeeId: string }
  | { kind: 'not-found' };

export interface NavigationState {
  flash?: string;
}

export function parseRoute(pathname: string): AppRoute {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (normalized === '/' || normalized === '/employees') {
    return { kind: 'list' };
  }
  if (normalized === '/employees/new') {
    return { kind: 'create' };
  }
  const match = normalized.match(/^\/employees\/([^/]+)\/edit$/);
  if (match !== null) {
    try {
      return { kind: 'edit', employeeId: decodeURIComponent(match[1]) };
    } catch {
      return { kind: 'not-found' };
    }
  }
  return { kind: 'not-found' };
}

export function navigate(path: string, state: NavigationState = {}, replace = false): void {
  if (replace) {
    window.history.replaceState(state, '', path);
  } else {
    window.history.pushState(state, '', path);
  }
  window.dispatchEvent(new PopStateEvent('popstate', { state }));
}

export function currentNavigationState(): NavigationState {
  const state = window.history.state as NavigationState | null;
  return state ?? {};
}

export function useAppRoute(): AppRoute {
  const [route, setRoute] = useState<AppRoute>(() => parseRoute(window.location.pathname));

  useEffect(() => {
    const handlePopState = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  return route;
}
