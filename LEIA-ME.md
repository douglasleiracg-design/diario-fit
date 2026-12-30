# Diário Fit — treinos e alimentação

App para registrar treinos (musculação, corrida, natação, ciclismo, caminhada e outros) e tudo o que você come no dia, com calorias, macronutrientes e **açúcares** calculados por duas tabelas oficiais brasileiras: TACO/UNICAMP (597 alimentos) e IBGE (1.438 alimentos e preparações, com açúcares totais e adicionados). Também acompanha a **evolução do corpo**: medidas corporais com gráficos e comparações, fotos de progresso que formam o "livro da jornada" e uma foto do **físico alvo** que aparece de tempos em tempos como lembrete.

- Funciona **no celular (Android) e no computador**, instalado como app.
- Funciona **sem internet**: tudo é salvo no aparelho na hora.
- **Sincroniza pelo seu Google Drive** (inclusive as fotos): o app usa uma pasta própria e oculta no Drive e não tem acesso aos seus outros arquivos.

---

## Passo 1 — Publicar o app na internet (uma vez só, grátis)

O app precisa de um endereço `https://` para ser instalado no celular. Vamos usar o **GitHub Pages**, que é gratuito.

1. Crie uma conta em **https://github.com/signup** (leva 2 minutos).
2. Avise o Claude: ele envia os arquivos e liga o GitHub Pages para você.
   *(Se preferir fazer à mão: crie um repositório público chamado `diario-fit`, use "Add file → Upload files" para enviar o conteúdo desta pasta e, em Settings → Pages, escolha a branch `main` e a pasta `/ (root)`.)*
3. O app ficará em: `https://SEU-USUARIO.github.io/diario-fit/`

> O repositório público contém só o código do app. **Seus dados não ficam lá**: ficam no celular e no seu Google Drive.

## Passo 2 — Instalar no Android

1. Abra o endereço do app no **Chrome** do celular.
2. Toque no menu **⋮** → **Instalar app** (ou "Adicionar à tela inicial").
3. Pronto: o ícone do haltere aparece na tela inicial e o app abre em tela cheia.

Dica: **segure o dedo no ícone** para ver os atalhos "Musculação", "Corrida" e "Adicionar alimento".

No computador, abra o mesmo endereço no Chrome ou Edge e clique no ícone de instalar na barra de endereço.

## Passo 3 — Conectar o Google Drive (para o celular e o PC terem os mesmos dados)

Isso é feito **uma vez** no Google Cloud (gratuito). Use a mesma conta Google do seu Drive.

1. Acesse **https://console.cloud.google.com** e crie um projeto chamado `Diario Fit`.
2. No menu, vá em **APIs e serviços → Biblioteca**, procure **Google Drive API** e clique em **Ativar**.
3. Vá em **Google Auth Platform** (ou "Tela de consentimento OAuth") → **Começar**:
   - Nome do app: `Diário Fit` · E-mail de suporte: o seu
   - Público: **Externo**
   - Informações de contato: o seu e-mail → concluir.
4. Em **Público-alvo**, na seção **Usuários de teste**, adicione o **seu Gmail**.
5. Em **Clientes** → **Criar cliente**:
   - Tipo de aplicativo: **Aplicativo da Web**
   - Origens JavaScript autorizadas: `https://SEU-USUARIO.github.io`
   - URIs de redirecionamento autorizados: `https://SEU-USUARIO.github.io/diario-fit/`
   - Clique em **Criar** e copie o **ID do cliente** (termina em `.apps.googleusercontent.com`).
6. Mande o ID para o Claude, que coloca no app (assim você não precisa digitar em cada aparelho). Ou cole em **Ajustes → Google Drive** no app.
7. No app: **Ajustes → Conectar ao Google Drive**. O Google vai avisar que **"o app não foi verificado"**: é normal, porque o app é seu. Toque em **Continuar** e permita o acesso.
8. Repita o passo 7 no computador.

**Como funciona no dia a dia:** o app sincroniza sozinho ao abrir e alguns segundos depois de cada alteração. Por segurança, o Google libera o acesso por **1 hora**. Quando expirar, a bolinha da nuvem no canto superior fica amarela: toque nela e o app volta conectado em segundos. Enquanto isso, nada se perde, porque tudo fica salvo no aparelho e sobe depois.

---

## Usando o app

**Hoje**: calorias consumidas e meta, macronutrientes, água, treinos e refeições do dia. Use ‹ › para ver outros dias.

**Treinos**
- *Musculação*: adicione exercícios da biblioteca (mais de 100) ou crie os seus. Em cada série, informe kg e repetições e toque em ✓. O app:
  - mostra em cinza a carga da última vez (ao tocar ✓ numa série vazia, ela usa esses valores);
  - inicia o **timer de descanso** (com vibração e som) e mantém a tela acesa;
  - mostra seu **recorde** e o **1RM estimado**.
  - Toque no número da série para mudar o tipo: **A**quecimento, **D**rop-set, **F**alha.
  - "Repetir este treino hoje" e "Copiar exercícios de um treino anterior" funcionam como fichas (Treino A, B, C…).
- *Corrida / caminhada*: distância + tempo → **pace e velocidade automáticos**; tipo de treino, local, FC, elevação, tênis e parciais.
- *Natação*: metros + tempo → **pace por 100 m** e número de voltas; piscina e estilo.
- *Ciclismo* e *Outros* (funcional, HIIT, yoga, esportes…).

**Alimentação**
- Busque entre mais de 2.000 alimentos (ex.: "arroz cozido", "frango grelhado", "refrigerante"). Acentos não importam. Cada resultado mostra calorias e **açúcares por 100 g**.
- **Açúcares**: a tabela TACO não mede açúcares (aparece "n/d", não informado). Os itens marcados **IBGE** trazem açúcares totais e adicionados, e aparecem primeiro na busca. Quando o dia tem itens sem essa informação, o total aparece com * (parcial).
- Meta de **açúcares adicionados**: no máximo 10% das calorias do dia (recomendação da OMS). Pode ser trocada pela meta do seu nutricionista.
- Informe a quantidade em **gramas** (o mais preciso: use uma balança de cozinha) ou numa **medida caseira** cadastrada por você ("1 colher de servir = 45 g"). Você pesa uma vez e o app lembra.
- **Cadastrar alimento**: para industrializados, copie a tabela nutricional do rótulo (whey, barra de proteína, iogurte…), incluindo **açúcares totais, açúcares adicionados** e gordura trans, na mesma ordem do rótulo.
- ★ Favoritos, alimentos recentes (já com a última quantidade usada), "Copiar de ontem" (menu ⋮ de cada refeição).
- "Todos os nutrientes" mostra também açúcares, sódio, gorduras saturadas e trans, colesterol, cálcio, ferro, potássio e vitamina C.

**Medidas**
- Registre peso, % de gordura, massa muscular, gordura visceral e as circunferências: pescoço, ombros, peitoral, cintura, abdômen, quadril, braços, antebraços, coxas e panturrilhas (lado direito e esquerdo). Preencha só o que mediu; o campo mostra o valor da medição anterior como referência.
- **Evolução**: gráfico de cada medida (1 mês, 3 meses, 6 meses, 1 ano ou tudo). Toque no gráfico para ver o valor de cada data. "Ver valores em tabela" mostra os números.
- **Comparar medições**: escolha duas datas e veja a variação de cada medida.
- **Indicadores**: IMC, relação cintura/altura, relação cintura/quadril (OMS), % de gordura estimada pela fita métrica (fórmula da Marinha dos EUA), massa magra e massa de gordura. Precisam de altura e sexo em Ajustes.
- **Metas do corpo** (peso, % de gordura, cintura, abdômen): aparecem como linha tracejada no gráfico.
- O peso da medição mais recente atualiza o peso do perfil, e as metas de calorias são recalculadas.
- "Como medir com precisão" traz o passo a passo para medidas comparáveis.

**Fotos**
- **Adicionar fotos**: escolha quantas quiser da galeria ou tire na hora. O app usa a data em que a foto foi tirada (quando o celular registra) e você marca a pose: frente, lado, costas ou outra.
- As fotos ficam organizadas por mês. Toque numa foto para vê-la em tela cheia, com o dia da jornada, o peso e a cintura da época. Pelo lápis você muda a data, a pose ou a anotação, compartilha ou apaga.
- **Livro da jornada**: capa, todas as fotos em sequência (passam sozinhas, como um filme) e uma página final com o resultado até aqui e a foto do objetivo.
- **Antes × depois**: duas fotos lado a lado (de início, a primeira e a última na mesma pose), com a variação das medidas entre as datas. Toque numa foto para trocar.
- **Físico alvo**: escolha a foto do físico que você quer alcançar. Ela aparece ao lado da sua foto mais recente, com uma frase de reflexão e o resumo da jornada (dias, treinos, quilos e centímetros). O **lembrete** abre sozinho quando você entra no app, na frequência escolhida no menu ⋮: sempre que abrir, 1 vez por dia, a cada 3 dias, 1 vez por semana ou desligado. Ele nunca aparece no meio de um treino.
- As fotos são reduzidas para cerca de 1600 px (de 200 a 400 KB cada) para não ocupar o celular. Elas ficam no aparelho e, se você conectar o Google Drive, na pasta privada do app. Em Ajustes dá para sincronizar fotos **só no Wi-Fi**.

**Ajustes** (engrenagem no canto superior)
- Perfil e metas calculadas (fórmula de Mifflin-St Jeor) ou **metas personalizadas** do seu nutricionista.
- Tempo de descanso padrão, tema claro ou escuro, e **backup em arquivo** (exportar e importar), com a opção de **incluir as fotos**.

---

## Atualizações do app

Quando houver uma nova versão, o app mostra "Nova versão disponível — Atualizar". Seus dados não são afetados.
*(Para quem mexe no código: a cada publicação, aumente `VERSION` em `sw.js`.)*

## Arquivos

| Arquivo | O que é |
|---|---|
| `index.html`, `css/app.css` | Página e visual |
| `js/app.js` | Início do app e navegação |
| `js/views/*.js` | Telas: Hoje, Treinos, Alimentação, Medidas, Fotos e Ajustes |
| `js/body.js` | Medidas corporais, índices (IMC, cintura/altura, % de gordura) e metas do corpo |
| `js/photos.js`, `js/image.js` | Fotos, físico alvo, lembretes, frases; redução das imagens e leitura da data da foto |
| `js/chart.js` | Gráfico de evolução |
| `js/store.js` | Banco de dados local (IndexedDB), com as imagens separadas dos dados |
| `js/sync.js` | Sincronização com o Google Drive (dados e fotos) |
| `js/foods.js`, `data/taco.json`, `data/ibge.json` | Tabelas de alimentos (TACO e IBGE), busca, metas |
| `js/exercises.js` | Biblioteca de exercícios e cálculos |
| `js/config.js` | ID do cliente Google |
| `sw.js`, `manifest.webmanifest`, `icons/` | Instalação e funcionamento sem internet |

Fontes nutricionais: Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição, NEPA/UNICAMP, 2011; IBGE, Pesquisa de Orçamentos Familiares 2008-2009: Tabelas de Composição Nutricional dos Alimentos Consumidos no Brasil, 2011. As metas calculadas são estimativas e não substituem a orientação de um nutricionista.
