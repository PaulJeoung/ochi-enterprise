import { useEffect, useState } from 'react';
import type { PortfolioItem } from '../../types/portfolio';
import { loadWithFallback } from '../../lib/api';
import { fetchDataJson } from '../../lib/fetchJson';
import { parsePortfolio } from '../../lib/portfolio';

type PortfolioState = { status: 'loading' | 'ready' | 'error'; items: PortfolioItem[] };

let cache: Promise<PortfolioItem[]> | null = null;

/** API(없거나 실패하면 portfolio.json)에서 읽고, 페이지 이동 간 재사용 */
function loadPortfolio(): Promise<PortfolioItem[]> {
  if (!cache) {
    cache = loadWithFallback('/api/portfolio', () => fetchDataJson('portfolio.json'), parsePortfolio)
      .catch((err) => {
        cache = null;
        throw err;
      });
  }
  return cache;
}

export function usePortfolio(): PortfolioState {
  const [state, setState] = useState<PortfolioState>({ status: 'loading', items: [] });

  useEffect(() => {
    let alive = true;
    loadPortfolio()
      .then((items) => alive && setState({ status: 'ready', items }))
      .catch((err) => {
        console.error('[portfolio.json]', err);
        if (alive) setState({ status: 'error', items: [] });
      });
    return () => {
      alive = false;
    };
  }, []);

  return state;
}
