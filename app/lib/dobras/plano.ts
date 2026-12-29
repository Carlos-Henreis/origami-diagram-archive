// Contas no plano. A unidade é o lado menor da folha, com o centro em (0, 0).

export type P = [number, number];
export type Segmento = [P, P];
export type Reta = { p: P; d: P };
// Transformação afim: x' = a·x + c·y + e, y' = b·x + d·y + f
export type Matriz = [number, number, number, number, number, number];

export const EPS = 1e-6;
export const IDENTIDADE: Matriz = [1, 0, 0, 1, 0, 0];

export const soma = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k];
export const menos = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
export const escalar = (a: P, b: P) => a[0] * b[0] + a[1] * b[1];
export const cruz = (a: P, b: P) => a[0] * b[1] - a[1] * b[0];
export const tamanho = (a: P) => Math.hypot(a[0], a[1]);
export const normal = (d: P): P => [-d[1], d[0]];
export const unitario = (a: P): P => [a[0] / tamanho(a), a[1] / tamanho(a)];
export const meio = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
export const perto = (a: P, b: P) => tamanho(menos(a, b)) < EPS * 10;

export const aplicar = (m: Matriz, p: P): P => [
  m[0] * p[0] + m[2] * p[1] + m[4],
  m[1] * p[0] + m[3] * p[1] + m[5],
];

// Aplica primeiro n, depois m.
export const compor = (m: Matriz, n: Matriz): Matriz => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

export const inversa = (m: Matriz): Matriz => {
  const det = m[0] * m[3] - m[1] * m[2];
  const [a, b, c, d] = [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det];
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
};

// Vale 1 com a frente do papel para quem olha e -1 com o verso.
export const lado = (m: Matriz) => Math.sign(m[0] * m[3] - m[1] * m[2]);

export const mesmaMatriz = (m: Matriz, n: Matriz) => m.every((v, i) => Math.abs(v - n[i]) < EPS * 10);

export const espelho = ({ p, d }: Reta): Matriz => {
  const n = normal(d);
  const k = 2 * escalar(p, n);
  return [1 - 2 * n[0] * n[0], -2 * n[0] * n[1], -2 * n[0] * n[1], 1 - 2 * n[1] * n[1], k * n[0], k * n[1]];
};

export const translacao = (v: P): Matriz => [1, 0, 0, 1, v[0], v[1]];

export const retaPor = (a: P, b: P): Reta => ({ p: a, d: unitario(menos(b, a)) });
export const distancia = (r: Reta, p: P) => cruz(r.d, menos(p, r.p));
export const aoLongo = (r: Reta, p: P) => escalar(r.d, menos(p, r.p));
export const mesmaReta = (a: Reta, b: Reta) =>
  Math.abs(cruz(a.d, b.d)) < EPS * 10 && Math.abs(distancia(a, b.p)) < EPS * 10;

export const cruzamento = (a: Reta, b: Reta): P | null => {
  const k = cruz(a.d, b.d);
  return Math.abs(k) < EPS ? null : soma(a.p, a.d, cruz(menos(b.p, a.p), b.d) / k);
};

export const area = (poligono: P[]) =>
  poligono.reduce((s, p, i) => s + cruz(p, poligono[(i + 1) % poligono.length]), 0) / 2;

export const centroide = (poligono: P[]): P => {
  const s = poligono.reduce<P>((a, p) => soma(a, p), [0, 0]);
  return [s[0] / poligono.length, s[1] / poligono.length];
};

// Dois polígonos convexos se sobrepõem? Só encostar não conta.
export const sobrepoe = (a: P[], b: P[]) => {
  // Se as caixas não se cruzam, nem precisa da conta inteira.
  for (const k of [0, 1] as const) {
    let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const p of a) {
      if (p[k] < a0) a0 = p[k];
      if (p[k] > a1) a1 = p[k];
    }
    for (const p of b) {
      if (p[k] < b0) b0 = p[k];
      if (p[k] > b1) b1 = p[k];
    }
    if (a1 <= b0 || b1 <= a0) return false;
  }
  const separa = (x: P[], y: P[]) => {
    for (let i = 0; i < x.length; i++) {
      const [p, q] = [x[i], x[(i + 1) % x.length]];
      const d: P = [q[0] - p[0], q[1] - p[1]];
      const t = tamanho(d);
      if (t < EPS) continue;
      const [nx, ny] = [-d[1] / t, d[0] / t];
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const r of x) {
        const v = r[0] * nx + r[1] * ny;
        if (v < x0) x0 = v;
        if (v > x1) x1 = v;
      }
      for (const r of y) {
        const v = r[0] * nx + r[1] * ny;
        if (v < y0) y0 = v;
        if (v > y1) y1 = v;
      }
      if (x1 < y0 + EPS * 10 || y1 < x0 + EPS * 10) return true;
    }
    return false;
  };
  return !separa(a, b) && !separa(b, a);
};

// Parte do segmento que fica dentro do polígono convexo, contando a borda.
export const recortar = (poligono: P[], [a, b]: Segmento): Segmento | null => {
  const sentido = Math.sign(area(poligono));
  let [t0, t1] = [0, 1];
  for (let i = 0; i < poligono.length; i++) {
    const p = poligono[i];
    const d = menos(poligono[(i + 1) % poligono.length], p);
    if (tamanho(d) < EPS) continue;
    const n = unitario(d);
    const da = cruz(n, menos(a, p)) * sentido;
    const db = cruz(n, menos(b, p)) * sentido;
    if (da < -EPS && db < -EPS) return null;
    if (da < -EPS) t0 = Math.max(t0, da / (da - db));
    else if (db < -EPS) t1 = Math.min(t1, da / (da - db));
  }
  const d = menos(b, a);
  return (t1 - t0) * tamanho(d) > EPS * 10 ? [soma(a, d, t0), soma(a, d, t1)] : null;
};

export const contem = (poligono: P[], q: P) => {
  const sentido = Math.sign(area(poligono));
  return poligono.every((p, i) => {
    const d = menos(poligono[(i + 1) % poligono.length], p);
    return tamanho(d) < EPS || cruz(unitario(d), menos(q, p)) * sentido > -EPS * 10;
  });
};

// Junta segmentos alinhados que se tocam.
export const juntar = (segmentos: Segmento[]): Segmento[] => {
  const grupos: { reta: Reta; trechos: P[] }[] = [];
  for (const [a, b] of segmentos) {
    if (tamanho(menos(b, a)) < EPS) continue;
    const reta = retaPor(a, b);
    let g = grupos.find((x) => mesmaReta(x.reta, reta));
    if (!g) grupos.push((g = { reta, trechos: [] }));
    const [s, t] = [aoLongo(g.reta, a), aoLongo(g.reta, b)];
    g.trechos.push([Math.min(s, t), Math.max(s, t)]);
  }
  return grupos.flatMap(({ reta, trechos }) => {
    const juntos: P[] = [];
    for (const [s, t] of trechos.sort((x, y) => x[0] - y[0])) {
      const ultimo = juntos.at(-1);
      if (ultimo && s < ultimo[1] + EPS * 100) ultimo[1] = Math.max(ultimo[1], t);
      else juntos.push([s, t]);
    }
    return juntos.map(([s, t]): Segmento => [soma(reta.p, reta.d, s), soma(reta.p, reta.d, t)]);
  });
};
