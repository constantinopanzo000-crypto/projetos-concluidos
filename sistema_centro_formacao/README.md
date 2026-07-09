# Sistema de Gestão — Centro de Formação

Sistema desktop de gestão académica e financeira para centros de formação.
Interface web (HTML/CSS/JS) renderizada num `QWebEngineView` do PySide6;
**toda a lógica de negócio corre em Python** — o JavaScript apenas desenha a
interface e chama funções do backend através de `QWebChannel`. Os dados são
guardados em ficheiros JSON, com escrita atómica e backups automáticos.

## Instalação

Requer **Python 3.10+**.

```bash
cd sistema_centro_formacao
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

## Executar

```bash
python3 main.py
```

**Acesso inicial (criado automaticamente no primeiro arranque):**
- Utilizador: `admin`
- Palavra-passe: `admin123`

⚠️ Mude esta password assim que possível em **Utilizadores → Editar**.

## Estrutura do projeto

```
sistema_centro_formacao/
├── main.py              # Ponto de entrada: janela + QWebEngineView + QWebChannel
├── bridge.py             # TODA a lógica de negócio, exposta ao JS
├── database.py           # Camada de persistência JSON (atómica, com backups)
├── auth.py                # Autenticação e permissões (admin/secretaria/professor)
├── utils.py                # Validações e cálculo de mensalidades/atrasos
├── pdf_generator.py        # Geração de recibos em PDF (reportlab)
├── exports.py               # Exportação de relatórios em Excel (openpyxl)
├── requirements.txt
├── db/                       # Base de dados JSON (criada automaticamente)
│   ├── alunos.json
│   ├── professores.json
│   ├── cursos.json
│   ├── pagamentos.json
│   ├── utilizadores.json
│   ├── config.json
│   ├── auditoria.json
│   ├── presencas.json
│   └── backups/               # Backups automáticos + cópias manuais (.zip)
├── recibos/                    # PDFs de recibo gerados a cada pagamento
├── relatorios_exportados/       # Ficheiros Excel exportados
└── ui/
    ├── index.html                # Estrutura da interface (SPA)
    ├── style.css                  # Design system (cores/fontes personalizáveis)
    └── app.js                      # Interface — apenas chama o backend Python
```

## Funcionalidades

**Matrícula de alunos** — nome, data de nascimento, curso, período (início/fim),
contactos, dados pessoais (BI, encarregado de educação, etc.), valor da
mensalidade. Pesquisa por nome/nº de matrícula/telefone, filtro por estado.

**Controlo de propinas** — pesquisa de aluno, painel com meses pagos, meses em
atraso e histórico completo. Registo de pagamento com geração automática de
**recibo em PDF**, que pode ser aberto diretamente. Bloqueia pagamentos
duplicados no mesmo mês.

**Professores e disciplinas** — corpo docente com disciplinas atribuídas por
curso.

**Cursos** — gestão da oferta formativa (duração, mensalidade padrão,
disciplinas).

**Presenças** — marcação de presença por turma/data.

**Relatórios** — exportação para Excel de alunos, pagamentos e propinas em
atraso; cópia de segurança completa (.zip) a pedido.

**Utilizadores e permissões** — três perfis: `admin` (acesso total),
`secretaria` (gestão do dia a dia, sem gerir utilizadores), `professor`
(painel e presenças). Passwords com hash PBKDF2-HMAC-SHA256 (200 000
iterações) + salt único por utilizador — nunca em texto simples.

**Auditoria** — regista quem fez o quê e quando (login, criação/edição de
registos, exportações, backups).

**Personalização** — nome do centro, moeda, tema claro/escuro, cor primária,
cor de destaque, fonte dos títulos, arredondamento dos cantos e densidade da
interface — tudo aplicado em tempo real via variáveis CSS.

**Busca global** — pesquisa instantânea de alunos, professores e cursos a
partir da barra superior.

## Notas de produção

- **Backups**: cada gravação em qualquer coleção cria automaticamente uma
  cópia datada em `db/backups/` (mantém as últimas 20 por coleção). Existe
  também um botão de backup manual completo (.zip) em Relatórios.
- **Escrita atómica**: todas as gravações em JSON usam ficheiro temporário +
  substituição atómica (`os.replace`), evitando corrupção de dados em caso de
  falha a meio da escrita (ex: queda de energia).
- **Recuperação automática**: se um ficheiro JSON for encontrado corrompido
  no arranque, o sistema tenta restaurar automaticamente a partir do backup
  mais recente dessa coleção.
- **Escalar para múltiplos postos de trabalho**: a base de dados em JSON é
  local a esta máquina. Se precisar que várias secretárias/professores
  acedam ao sistema em simultâneo a partir de computadores diferentes, o
  próximo passo natural é migrar `database.py` para um SGBD real (ex.
  PostgreSQL/SQLite com servidor) mantendo `bridge.py` praticamente
  inalterado — a separação entre lógica de negócio e persistência já está
  feita propositadamente para facilitar essa migração no futuro.
- **Ícone da aplicação**: coloque um ficheiro `app_icon.png` em
  `assets/icons/` para personalizar o ícone da janela/executável.

## Criar um executável (opcional)

Para distribuir sem exigir Python instalado no computador do cliente:

```bash
pip install pyinstaller
pyinstaller --noconfirm --windowed --name "SistemaCentroFormacao" \
  --add-data "ui:ui" --add-data "assets:assets" main.py
```

O executável final ficará em `dist/SistemaCentroFormacao/`.
