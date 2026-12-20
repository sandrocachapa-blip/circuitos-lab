# Circuitos Lab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App web de aprendizagem com breadboard 3D, montagem de circuitos e simulação elétrica, com alunos/circuitos/progresso no Neon.

**Architecture:** SPA estática (ES modules, Three.js via CDN) em `public/`; lógica pura (board, circuit, sim, lessons) sem DOM e testada com `node --test`; funções Vercel em `api/` com `@neondatabase/serverless`.

**Tech Stack:** JavaScript ES2022, Three.js r160 (jsDelivr importmap), Node 22 test runner, Vercel, Neon Postgres.

**Spec:** `docs/superpowers/specs/2026-12-20-circuitos-lab-design.md`

## Global Constraints
- Interface em português (pt‑PT/Angola).
- Sem build step; `public/` servido estático; `api/*.js` funções Vercel (ESM).
- Aluno entra só com nome, sem password.
- Tudo funciona offline (localStorage) se `/api` falhar.

## Review Focus
- LED ao contrário → não acende, sem erro (test em Task 1).
- LED sem resistência a 5V → estado "queimado" (Task 1).
- Peça só com um terminal ligado / circuito aberto → simulação converge, correntes 0 (Task 1).
- Duas peças no mesmo furo → rejeitado na colocação (Task 3).
- Curto‑circuito direto + a − → aviso "curto‑circuito", sem NaN (Task 1/3).

---

### Task 1: Simulador (`public/js/sim.js`, `tests/sim.test.js`)
**Produces:** `simulate(netlist, {tEnd, dt}) -> {nodeV: Map, parts: Map<id,{i,v,state}>, trace}`; netlist = `{nodes:[...], ground:'0', elements:[{id,type,nodes:[...],params}]}`; types: `R, V, LED, C, SW, NPN, NE555`.
- [ ] Tests: divisor 1k/1k a 5V → 2,5V; LED verde+1k a 5V → I≈3mA, aceso; LED invertido → I<1µA; LED sem R → state 'queimado'; RC 10k/100µF em t=1s → ≈63%·5V ±5%; 555 com R1=1k,R2=10k,C=100µF → oscila (≥2 transições em 5s); NPN base 10k a 5V, coletor LED+1k → LED aceso; curto V→0 → flag `curto`.
- [ ] Implement MNA + Newton‑Raphson (limitação de tensão nos díodos, gmin 1e‑12) + Euler implícito para C; 555 comportamental (limiares 1/3, 2/3 Vcc).
- [ ] `node --test` passa; commit.

### Task 2: Breadboard (`public/js/board.js`, `tests/board.test.js`)
**Produces:** `HOLES` (lista `{id, x, z, group}`), `netOf(holeId) -> string`; ids `A1..J63`, calhas `T+1..`, `T-`, `B+`, `B-`.
- [ ] Tests: `netOf('A5')===netOf('E5')`, `netOf('E5')!==netOf('F5')`, calha superior + contínua.
- [ ] Implement; commit.

### Task 3: Circuito (`public/js/circuit.js`, `tests/circuit.test.js`)
**Consumes:** board, sim. **Produces:** `class Circuit {add(part)->ok|erro, remove(id), toNetlist(), serialize(), static load(json)}`; catálogo `PARTS` em `public/js/parts.js`.
- [ ] Tests: furo ocupado rejeitado; fonte HW‑131 + LED + 1K por jumpers → netlist simula LED aceso.
- [ ] Implement; commit.

### Task 4: Lições (`public/js/lessons.js`, `tests/lessons.test.js`)
**Produces:** `LESSONS:[{id,titulo,texto,objetivo,verificar(result,circuit)->{ok,msg}}]` (7 lições do spec).
- [ ] Tests: verificador da lição 1 aceita circuito correto e rejeita LED sem R.
- [ ] Implement; commit.

### Task 5: 3D + UI (`public/index.html`, `public/css/app.css`, `public/js/scene.js`, `public/js/ui.js`, `public/js/api.js`)
- [ ] Bancada 3D, gaveta, colocação por cliques, hover de rede, multímetro, osciloscópio, lições, login por nome.
- [ ] Verificar com browser headless: sem erros na consola, screenshot da cena; commit.

### Task 6: API + Neon + deploy (`api/*.js`, `api/_db.js`, `package.json`, `vercel.json`, `db/schema.sql`)
- [ ] Criar projeto Neon, aplicar schema, criar projeto Vercel ligado ao repo com `DATABASE_URL`.
- [ ] Smoke test: POST/GET `/api/circuitos` no URL publicado; commit e push.
