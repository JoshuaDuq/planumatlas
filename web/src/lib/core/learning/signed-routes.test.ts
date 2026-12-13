import { expect, test } from 'vitest';
import { readRepoYaml } from '../../../../test/repo.ts';
import type { CircuitData } from './catalog.ts';
import {
  evidence,
  origins,
  routesFrom,
  destinations,
  supportedMotorDiagram,
  traceRoutes,
  tracePath,
  routeResult,
} from './signed-routes.ts';

const data = readRepoYaml<CircuitData>('data/circuits.yaml');
const diagram = data.circuits.find((c) => c.id === 'motor')!.diagram!;
const paths = routesFrom(diagram, 'cortex');
const changes = (input: 'up' | 'down') =>
  traceRoutes(paths, 'thalamus', input).map((trace) => trace.map((step) => step.current));
test('every direction and sign in the authored motor diagram has a matching primary experiment', () => {
  expect(supportedMotorDiagram(diagram)).toBe(true);
  expect(
    Object.fromEntries(
      diagram.edges.map((edge) => [edge.from + '>' + edge.to, evidence(edge)?.pmid]),
    ),
  ).toEqual({
    'cortex>putamen': '12364509',
    'putamen>gpe': '16775143',
    'putamen>gpi': '16775143',
    'gpe>stn': '25578364',
    'stn>gpi': '16177028',
    'gpi>thalamus': '1753292',
  });
  expect(evidence({ from: 'gpe', to: 'stn', sign: 'inhibitory' })?.animal).toBe('mouse');
});
test('reject stale studies for reversed, changed or removed arrows', () => {
  const input = { from: 'putamen', to: 'cortex', sign: 'excitatory' } as const;
  expect(evidence(input)).toBeNull();
  expect(() => tracePath([input], 'up')).toThrow(/source/);
  expect(evidence({ from: 'putamen', to: 'gpi', sign: 'excitatory' })).toBeNull();
  expect(supportedMotorDiagram({ ...diagram, edges: diagram.edges.slice(1) })).toBe(false);
});
test('start choices exclude sinks and targets are strictly downstream of the selected relay', () => {
  expect(origins(diagram).map((n) => n.step)).toEqual(['cortex', 'putamen', 'gpi', 'gpe', 'stn']);
  expect(
    destinations(diagram, routesFrom(diagram, 'gpe'))
      .map((n) => n.step)
      .sort(),
  ).toEqual(['gpi', 'stn', 'thalamus']);
  expect(routesFrom(diagram, 'thalamus')).toEqual([]);
});
test('both directed paths survive shuffled edges without revisiting a node on a feedback edge', () => {
  const mixed = routesFrom(
    {
      ...diagram,
      edges: [
        ...diagram.edges.slice().reverse(),
        { from: 'stn', to: 'putamen', sign: 'inhibitory' },
      ],
    },
    'cortex',
  );
  expect(mixed).toHaveLength(7);
  expect(
    traceRoutes(mixed, 'thalamus', 'up').map((path) => path.map((step) => step.edge.to)),
  ).toEqual([
    ['putamen', 'gpi', 'thalamus'],
    ['putamen', 'gpe', 'stn', 'gpi', 'thalamus'],
  ]);
});
test('on increased input the second inhibition reverses the first change, independently on each path', () => {
  expect(changes('up')).toEqual([
    ['up', 'down', 'up'],
    ['up', 'down', 'up', 'up', 'down'],
  ]);
  const via = traceRoutes(paths, 'gpi', 'up')[1]!;
  expect(via.at(-1)?.previous).toBe('up');
  expect(via.at(-1)?.edge.from).toBe('stn');
});
test('decreased input inverts every step and a relay can be the origin', () => {
  expect(changes('down')).toEqual([
    ['down', 'up', 'down'],
    ['down', 'up', 'down', 'down', 'up'],
  ]);
  expect(
    traceRoutes(routesFrom(diagram, 'gpi'), 'thalamus', 'down')[0]?.map((x) => x.current),
  ).toEqual(['up']);
});
test('a finished short branch cannot give away the longer one or determine a net response', () => {
  const both = traceRoutes(paths, 'thalamus', 'up');
  expect(routeResult(both, 3)).toBeNull();
  expect(routeResult(both, 5)).toBe('opposite');
  expect(routeResult(traceRoutes(paths, 'gpe', 'up'), 2)).toBe('down');
  expect(routeResult([], 5)).toBeNull();
});
