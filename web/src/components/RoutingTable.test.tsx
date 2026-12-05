import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Route } from '@/engine';
import { RoutingTable, sortRoutes } from './RoutingTable';

const routes: Route[] = [
  { source: 1, destination: 2, latencyMs: 30, path: [1, 2] },
  { source: 1, destination: 3, latencyMs: 10, path: [1, 3] },
  { source: 2, destination: 3, latencyMs: -1, path: [] },
  { source: 3, destination: 1, latencyMs: 20, path: [3, 2, 1] },
];
const latencies = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[2]!.textContent);

describe('RoutingTable', () => {
  it('sorts by latency with unreachable last, then toggles direction', async () => {
    const user = userEvent.setup();
    render(<RoutingTable routes={routes} nodeCount={3} />);
    await user.click(screen.getByRole('button', { name: /Latency/ }));
    expect(latencies()).toEqual(['10', '20', '30', 'unreachable']);
    expect(screen.getByRole('columnheader', { name: /Latency/ })).toHaveAttribute('aria-sort', 'ascending');
    await user.click(screen.getByRole('button', { name: /Latency/ }));
    expect(latencies()).toEqual(['unreachable', '30', '20', '10']);
  });

  it('sorts by hop count and filters by source', async () => {
    expect(sortRoutes(routes, 'hops', -1).map((r) => r.path.length)).toEqual([3, 2, 2, 0]);
    const user = userEvent.setup();
    render(<RoutingTable routes={routes} nodeCount={3} />);
    await user.selectOptions(screen.getByLabelText('Filter by source'), '1');
    expect(screen.getAllByRole('row')).toHaveLength(3);
  });

  it('selects a row by keyboard', async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<RoutingTable routes={routes} nodeCount={3} onSelect={onSelect} />);
    screen.getAllByRole('row')[1]!.focus();
    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith(routes[0]);
  });
});
