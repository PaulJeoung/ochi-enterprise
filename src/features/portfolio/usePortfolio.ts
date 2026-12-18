import { useEffect, useState } from 'react';
import type { PortfolioItem } from '../../types/portfolio';
import { fetchDataJson } from '../../lib/fetchJson';
import { parsePortfolio } from '../../lib/portfolio';

type PortfolioState = { status: 'loading' | 'ready' | 'error'; items: PortfolioItem[] };

let cache: Promise<PortfolioItem[]> | null = null;

function loadPortfolio(): Promise<PortfolioItem[]> {
  if (!cache) {
    cache = fetchDataJson('portfolio.json')
      .then(parsePortfolio)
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
