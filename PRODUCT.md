# Product
<!-- Inferido do pedido do usuário (sem entrevista completa); confirmar na próxima revisão. -->

## Platform
web

## Stack
Vite + JS vanilla, pptxgenjs (PPTX), jsPDF (PDF), pdf.js (ler PDFs), SheetJS (ler DLG), Supabase (banco/arquivos/login), GitHub Pages.

## Users
Equipe da controladoria Seara (CD Itajaí e outros). Usam no PC do escritório, com PDFs/planilhas do WYMS e do app de checklist. Tarefa repetida todo mês, sem tempo para tela bonita.

## Product Purpose
Montar o "Book de Descarte" (PPTX + PDF no padrão de setembro) e acompanhar cada book até fechar. Parte 1 (procedimento no CD) cria uma prévia. Parte 2 (documentos pós-descarte) completa o book. Sucesso = book completo gerado sem montar slide à mão.

## Positioning
Ferramenta interna de operação, não produto. Concorrente real: montar slide no PowerPoint.

## Operating Context
Abas: Acompanhamento (banco de books, status) e Criação (Parte 1). Book aberto permite lançar Parte 2; Parte 1 fica travada. Memorial de pesagem é calculado do DLG de pesagem.

## Capabilities and Constraints
Login por e-mail/senha (Supabase). Sem login configurado, roda local no navegador. Fotos pesadas: comprimir ao importar.

## Brand Commitments
Saída segue o modelo Seara (fundos, pílula de título laranja). Interface no modelo aprovado em 22/12/2026: papel quente (#f2f0ea), tinta quase preta, Barlow, menu em trilho que abre e fecha; vermelho só para erro/cancelar.

## Evidence on Hand
Modelo "9 - BOOK PADRÃO - SETEMBRO.pptx", checklist PDF exportado (HashData), planilha "Memória de cálculo - (BALANÇA).xlsx".

## Product Principles
1. Menos campos: o que dá para extrair de arquivo não se digita.
2. Status visível: cada book mostra o que falta.
3. Parte 1 imutável depois de criada.

## Accessibility & Inclusion
Contraste AA, foco visível, teclado, pt-BR.
