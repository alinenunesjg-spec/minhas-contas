# Minhas Contas — contexto do projeto

App pessoal de controle de cartões, contas a pagar e receitas, feito por alinenunesjg-spec com o Claude.
Tudo o que aparece para a usuária é em **português do Brasil**, em linguagem simples (ela não é programadora).

- Publicado em: https://alinenunesjg-spec.github.io/minhas-contas/ (GitHub Pages, branch `main`, pasta raiz).
- Usado como app instalado (PWA) num tablet Android e num notebook Windows (Chrome/Edge).
- A irmã da usuária também usa o mesmo endereço, com dados próprios e separados.
- Licença: todos os direitos reservados (ver `LICENSE`). O repositório é público só para o Pages funcionar.

## Regras importantes
- **Nunca** colocar dados financeiros, nomes, CPF, número de conta/cartão, tokens ou PDFs da usuária neste repositório (ele é público). Arquivos de teste ficam fora do repositório.
- Não pedir que ela cole token ou senha no chat: token e senhas são digitados só dentro do app.
- Toda mudança precisa ser testada (Playwright) antes de publicar. Mostrar o resultado em português simples.
- Manter a paleta e o visual compacto: Deep Forest `#0F3D3A`, Golden Hour `#F4B13B`, Terracotta Clay `#E0745E`, Warm Sand `#F2E6D6`, fonte Manrope.

## Estrutura (JavaScript puro, sem build, sem framework)
| Arquivo | O que é |
|---|---|
| `index.html` | Casca da página, CSP (`script-src 'self'`, `connect-src 'self' https://api.github.com`), carrega `vendor/*` e `app.js?v=N` |
| `app.js` | Todo o app (~1.500 linhas): login/criptografia, telas, importação, relatórios, sincronização |
| `pdfimport.js` | Leitura de PDF de fatura e extrato no aparelho (funções puras, testáveis no Node) |
| `styles.css` | Estilos e tokens de cor |
| `sw.js` | Service worker: rede primeiro, cache para offline. **Aumentar a versão `minhas-contas-vN` a cada publicação** |
| `vendor/` | Chart.js 4.4.1, jsPDF 2.5.1 + AutoTable 3.8.2, SheetJS 0.18.5, PDF.js 3.11.174 (build legacy), fontes Manrope |

Sem handlers inline (`onclick=`): a CSP bloqueia. Use `data-act` no handler global de clique ou `data-close` em modais.

## Publicar uma versão
1. Aumentar `CACHE` em `sw.js` (`minhas-contas-vN` → `N+1`) e o `?v=N` de `app.js`/`styles.css` em `index.html` (e de `pdfimport.js` em `getPdfLib()` no `app.js`).
2. Commit e push na `main`. O Pages publica em 1–2 minutos.
3. Avisar a usuária para fechar e abrir o app (no PC, Ctrl+Shift+R). O app também se recarrega sozinho quando está na tela de senha.

## Segurança e dados
- Dados ficam no IndexedDB (`minhas-contas`, store `kv`): `meta` = `{v, salt, iter}`, `data` = `{iv, ct}`.
- Chave: PBKDF2-SHA256 (310.000 iterações, salt aleatório) → AES-GCM 256. A senha nunca é gravada.
- 5 tentativas erradas bloqueiam por um tempo (`localStorage mc_fail`). Bloqueio automático configurável.
- Modo privacidade: `money()` mostra `R$ •••••` quando `UI.hide`; exportações usam `UI.exporting` para sair com valores reais.

## Modelo de dados `S`
```
{ v, settings:{autoLock, hideOnOpen, lastBackup, sync:{owner,repo,token}},
  categories:[{id,name,color,kind}], costCenters:[{id,name,color}],
  cards:[{id,name,bank,brand,last4,closingDay,dueDay,limit,color,holders:[{id,name,last4,extra,cc}]}],
  tx:[{id,kind:'despesa'|'receita',desc,amount,date,due,cat,cc,
       method:'cartao'|'pix'|'boleto'|'debito'|'dinheiro'|'transferencia',
       card,holder,inst,insts,group,paid,paidOn,notes,src:'manual'|'import'|'extrato'}],
  invoices:{'cardId|YYYY-MM': dataPagamento}, openings:{'YYYY-MM': saldoInicial},
  st:{chave: carimbo}, del:{chave: carimbo} }   // st/del = controle da sincronização
```
- Centros de custo padrão: Eu / Irmã / Mãe (pessoas que usam os cartões; depósitos delas entram como receita no centro de custo delas).
- `invoiceDue(card, date)` calcula o vencimento da fatura pelo dia de fechamento e de vencimento.
- Saldo inicial do mês: informado em `openings` ou transportado do mês anterior.

## Importação (tela Importar)
- **PDF** (`importPdf` → `PDFIMP.extractRows` → `PDFIMP.toDoc`): reconhece fatura de cartão ou extrato; pede senha de PDF protegido; gera parcelas futuras pela seção "próximas faturas". Testado com Itaú (fatura e extrato de conta), Santander e Mercado Pago (fatura). Outros bancos podem precisar de ajuste no `pdfimport.js`.
- Santander (v14, `parseSantander`): o detalhamento vem em duas colunas lado a lado; lê cada página coluna por coluna (corte em x=296). Portador pela linha `NOME - 5201 XXXX XXXX 1234` (`@` na frente = cartão virtual). Ignora "Pagamento de fatura". O total da fatura é o "Total a Pagar" (já desconta pagamentos adiantados), por isso pode ser menor que a soma das compras.
- `learnFromHistory(doc)`: mesma descrição já lançada antes → mesma categoria, centro de custo e observação.
- **JSON colado/arquivo**: `formato: "minhas-contas/fatura"` (cartao, fatura{vencimento,total}, lancamentos[data,descricao,valor,categoria,portador,final,parcela,parcelas,centro_custo,vencimento]) ou `formato: "minhas-contas/extrato"` (conta, periodo{de,ate}, saldo_inicial, lancamentos[data,descricao,valor(negativo=saída),tipo despesa|receita|fatura|ignorar,categoria,centro_custo,forma,cartao_final,fatura_vencimento,agendado,obs]).
- **CSV**: `data;descricao;valor;categoria;portador;parcela;parcelas;centro_custo;vencimento`.
- Parcelas (v13): o JSON colado também gera as parcelas futuras que faltam (marcadas "futura" na prévia). Na prévia, trocar centro de custo ou categoria de uma parcela muda todas as parcelas da compra (inclusive as já lançadas no app). Parcela de compra que já existe no app herda o centro de custo e a categoria de lá (a escolha da usuária vence o que vier no arquivo). Compra = mesmo cartão + data da compra + descrição (`keyDesc`) + total de parcelas.
- Mercado Pago (v16, `parseMercadoPago`): blocos "Cartão Visa [****1234]" (um por cartão); ignora "Movimentações na fatura" (pagamentos/débito automático). Nome escrito pela usuária no PDF ao lado da compra (na linha ou logo abaixo) vira `anotacao`: nome de um centro de custo (Irmã/Mãe/Eu) ou o 1º nome da titular (→ Eu). Nome desconhecido é ignorado (não cria centro de custo).
- Prévia da importação: "Compras sem nome escrito no PDF vão para" (`UI.imp.defCc`) troca de uma vez o centro de custo de tudo que não foi definido (padrão do portador ou histórico da loja); não mexe no que veio de anotação, do arquivo, de parcela já lançada ou de escolha na linha.
- Centro de custo padrão do portador (v15): `holders[].cc`, escolhido em Cartões → editar cartão. Ordem na importação: escolha na prévia > mesma compra já no app > histórico pela descrição (`learnFromHistory`) ou `centro_custo` do arquivo > padrão do portador > primeiro centro (Eu). No lançamento novo, trocar o portador põe o padrão dele.
- Portador ≠ centro de custo: a irmã às vezes usa o cartão da usuária ou o da mãe; o centro de custo diz quem paga.
- Sem duplicar: fatura usa a chave cartão|data|descrição|parcela; extrato faz baixa em conta já lançada (mesmo valor, ±7 dias), marca fatura paga e ignora o que já foi importado.
- Foto/print não é lido pelo app: a usuária manda para o Claude, que devolve o JSON para colar.

## Sincronização entre aparelhos
- Repositório **privado** `alinenunesjg-spec/minhas-contas-dados`, arquivo `dados-minhas-contas.json` (mesmo formato do backup, criptografado com a senha).
- GitHub Contents API com token fine-grained (só esse repositório, Contents: read/write), guardado criptografado dentro de `S.settings.sync`.
- `stampChanges()` carimba cada registro alterado; `mergeData()` junta por registro (vence a alteração mais recente; exclusões viram `del`).
- `syncNow()` roda ao entrar, ~4 s após salvar, ao voltar para o app e ao reconectar. Se a senha da nuvem for outra, pede a senha do outro aparelho e passa a usá-la.

## Testes
Rodar `python3 -m http.server 8765 --bind 127.0.0.1` na pasta e testar com Playwright (Chromium). Para a sincronização, simular `api.github.com` com `context.route` e dois contextos de navegador (dois "aparelhos").
