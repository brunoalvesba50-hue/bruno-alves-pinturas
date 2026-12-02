# Bruno Alves Pinturas — aplicativo de gestão

Aplicativo pessoal para administrar clientes, medições, orçamentos em PDF, mensagens de WhatsApp, obras, fotos, financeiro e relatórios.

## Como funciona

- **Aplicativo web instalável (PWA):** abre no Safari (iPhone) ou Chrome (Android) e pode ser instalado na tela de início.
- **Funciona sem internet:** depois do primeiro acesso, o app inteiro fica guardado no aparelho. Os dados ficam salvos no próprio celular (IndexedDB) e não somem ao atualizar a página.
- **Sem servidor e sem serviço pago:** PDF gerado no aparelho (jsPDF), mensagens abertas no WhatsApp pelo link `wa.me` (o envio é sempre manual).
- **Backup:** Configurações → *Fazer backup agora* gera um arquivo `.json` com tudo (inclusive fotos). Guarde no iCloud Drive/Google Drive. *Restaurar um backup* recupera os dados em qualquer aparelho.

> Os dados ficam só no aparelho onde foram cadastrados. Para não perder nada, faça backup toda semana (o app lembra no Início).

## Instalar no iPhone
1. Abra o endereço do app no **Safari**.
2. Toque em **Compartilhar** → **Adicionar à Tela de Início**.
3. Abra pelo ícone dourado. A partir daí funciona mesmo sem internet.

## Instalar no Android
Abra no **Chrome** → menu ⋮ → **Instalar app** (ou *Adicionar à tela inicial*).

## Primeiros passos
1. **Mais → Serviços e preços:** defina o seu preço por m² de cada serviço (vêm em branco).
2. Cadastre um cliente → **Orçamento** → medição → serviços → pagamento → condições → **Enviar PDF**.
3. **Medição:** funciona como calculadora. Digite comprimento (ou largura) × altura e toque em **Somar**; a altura fica guardada para a próxima parede. **Descontar** tira portas e janelas. Toque numa linha para corrigir.

## Enviar o orçamento pelo WhatsApp
No orçamento, toque em **Enviar PDF no WhatsApp**. No iPhone/Android abre o menu de compartilhar com o PDF e a mensagem: escolha o WhatsApp e o contato. A mensagem também é copiada (se o WhatsApp não colar sozinho, é só colar). O WhatsApp não permite anexar arquivo por link, por isso o envio passa pelo menu de compartilhar do celular.

## Simulador do cartão (só para você)
**Mais → Simulador do cartão** mostra à vista e até 12x com a taxa da maquininha repassada (`valor no cartão = valor ÷ (1 − taxa)`). É de uso interno para negociar: **não aparece no PDF nem nas mensagens**. Cadastre as taxas da InfinitePay em **Configurações → Simulador do cartão**.

## Estrutura
```
index.html            tela principal e ícones
css/app.css           visual (azul-marinho, dourado, branco)
js/app.js             rotas e navegação
js/db.js              banco local (IndexedDB)
js/store.js           cadastros, configurações, histórico, backup
js/calc.js            cálculos (áreas, orçamento, cartão, financeiro)
js/pdf.js             PDF do orçamento e relatórios
js/messages.js        15 modelos de mensagem
js/views/*.js         telas
sw.js                 cache para funcionar offline
vendor/, fonts/       bibliotecas e fontes locais (licenças MIT/OFL incluídas)
```

## Rodar e testar no computador
```bash
npm start              # serve em http://localhost:8080
npm test               # testes dos cálculos (node --test)
npm run test:e2e       # teste completo no navegador (precisa do servidor rodando e do Playwright)
npm run test:stress    # muitos dados + tela de 360 px: mede o tempo das telas e procura conteúdo saindo da tela
```

## Publicar uma nova versão
Ao alterar arquivos, aumente `VERSION` em `sw.js` (ex.: `bap-v2`) para os celulares baixarem a atualização. Se adicionar arquivos novos, inclua-os em `ASSETS`.

## Publicar (grátis, GitHub Pages)
O app fica em um repositório próprio e público, **bruno-alves-pinturas**, igual ao Conecta Fazenda.
1. Crie o repositório público `bruno-alves-pinturas` (vazio) no GitHub.
2. Envie o conteúdo desta pasta para a branch `main` desse repositório.
3. No repositório: **Settings → Pages → Source: GitHub Actions**.
4. A cada envio, o fluxo `.github/workflows/pages.yml` roda os testes e publica em
   `https://brunoalvesba50-hue.github.io/bruno-alves-pinturas/`.

Sem servidor e sem custo. Precisa de HTTPS (o GitHub Pages já dá) para instalar e funcionar sem internet.
