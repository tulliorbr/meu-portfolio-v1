<div align="center">

# Tullio Rauber · Portfólio

**Do clique ao banco de dados, eu construo o caminho inteiro.**

[![Site](https://img.shields.io/badge/tulliorauber.com-e3a857?style=for-the-badge&logo=googlechrome&logoColor=0d0b14)](https://tulliorauber.com)
[![Deploy](https://img.shields.io/github/actions/workflow/status/tulliorbr/tulliorbr.github.io/site.yml?branch=main&style=for-the-badge&label=deploy)](https://github.com/tulliorbr/tulliorbr.github.io/actions/workflows/site.yml)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![three.js](https://img.shields.io/badge/three.js-000000?style=flat-square&logo=threedotjs&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-3E67B1?style=flat-square&logo=zod&logoColor=white)
![Claude](https://img.shields.io/badge/Claude_API-D97757?style=flat-square&logo=anthropic&logoColor=white)

<a href="https://tulliorauber.com"><img src="docs/hero.webp" alt="Página inicial: a frase de impacto e o Froid, um Shih Tzu 3D" width="800" /></a>

</div>

Portfólio pessoal sem framework: TypeScript puro, three.js e muito cuidado com os detalhes. Os dados de carreira vêm do LinkedIn sozinhos, toda semana, e o currículo em PDF é gerado a cada deploy.

*Personal portfolio with no framework: plain TypeScript and three.js. Career data syncs from LinkedIn every week, and the PDF resume is rebuilt on every deploy. English is the main language at [tulliorauber.com](https://tulliorauber.com); Portuguese is at [tulliorauber.com/?lang=pt](https://tulliorauber.com/?lang=pt).*

### Destaques

* 🐶 **Froid em 3D:** um Shih Tzu feito em three.js que segue o mouse, pisca, abana o rabo, dorme e dá *zoomies*.
* 🧠 **Tecnologias como rede neural:** cada ferramenta é um neurônio; passe o mouse para disparar sinapses.
* 🔄 **LinkedIn sincronizado:** trajetória, formação e certificações atualizadas por um workflow semanal, com validação (zod) e trava contra leituras quebradas.
* 📄 **Currículo em PDF (PT e EN)** gerado no build, com resumos escritos pelo Claude a partir do LinkedIn.
* 🌐 **Português e inglês** em tudo, 6 temas de cores, CSP restritiva e analytics só com consentimento (LGPD).
* ✅ **350+ testes** com Vitest, typecheck e knip em cada pull request.

<div align="center">
  <img src="docs/rede-neural.webp" alt="Seção de tecnologias: uma rede neural interativa" width="800" />
</div>

## Como funciona

Site estático (Vite + TypeScript + three.js) com:

* **Inglês e português** em tudo, com **inglês como idioma principal**: o site abre em inglês; o botão PT / EN no topo ou `?lang=pt` no link mudam para português, e a escolha fica salva.
* **Frase de impacto** e o **Froid**, um Shih Tzu 3D tosadinho que segue o mouse, pisca, abana o rabo, fica curioso, dorme se você some e dá *zoomies* (clique nele várias vezes ou digite `auau` / `woof`).
* **Easter egg**: digite `froid`, dê dois cliques no mascote ou clique na patinha do rodapé para abrir a ficha secreta do Froid.
* **Trajetória, formação, certificações, idiomas e foto** vindos do LinkedIn, sincronizados automaticamente.
* **Tecnologias** como uma rede neural interativa: passe o mouse para disparar sinapses, clique para fixar, arraste para girar.
* **Projetos** e **tecnologias** editados manualmente.
* **Currículo em PDF** gerado a cada build a partir do LinkedIn mais a curadoria de `content/resume.json`: `curriculo.pdf` e `curriculo-sem-foto.pdf` (PT), `resume.pdf` e `resume-no-photo.pdf` (EN). Uma coluna, fonte Inter embutida, 1 página.

## Como o LinkedIn é lido

O LinkedIn bloqueia leitura anônima (HTTP 999), então o sync usa o ator
[`harvestapi/linkedin-profile-scraper`](https://apify.com/harvestapi/linkedin-profile-scraper) do Apify,
que lê o perfil público **sem usar a sua conta**. Custo: ~US$ 0,004 por leitura; o plano grátis do Apify dá US$ 5/mês.
O plano grátis tem um limite total de perfis, por isso o sync roda **semanalmente** (segunda, 09:00 UTC) e sob demanda.

Fluxo (`.github/workflows/site.yml`):

1. Chama o Apify, normaliza e valida os dados (zod), remove travessões, descarta URLs inseguras.
2. Se a leitura vier quebrada (sem nome, sem experiências quando antes havia, erro HTTP), **nada é sobrescrito** e o job falha (você recebe e-mail do GitHub).
3. O Claude reescreve os resumos do currículo que ficaram desatualizados (veja abaixo).
4. Se algo mudou, commita `data/linkedin.json`, a foto e `content/experience-summaries.json`, e publica.
5. Lista no log os textos novos do LinkedIn que ainda não têm tradução (`npm run i18n`).
6. O build regenera os dois PDFs e publica no GitHub Pages.

## Configuração (uma vez)

1. Crie uma conta grátis em <https://apify.com> e copie o token em *Settings → API & Integrations*.
2. No GitHub: *Settings → Secrets and variables → Actions → New repository secret*: `APIFY_TOKEN`.
3. No mesmo lugar, crie o secret `ANTHROPIC_API_KEY` com uma chave do <https://platform.claude.com> (*API keys*).
4. *Settings → Pages → Source: GitHub Actions*.
5. Rode o workflow **LinkedIn sync e deploy** manualmente (*Actions → Run workflow*) para a primeira leitura.

## Editando o conteúdo manual

| Arquivo | O que é |
| --- | --- |
| `content/site.json` | frase de impacto, palavra destacada, intro, e-mail, links e a ficha do Froid (`pet`) |
| `content/technologies.json` | neurônios: `id`, `name`, `group` (cor), `links` (sinapses com outras tecnologias), `note` |
| `content/projects.json` | projetos: `name`, `year`, `summary`, `description`, `links` (`label` + `url`), `images`, `technologies` (ids) |
| `content/linkedin-i18n.json` | traduções dos textos que vêm do LinkedIn (veja abaixo) |
| `content/resume.json` | curadoria do currículo em PDF, com prioridade sobre o LinkedIn (veja abaixo) |
| `content/experience-summaries.json` | resumo curto (PT/EN) de cada experiência, usado no PDF só quando o cargo não tem bullets em `content/resume.json` (gerados pelo Claude) |

Todo texto manual aceita uma string (igual nos dois idiomas) ou `{ "pt": "...", "en": "..." }`.
Os testes recusam ids inexistentes, links que não sejam `https`, e travessões.

**Fotos dos projetos:** coloque os arquivos em `public/projects/` (`.jpg`, `.png` ou `.webp`) e liste em `images` do projeto:
`{ "file": "projects/psycat-agenda.png", "alt": { "pt": "Agenda do Psycat", "en": "Psycat calendar" } }`. Elas aparecem numa faixa deslizante quando o projeto é aberto.

**Foto do Froid:** fica em `public/froid.jpeg` (aceita `.jpg`, `.jpeg` ou `.png`) e é apontada por `"photo"` em `content/site.json`.

**Traduções do LinkedIn:** o LinkedIn entrega cada texto em um idioma só. Em `content/linkedin-i18n.json`,
cada item de `pairs` é `{ "pt": "...", "en": "..." }`: se o texto do LinkedIn for igual a qualquer um dos lados,
o site mostra o lado do idioma escolhido. `keep` lista textos iguais nos dois idiomas (nomes de tecnologias).
Quando você edita algo no LinkedIn, o texto novo aparece como está até ganhar um par; `npm run i18n` lista o que falta.

**Curadoria do currículo (`content/resume.json`):** tem prioridade sobre o LinkedIn. Do LinkedIn vêm os cargos (título, empresa, datas), a formação e as certificações; daqui vêm o título do cabeçalho, o contato, o resumo (`{years}` vira os anos desde `careerStart`), de 2 a 4 bullets e a linha "Stack" por cargo (achados pela empresa e pelo mês de início), projetos, tecnologias em linhas por categoria, idiomas, como mostrar cada formação (`hidden` esconde) e até 3 certificações em `featured`. `showPhoto` liga a foto em `curriculo.pdf`/`resume.pdf`.

* Fato que ainda falta vira `{{TODO: ...}}`. Texto com TODO nunca entra no PDF: o bullet usa o `fallback` (se tiver) ou fica de fora. `npm run resume` lista todos os TODOs pendentes e avisa se o PDF passou de 1 página.
* Cargo sem bullets aqui usa o resumo do Claude (abaixo) quebrado em frases; sem ele, a descrição do LinkedIn em frases.

**Resumos no currículo:** o resumo de cada experiência (`summaries`, achado pela empresa e pelo mês de início, `"2025-09"`) fica em `content/experience-summaries.json` e é escrito pelo Claude (`claude-opus-5-5`) a cada sync:

* Cada resumo guarda em `source` uma impressão digital do texto do LinkedIn de onde veio. Experiência nova, ou cargo, descrição ou competências editados no LinkedIn: o Claude escreve de novo, em PT e EN. O "Sobre" é refeito quando muda o título, o sobre ou a trajetória.
* Sem mudanças, a API não é chamada (custo zero). Todas as mudanças de um sync vão numa única chamada.
* Resumo escrito à mão sem `source` é adotado como está. Para nunca ser reescrito, use `"locked": true`.
* A resposta é validada antes de gravar: sem travessões, sem HTML, links ou código, no máximo 400 caracteres (500 no "Sobre"), PT e EN para tudo que foi pedido. Qualquer falha (resposta inválida, recusa, API fora) não grava nada e o job falha, com e-mail do GitHub.
* Os textos do LinkedIn vão para o Claude como dados, numa tag que eles não conseguem fechar; o prompt manda ignorar instruções que apareçam ali.
* Localmente: `npm run summarize` (precisa de `ANTHROPIC_API_KEY` ou `ant auth login` só se houver algo a gerar); `npm run summarize -- --all` reescreve todos os que não estão travados.

## Analytics (Google Tag Manager)

`public/gtm.js` (arquivo externo, a CSP proíbe script inline) carrega, **só** em `tulliorauber.com`, `www.tulliorauber.com` e `tulliorbr.github.io` (local e preview não enviam nada):

* `GTM-W76L6J6B`: a Google tag do GA4 (`G-KV54NX1PKF`), com a medição otimizada (páginas, rolagem, links externos). Os eventos abaixo vão direto para ela via `gtag('event', ...)`: aparecem no GA4 sem configurar nada no Tag Manager.
* `GTM-K42V56Z6`: o container do Tag Manager, para tags futuras. **Não crie GA4 dentro dele**, ou as visitas contam em dobro. Os eventos também chegam ao `dataLayer` dele como `{ event: ... }`.

**Consentimento (LGPD, Consent Mode v2):** tudo começa negado (`analytics_storage`, `ad_*`); sem escolha, o GA4 só recebe sinais anônimos sem cookies. O aviso no canto (`src/ui/consent.ts`) grava `consent` = `granted` ou `denied` no navegador e manda `gtag('consent', 'update', ...)`. Anúncios nunca são liberados. "Preferências de cookies", no rodapé, reabre o aviso.

O site manda estes eventos para o `dataLayer` (`src/lib/analytics.ts`, `src/ui/analytics.ts`):

| Evento | Detalhes |
| --- | --- |
| `froid_pet` | clique no Froid |
| `froid_mood` | `mood`: happy, zoomies, sleepy |
| `froid_secret_button`, `froid_secret_open` | `via`: button, double_click, typed_name |
| `froid_zoomies` | digitou "auau" ou "woof" |
| `social_click` | `network`: linkedin, github, instagram |
| `contact_email_click`, `contact_email_copy` | |
| `resume_download` | `file`: curriculo.pdf ou resume.pdf |
| `project_open`, `project_link_click` | `project`, `link` |
| `certificate_open`, `certificate_filter` | `issuer`, `certificate` |
| `tech_view`, `tech_pick` | `view`, `tech` |
| `nav_click` | `section`, `from`: header ou menu |
| `theme_change`, `language_change` | `theme`, `lang` |

Nunca vai texto digitado (a busca), e-mail ou URL com dados pessoais; os valores são curtos e sem caracteres de controle (testado).
A CSP libera só `https://www.googletagmanager.com` para scripts e os domínios do Google Analytics (mais `www.google.com/g/collect`, cópia dos envios da Google tag) para envio. Tags "HTML personalizado" do GTM não rodam (exigiriam `unsafe-inline`); use as tags nativas do GA4.

## Comandos

```bash
npm install
npm run dev        # gera o PDF e abre o site local
npm test           # testes (lógica, segurança, conteúdo, PDF, DOM)
npm run sync       # precisa de APIFY_TOKEN no ambiente; use -- --force para aceitar perfil sem experiências
npm run summarize  # resumos do currículo com o Claude (só o que mudou); -- --all reescreve todos
npm run build      # gera dist/ com os PDFs
npm run i18n       # textos do LinkedIn sem tradução e experiências sem resumo
npm run knip       # garante que não há código morto
```

## Segurança

* Token do Apify só existe no secret do GitHub; vai em header, nunca em URL ou log (testado).
* Chave da Anthropic só existe no secret do GitHub, só no passo de resumos, e nunca chega ao site; erros da API mostram só o status HTTP (testado).
* Todo texto do LinkedIn vira nó de texto (`textContent`), nunca HTML; o código cliente é verificado contra `innerHTML` e afins.
* CSP restritiva em produção (`script-src 'self'` mais só o Google Tag Manager, sem inline, sem `eval`), `referrer` estrito.
* Foto: só do CDN `media.licdn.com`, só JPEG/PNG conferidos pelos bytes, máximo 2 MB, sem redirecionamentos.
