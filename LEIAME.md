# Minhas Contas

Aplicativo para controlar cartões, adicionais, faturas, contas e receitas. Funciona offline no tablet.

## Segurança
- Os dados ficam no aparelho, criptografados (AES-256) com uma chave derivada da sua senha. Com a sincronização ligada, uma cópia (também criptografada) fica no seu repositório privado do GitHub.
- A senha não é gravada em lugar nenhum. **Se você esquecer a senha, os dados não podem ser recuperados**, então faça backups.
- O app bloqueia sozinho após alguns minutos sem uso (configurável em Ajustes).

## Publicar (GitHub Pages, grátis)
1. Crie um repositório no GitHub (ex.: `minhas-contas`) e envie todos os arquivos desta pasta, **exceto a pasta `faturas/`**.
2. No repositório: Settings → Pages → Branch `main` / pasta `/ (root)` → Save.
3. Em 1 a 2 minutos o app estará em `https://SEU-USUARIO.github.io/minhas-contas/`.

## Instalar no tablet Android
1. Abra o endereço acima no **Chrome**.
2. Menu ⋮ → **Instalar app** (ou "Adicionar à tela inicial").
3. Abra pelo ícone e crie sua senha no primeiro acesso.

## Importar faturas e extratos
1. No app: **Importar** → escolha o **PDF** da fatura do cartão ou do extrato da conta, do jeito que o banco envia.
2. Confira a lista (categorias já vêm sugeridas) e toque em **Importar**.
3. Foto ou print: envie para o Claude no chat e cole aqui os dados que ele devolver.
Parcelas futuras já entram nos meses certos. Importar de novo a mesma fatura não duplica nada.

## Sincronização
Ajustes → **Sincronização entre aparelhos**: com um repositório privado e um token do GitHub, tablet e computador ficam com os mesmos dados.

## Centros de custo
Para separar os gastos de quem usa seus cartões (ex.: Eu, Irmã, Mãe). Edite os nomes em Ajustes.
- Na importação da fatura há uma coluna **Centro de custo** ao lado da parcela. Ao mudar uma parcela, as outras parcelas da mesma compra acompanham.
- Ao lançar o depósito que elas fazem, use **Nova receita** e escolha o centro de custo de quem depositou.
- Contas do mês, Fatura, Lançamentos e Relatórios mostram o resumo: despesas, recebido e quanto falta receber.

## Backup
Ajustes → **Fazer backup**. Guarde o arquivo no Google Drive ou no e-mail. Para restaurar: Ajustes → Restaurar backup (pede a senha da época do backup).
