# Circuitos Lab — Design

## Intenção
App de aprendizagem para um curso de eletrónica e automação. O aluno monta circuitos numa
breadboard 3D com as peças do kit real (breadboard 830 pontos, fonte HW‑131 5V/3,3V,
resistências 1K e outras, LEDs de cores, condensadores 100µF/50V e cerâmicos, potenciómetro,
transístor NPN, integrado 555, jumpers, barras de pinos) e simula para ver o resultado,
antes de mexer nas peças reais. Utilizador: o aluno.

## Objetivos
- Bancada 3D (rodar/zoom), gaveta de peças, colocação clicando nos furos.
- Ligações internas da breadboard visíveis ao passar o cursor.
- Simulação elétrica real (DC + transitório): brilho do LED, LED queimado sem resistência,
  polaridade, carga de condensador, 555 astável a piscar, transístor como interruptor.
- Multímetro (V e I entre dois pontos / numa peça) e osciloscópio simples.
- Lições guiadas com objetivo e botão "Verificar".
- Neon: aluno entra só com o nome; guarda circuitos e progresso das lições.
- Interface em português.

## Não-objetivos
Sem passwords/autenticação forte; sem painel de formador; sem microcontroladores (Arduino).

## Abordagens
1. **SPA estática (Three.js via CDN) + funções serverless Vercel + Neon** — sem build, deploy simples. *Escolhida.*
2. React/Vite + react-three-fiber — mais estrutura, mas build e dependências pesadas para ganho pequeno.
3. Simulação só "lógica" (ligado/desligado) — mais simples mas não ensina Lei de Ohm nem condensadores; rejeitada.

## Arquitetura
- `public/` → `index.html`, `css/`, `js/` (ES modules): `board.js` (geometria e redes),
  `parts.js` (catálogo), `sim.js` (MNA + Newton‑Raphson + Euler implícito), `scene.js` (Three.js),
  `ui.js`, `lessons.js`, `api.js`.
- `api/` → `alunos.js`, `circuitos.js`, `progresso.js` (Vercel Node, `@neondatabase/serverless`).
- Neon: `alunos(id, nome unique)`, `circuitos(id, aluno_id, nome, dados jsonb, atualizado)`,
  `progresso(aluno_id, licao, concluida_em)`.
- Funciona offline (localStorage) se a API falhar.

## Decisões do construtor
Modelos: LED Shockley ajustado (Vf≈2,0V verde/vermelho, 3,0V azul/branco), queima >40mA;
NPN Ebers‑Moll simplificado (β=200); 555 comportamental; fonte HW‑131 com 5V/3,3V nas calhas.
