import type { CircuitDiagram } from './catalog.ts';

export type Change = 'up' | 'down';
type Edge = CircuitDiagram['edges'][number];
interface Evidence {
  sign: Edge['sign'];
  source: string;
  pmid: string;
  animal: 'monkey' | 'mouse';
}

/** The signs themselves come from the signed diagram in data/circuits.yaml. These
 * citations identify experiments on individual projections, not an entire route. */
const striatopallidal: Evidence = {
  sign: 'inhibitory',
  source: 'Kita et al. (2006)',
  pmid: '16775143',
  animal: 'monkey',
};
const studies: Readonly<Record<string, Evidence>> = {
  'cortex:putamen': {
    sign: 'excitatory',
    source: 'Nambu et al. (2002)',
    pmid: '12364509',
    animal: 'monkey',
  },
  'putamen:gpe': striatopallidal,
  'putamen:gpi': striatopallidal,
  'gpe:stn': { sign: 'inhibitory', source: 'Chu et al. (2015)', pmid: '25578364', animal: 'mouse' },
  'stn:gpi': {
    sign: 'excitatory',
    source: 'Kita et al. (2005)',
    pmid: '16177028',
    animal: 'monkey',
  },
  'gpi:thalamus': {
    sign: 'inhibitory',
    source: 'Anderson & Turner (1991)',
    pmid: '1753292',
    animal: 'monkey',
  },
};

export function evidence(edge: Edge) {
  const study = studies[edge.from + ':' + edge.to];
  return study?.sign === edge.sign ? study : null;
}

/** Do not silently apply evidence for this scheme to a newly authored diagram. */
export function supportedMotorDiagram(diagram: CircuitDiagram) {
  const keys = new Set(diagram.edges.map((edge) => edge.from + ':' + edge.to));
  return (
    keys.size === Object.keys(studies).length &&
    keys.size === diagram.edges.length &&
    diagram.edges.every((edge) => evidence(edge) !== null)
  );
}

export function origins(diagram: CircuitDiagram) {
  return diagram.nodes.filter((node) => diagram.edges.some((edge) => edge.from === node.step));
}

/** All directed simple paths from one node. Revisiting a node would be an extra
 * assumption about feedback. No paths are inferred from the landmark list order. */
export function routesFrom(diagram: CircuitDiagram, start: string) {
  const routes: Edge[][] = [];
  function visit(last: string, path: Edge[]) {
    for (const edge of diagram.edges) {
      if (edge.from !== last || edge.to === start || path.some((e) => e.to === edge.to)) continue;
      const next = [...path, edge];
      routes.push(next);
      visit(edge.to, next);
    }
  }
  visit(start, []);
  return routes;
}

export function destinations(diagram: CircuitDiagram, paths: Edge[][]) {
  return diagram.nodes.filter((n) => paths.some((path) => path.at(-1)?.to === n.step));
}

export function tracePath(path: Edge[], input: Change) {
  let current = input;
  return path.map((edge) => {
    const previous = current;
    const study = evidence(edge);
    if (!study) throw new Error('Missing primary source for projection sign');
    if (edge.sign === 'inhibitory') current = previous === 'up' ? 'down' : 'up';
    return { edge, study, previous, current };
  });
}

export function traceRoutes(paths: Edge[][], target: string, input: Change) {
  return paths
    .filter((path) => path.at(-1)?.to === target)
    .sort((a, b) => a.length - b.length)
    .map((path) => tracePath(path, input));
}

/** Only compare complete routes. Opposite signs are separate answers, never a zero. */
export function routeResult(traces: ReturnType<typeof traceRoutes>, revealed: number) {
  if (!traces.length || traces.some((route) => route.length > revealed)) return null;
  const signs = new Set(traces.map((route) => route.at(-1)!.current));
  return signs.size > 1 ? 'opposite' : traces[0]!.at(-1)!.current;
}
