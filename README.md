# Circuitos Lab ⚡

App de aprendizagem para o **curso de eletrónica e automação**: montar circuitos numa **breadboard 3D**, simular, medir e ver o **esquema elétrico** gerado automaticamente.

- Peças do kit: fonte HW-131, breadboard 830, jumpers, resistências (10Ω–1MΩ), condensadores (10µF, 100µF, 22pF, 104), potenciómetro de precisão 10K, LDR, termístor, LEDs (5 cores + RGB), díodo 1N4007, PN2222, 4N35, 74HC595, botões, buzzers ativo/passivo.
- Extras: pilha 9V, 2×AA, interruptor, motor DC, relé 5V, display 7 segmentos, NE555, CD4017.
- Simulador elétrico real (análise nodal + Newton-Raphson + transitório): LEDs acendem/queimam, condensadores carregam, 555 oscila, 595 desloca bits, relé comuta.
- Multímetro, osciloscópio de 2 canais, 42 aulas (básicas, intermédias e avançadas) em 7 módulos, com treino passo a passo, questionários e guias para imprimir.
- Esquema elétrico automático (arrastar/rodar símbolos, exportar PNG/SVG) e diagramas de pinos dos integrados.
- Funciona em computador, tablet e telemóvel (instalável como app).

## Estrutura
- `public/` — app (HTML/CSS/JS, Three.js em `public/vendor`)
- `api/` — funções Vercel (alunos, circuitos, progresso) ligadas ao Neon (`DATABASE_URL`)
- `db/schema.sql` — tabelas
- `tests/` — `npm test` (simulador, breadboard, lições)
